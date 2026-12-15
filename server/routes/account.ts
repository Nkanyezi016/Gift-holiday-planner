import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { addDays, nextChristmas } from '../../shared/dates.ts';
import { loginSchema, passwordSchema, profileSchema, registerSchema, settingsSchema } from '../../shared/schemas.ts';
import type { Settings } from '../../shared/types.ts';
import type { Context } from '../app.ts';
import { checkPassword, endOtherSessions, endSession, hashPassword, publicUser, requireUser, startSession } from '../auth.ts';
import type { UserRow } from '../auth.ts';
import { now } from '../db.ts';
import { HttpError, parse, parsePatch, rateLimit } from '../http.ts';
import { readPlanner } from '../planner.ts';
import { addSampleData } from '../sample.ts';

export function defaultSettings(): Settings {
  const holidayDate = nextChristmas();
  return {
    currency: 'ZAR', holidayName: 'Christmas', holidayDate, budget: null,
    shoppingDeadline: addDays(holidayDate, -5), deliveryDeadline: addDays(holidayDate, -2),
    categoryBudgets: {}, theme: 'light', useAi: true,
  };
}

export function accountRoutes({ db, bus, suggester, signIn }: Context) {
  const r = Router();
  const slow = rateLimit(30, 10 * 60_000, 'Too many attempts. Please wait a few minutes and try again.');
  const me = (u: UserRow) => publicUser(u, suggester !== null);
  const byId = (id: string) => db.get<UserRow>('SELECT * FROM users WHERE id = ?', id)!;

  r.get('/me', (req, res) => void res.json({ user: req.user ? me(req.user) : null, signIn }));

  r.post('/auth/register', slow, async (req, res) => {
    const b = parse(registerSchema, req.body);
    const passwordHash = await hashPassword(b.password);
    if (db.get('SELECT id FROM users WHERE email = ?', b.email)) {
      throw new HttpError(409, 'There is already an account with that email. Try signing in.', { fields: { email: 'This email already has an account.' } });
    }
    const id = db.insert('users', { name: b.name, email: b.email, passwordHash, avatar: 'puffs', isDemo: false, settings: defaultSettings(), createdAt: now() });
    startSession(db, req, res, id);
    res.status(201).json({ user: me(byId(id)) });
  });

  r.post('/auth/login', slow, async (req, res) => {
    const b = parse(loginSchema, req.body);
    const u = db.get<UserRow>('SELECT * FROM users WHERE email = ?', b.email);
    if (!(await checkPassword(b.password, u?.passwordHash))) throw new HttpError(401, 'That email and password do not match.');
    startSession(db, req, res, u!.id);
    res.json({ user: me(u!) });
  });

  /** A throwaway account filled with clearly invented people, for looking around. */
  r.post('/auth/demo', slow, async (req, res) => {
    const passwordHash = await hashPassword(randomUUID());
    const id = db.tx(() => {
      const userId = db.insert('users', { name: 'Naledi', email: `demo-${randomUUID()}@demo.invalid`, passwordHash, avatar: 'puffs', isDemo: true, settings: defaultSettings(), createdAt: now() });
      addSampleData(db, userId);
      return userId;
    });
    // There is no password to come back with, so stay signed in for as long as browsers allow.
    startSession(db, req, res, id, 400);
    res.status(201).json({ user: me(byId(id)) });
  });

  r.post('/auth/logout', (req, res) => {
    endSession(db, req, res);
    res.json({ ok: true });
  });

  r.use('/me', requireUser);
  r.patch('/me', (req, res) => {
    db.update('users', req.user!.id, parsePatch(profileSchema, req.body));
    res.json({ user: me(byId(req.user!.id)) });
  });
  r.patch('/me/settings', (req, res) => {
    const settings = { ...req.user!.settings, ...parsePatch(settingsSchema, req.body) };
    db.update('users', req.user!.id, { settings });
    res.json({ user: me(byId(req.user!.id)) });
  });
  r.post('/me/password', slow, async (req, res) => {
    const b = parse(passwordSchema, req.body);
    if (req.user!.isDemo) throw new HttpError(400, 'Demo accounts do not have a password.');
    if (!(await checkPassword(b.current, req.user!.passwordHash))) throw new HttpError(400, 'Your current password is not right.', { fields: { current: 'This is not your current password.' } });
    db.update('users', req.user!.id, { passwordHash: await hashPassword(b.next) });
    endOtherSessions(db, req, req.user!.id);
    res.json({ ok: true });
  });
  r.get('/me/export', (req, res) => {
    const { passwordHash: _, ...account } = req.user!;
    res.setHeader('Content-Disposition', 'attachment; filename="mpho-data.json"');
    res.json({ exportedAt: now(), account, planner: readPlanner(db, req.user!.id) });
  });
  r.post('/me/sample', (req, res) => {
    if (db.get('SELECT id FROM recipients WHERE userId = ?', req.user!.id)) throw new HttpError(409, 'Sample data can only be added to an empty planner.');
    db.tx(() => addSampleData(db, req.user!.id));
    res.json({ ok: true });
  });

  /** Free what this user had claimed, and unlink other people's gifts from items about to disappear. */
  const letGo = (userId: string) => {
    const groups = db.all<{ groupId: string }>('SELECT groupId FROM groupMembers WHERE userId = ?', userId);
    db.run('UPDATE groupItems SET claimedBy = NULL, purchased = 0 WHERE claimedBy = ?', userId);
    db.run(
      `UPDATE gifts SET sharedItemId = NULL WHERE userId <> ? AND sharedItemId IN (
         SELECT i.id FROM groupItems i JOIN groups g ON g.id = i.groupId JOIN groupPeople p ON p.id = i.personId
         WHERE i.addedBy = ? OR g.ownerId = ? OR p.sharedBy = ?)`, userId, userId, userId, userId);
    return groups;
  };
  /** Clear the planner but keep the account, its settings and its groups. */
  r.delete('/me/planner', (req, res) => {
    const id = req.user!.id;
    const groups = db.tx(() => {
      const g = letGo(id);
      for (const t of ['gifts', 'recipients', 'events', 'activity', 'images']) db.run(`DELETE FROM ${t} WHERE userId = ?`, id);
      return g;
    });
    groups.forEach((g) => bus.publish(g.groupId));
    res.json({ ok: true });
  });
  r.delete('/me', (req, res) => {
    const id = req.user!.id;
    const groups = db.tx(() => {
      const g = letGo(id);
      db.run('DELETE FROM users WHERE id = ?', id);
      return g;
    });
    endSession(db, req, res);
    groups.forEach((g) => bus.publish(g.groupId));
    res.json({ ok: true });
  });
  return r;
}

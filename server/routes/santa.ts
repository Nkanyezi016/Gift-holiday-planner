import { randomBytes, randomInt } from 'node:crypto';
import { Router } from 'express';
import { USER_AVATARS } from '../../shared/options.ts';
import { DrawError, drawNames } from '../../shared/santa.ts';
import { exclusionSchema, participantSchema, santaCreateSchema, santaGroupSchema, wishlistSchema } from '../../shared/schemas.ts';
import type { SantaGroup, SantaInvite, SantaReveal } from '../../shared/types.ts';
import type { Context } from '../app.ts';
import { requireUser } from '../auth.ts';
import type { Db } from '../db.ts';
import { now } from '../db.ts';
import { HttpError, notFound, parse, parsePatch, rateLimit } from '../http.ts';
import { logActivity } from '../planner.ts';

interface GroupRow {
  id: string; ownerId: string; name: string; exchangeDate: string | null; spendLimit: number | null;
  currency: string; note: string; inviteCode: string; drawnAt: string | null;
}
interface PersonRow {
  id: string; groupId: string; userId: string | null; name: string; avatar: string; wishlist: string;
  token: string | null; revealedAt: string | null; position: number;
}

const secret = () => randomBytes(24).toString('base64url');
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

/**
 * Who drew whom is only ever returned by `/santa/mine/:token`, for that token's holder.
 * Participants take their own token through the invite link, so the organiser never sees one.
 */
export function santaRoutes({ db }: Context) {
  const r = Router();
  const open = rateLimit(240, 10 * 60_000, 'Too many requests. Please wait a few minutes.');

  const people = (groupId: string) => db.all<PersonRow>('SELECT * FROM santaParticipants WHERE groupId = ? ORDER BY position', groupId);

  // --- Links that work without an account
  const byCode = (code: string) => {
    const g = db.get<GroupRow>('SELECT * FROM santaGroups WHERE inviteCode = ?', code);
    if (!g) throw notFound('This Secret Santa group');
    return g;
  };
  const byToken = (token: string) => {
    const p = db.get<PersonRow>('SELECT * FROM santaParticipants WHERE token = ?', token);
    if (!p) throw new HttpError(404, 'This private link is no longer valid. Ask the organiser to reset your spot, then open the invite again.');
    return p;
  };
  r.get('/santa/invite/:code', open, (req, res) => {
    const g = byCode(req.params.code as string);
    const host = db.get<{ name: string }>('SELECT name FROM users WHERE id = ?', g.ownerId)!;
    const out: SantaInvite = {
      groupName: g.name, hostName: host.name, exchangeDate: g.exchangeDate, spendLimit: g.spendLimit, currency: g.currency, drawn: !!g.drawnAt,
      participants: people(g.id).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, claimed: p.token !== null })),
    };
    res.json(out);
  });
  r.post('/santa/invite/:code/claim/:personId', open, (req, res) => {
    const g = byCode(req.params.code as string);
    const token = secret();
    const id = req.params.personId as string;
    const inGroupAlready = req.user && db.get('SELECT id FROM santaParticipants WHERE groupId = ? AND userId = ? AND id <> ?', g.id, req.user.id, id);
    const changed = db.run(
      'UPDATE santaParticipants SET token = ?, userId = COALESCE(userId, ?) WHERE id = ? AND groupId = ? AND token IS NULL',
      token, req.user && !inGroupAlready ? req.user.id : null, id, g.id);
    if (!changed) throw new HttpError(409, 'Someone has already taken this name. If that was not you, ask the organiser to reset it.');
    res.status(201).json({ token });
  });

  const reveal = (p: PersonRow, show: boolean): SantaReveal => {
    const g = db.get<GroupRow>('SELECT * FROM santaGroups WHERE id = ?', p.groupId)!;
    const match = show && g.drawnAt
      ? db.get<PersonRow>('SELECT p.* FROM santaDraws d JOIN santaParticipants p ON p.id = d.receiverId WHERE d.giverId = ?', p.id)
      : undefined;
    return {
      groupName: g.name, exchangeDate: g.exchangeDate, spendLimit: g.spendLimit, currency: g.currency, note: g.note,
      drawn: !!g.drawnAt, revealed: !!p.revealedAt, me: { name: p.name, avatar: p.avatar, wishlist: p.wishlist },
      match: match ? { name: match.name, avatar: match.avatar, wishlist: match.wishlist } : null,
    };
  };
  r.get('/santa/mine/:token', open, (req, res) => {
    const p = byToken(req.params.token as string);
    res.setHeader('Cache-Control', 'no-store');
    res.json(reveal(p, !!p.revealedAt));
  });
  r.post('/santa/mine/:token/reveal', open, (req, res) => {
    const p = byToken(req.params.token as string);
    if (!db.get('SELECT giverId FROM santaDraws WHERE giverId = ?', p.id)) throw new HttpError(409, 'The names have not been drawn yet.');
    db.run('UPDATE santaParticipants SET revealedAt = COALESCE(revealedAt, ?) WHERE id = ?', now(), p.id);
    res.setHeader('Cache-Control', 'no-store');
    res.json(reveal(byToken(p.token!), true));
  });
  r.patch('/santa/mine/:token', open, (req, res) => {
    const p = byToken(req.params.token as string);
    db.update('santaParticipants', p.id, parse(wishlistSchema, req.body));
    res.json(reveal(byToken(p.token!), !!p.revealedAt));
  });

  // --- Organising
  r.use('/santa/groups', requireUser);
  const view = (g: GroupRow, userId: string): SantaGroup => {
    const list = people(g.id);
    return {
      id: g.id, name: g.name, exchangeDate: g.exchangeDate, spendLimit: g.spendLimit, currency: g.currency, note: g.note, inviteCode: g.inviteCode,
      drawnAt: g.drawnAt, isOwner: g.ownerId === userId, myToken: list.find((p) => p.userId === userId)?.token ?? null,
      participants: list.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, wishlist: p.wishlist, claimed: p.token !== null, revealed: p.revealedAt !== null, isMe: p.userId === userId })),
      exclusions: g.ownerId === userId ? db.all('SELECT id, a, b FROM santaExclusions WHERE groupId = ?', g.id) : [],
    };
  };
  const visible = (db: Db, id: string, userId: string) => {
    const g = db.get<GroupRow>('SELECT * FROM santaGroups WHERE id = ?', id);
    if (!g || (g.ownerId !== userId && !db.get('SELECT id FROM santaParticipants WHERE groupId = ? AND userId = ?', id, userId))) throw notFound('That group');
    return g;
  };
  const owned = (id: string, userId: string) => {
    const g = visible(db, id, userId);
    if (g.ownerId !== userId) throw new HttpError(403, 'Only the organiser can change this group.');
    return g;
  };
  /** Any change to who is taking part makes the old draw wrong, so it is thrown away. */
  const undraw = (id: string) => {
    db.run('DELETE FROM santaDraws WHERE groupId = ?', id);
    db.run('UPDATE santaParticipants SET revealedAt = NULL WHERE groupId = ?', id);
    db.run('UPDATE santaGroups SET drawnAt = NULL WHERE id = ?', id);
  };
  const addPerson = (groupId: string, ownerId: string, p: { name: string; wishlist?: string; userId?: string; avatar?: string; token?: string }) => {
    const all = people(groupId);
    if (all.length >= 60) throw new HttpError(400, 'A group can have up to 60 people.');
    if (all.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) throw new HttpError(409, `${p.name} is already in this group. Add a surname or initial.`, { fields: { name: 'This name is already taken.' } });
    const position = (all.at(-1)?.position ?? -1) + 1;
    // Someone the organiser already plans for keeps the same face here.
    const known = db.get<{ avatar: string }>('SELECT avatar FROM recipients WHERE userId = ? AND lower(name) = lower(?)', ownerId, p.name);
    const avatars = USER_AVATARS.filter((a) => a !== 'dog');
    db.insert('santaParticipants', { groupId, name: p.name, wishlist: p.wishlist ?? '', userId: p.userId, avatar: p.avatar ?? known?.avatar ?? avatars[position % avatars.length]!, token: p.token, position });
  };

  r.get('/santa/groups', (req, res) => {
    const rows = db.all<GroupRow>('SELECT * FROM santaGroups WHERE ownerId = ?1 OR id IN (SELECT groupId FROM santaParticipants WHERE userId = ?1) ORDER BY createdAt DESC', req.user!.id);
    res.json(rows.map((g) => view(g, req.user!.id)));
  });
  r.post('/santa/groups', (req, res) => {
    const { includeMe, participants, ...b } = parse(santaCreateSchema, req.body);
    const u = req.user!;
    const id = db.tx(() => {
      const groupId = db.insert('santaGroups', { ...b, ownerId: u.id, currency: u.settings.currency, inviteCode: secret(), createdAt: now() });
      if (includeMe) addPerson(groupId, u.id, { name: u.name, userId: u.id, avatar: u.avatar, token: secret() });
      participants.forEach((name) => addPerson(groupId, u.id, { name }));
      logActivity(db, u.id, 'santa', `Started the Secret Santa group ${b.name}`);
      return groupId;
    });
    res.status(201).json(view(owned(id, u.id), u.id));
  });
  r.get('/santa/groups/:id', (req, res) => void res.json(view(visible(db, req.params.id, req.user!.id), req.user!.id)));
  r.patch('/santa/groups/:id', (req, res) => {
    const g = owned(req.params.id, req.user!.id);
    db.update('santaGroups', g.id, parsePatch(santaGroupSchema.partial(), req.body));
    res.json(view(owned(g.id, req.user!.id), req.user!.id));
  });
  r.delete('/santa/groups/:id', (req, res) => {
    const g = owned(req.params.id, req.user!.id);
    db.run('DELETE FROM santaGroups WHERE id = ?', g.id);
    res.json({ ok: true });
  });

  const person = (groupId: string, id: string) => {
    const p = db.get<PersonRow>('SELECT * FROM santaParticipants WHERE id = ? AND groupId = ?', id, groupId);
    if (!p) throw notFound('That participant');
    return p;
  };
  const change = (id: string, userId: string, work: (g: GroupRow) => void) => {
    const g = owned(id, userId);
    db.tx(() => work(g));
    return view(owned(id, userId), userId);
  };
  r.post('/santa/groups/:id/participants', (req, res) => {
    const b = parse(participantSchema, req.body);
    res.status(201).json(change(req.params.id, req.user!.id, (g) => { addPerson(g.id, g.ownerId, b); undraw(g.id); }));
  });
  /** The organiser can fix a name, or a wishlist until its owner has taken their spot. */
  r.patch('/santa/groups/:id/participants/:pid', (req, res) => {
    const b = parsePatch(participantSchema.partial(), req.body);
    res.json(change(req.params.id, req.user!.id, (g) => {
      const p = person(g.id, req.params.pid);
      if (b.wishlist !== undefined && p.token && p.userId !== req.user!.id) throw new HttpError(403, `${p.name} manages their own wishlist now.`);
      if (b.name && people(g.id).some((x) => x.id !== p.id && x.name.toLowerCase() === b.name!.toLowerCase())) throw new HttpError(409, 'That name is already taken.', { fields: { name: 'This name is already taken.' } });
      db.update('santaParticipants', p.id, b);
    }));
  });
  r.delete('/santa/groups/:id/participants/:pid', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      db.run('DELETE FROM santaParticipants WHERE id = ?', person(g.id, req.params.pid).id);
      undraw(g.id);
    }));
  });
  /** For a lost link or a name taken by mistake: the old private link stops working. */
  r.post('/santa/groups/:id/participants/:pid/reset', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      const p = person(g.id, req.params.pid);
      const mine = p.userId === req.user!.id;
      db.run('UPDATE santaParticipants SET token = ?, userId = ?, revealedAt = NULL WHERE id = ?', mine ? secret() : null, mine ? p.userId : null, p.id);
    }));
  });
  r.post('/santa/groups/:id/exclusions', (req, res) => {
    const b = parse(exclusionSchema, req.body);
    res.status(201).json(change(req.params.id, req.user!.id, (g) => {
      person(g.id, b.a); person(g.id, b.b);
      if (db.get('SELECT id FROM santaExclusions WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)', b.a, b.b)) throw new HttpError(409, 'That pair is already kept apart.');
      db.insert('santaExclusions', { ...b, groupId: g.id });
      undraw(g.id);
    }));
  });
  r.delete('/santa/groups/:id/exclusions/:eid', (req, res) => {
    // Removing a rule leaves an existing draw valid, so it stands.
    res.json(change(req.params.id, req.user!.id, (g) => void db.run('DELETE FROM santaExclusions WHERE id = ? AND groupId = ?', req.params.eid, g.id)));
  });
  r.post('/santa/groups/:id/draw', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      const ids = people(g.id).map((p) => p.id);
      const exclusions = db.all<{ a: string; b: string }>('SELECT a, b FROM santaExclusions WHERE groupId = ?', g.id).map((e): [string, string] => [e.a, e.b]);
      let draw: Map<string, string>;
      try {
        draw = drawNames({ ids, exclusions }, secureRandom);
      } catch (e) {
        if (e instanceof DrawError) throw new HttpError(409, e.message);
        throw e;
      }
      undraw(g.id);
      for (const [giverId, receiverId] of draw) db.run('INSERT INTO santaDraws (giverId, groupId, receiverId) VALUES (?, ?, ?)', giverId, g.id, receiverId);
      db.run('UPDATE santaGroups SET drawnAt = ? WHERE id = ?', now(), g.id);
      logActivity(db, req.user!.id, 'santa', `Drew names for ${g.name}`);
    }));
  });
  return r;
}

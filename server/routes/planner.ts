import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { today } from '../../shared/dates.ts';
import { recommend } from '../../shared/recommend.ts';
import type { RecommendInput } from '../../shared/recommend.ts';
import { eventSchema, giftCreateSchema, giftPatchSchema, imageSchema, memorySchema, recipientSchema, rejectSchema, statusSchema, stepSchema, suggestSchema } from '../../shared/schemas.ts';
import { STATUS_LABEL, emptyPrep, isReady, setStatus, setStep } from '../../shared/status.ts';
import type { Progress } from '../../shared/status.ts';
import type { Gift, SuggestionResult } from '../../shared/types.ts';
import type { Context } from '../app.ts';
import { now } from '../db.ts';
import { HttpError, notFound, parse, parsePatch, rateLimit } from '../http.ts';
import { logActivity, ownGift, ownImage, ownMemory, ownRecipient, readPlanner } from '../planner.ts';
import { pushGiftToItem, releaseItem, unlinkItems } from '../sharing.ts';

const MAGIC: [string, (b: Buffer) => boolean][] = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'],
  ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
];

export function plannerRoutes({ db, bus, suggester }: Context) {
  const r = Router();
  const uid = (req: { user?: { id: string } }) => req.user!.id;

  r.get('/planner', (req, res) => void res.json(readPlanner(db, uid(req))));

  // --- Recipients
  r.post('/recipients', (req, res) => {
    const b = parse(recipientSchema, req.body);
    ownImage(db, uid(req), b.photo);
    const id = db.insert('recipients', { ...b, userId: uid(req), createdAt: now() });
    logActivity(db, uid(req), 'recipient', `Added ${b.name} to your recipients`);
    res.status(201).json(ownRecipient(db, uid(req), id));
  });
  r.patch('/recipients/:id', (req, res) => {
    ownRecipient(db, uid(req), req.params.id);
    const b = parsePatch(recipientSchema.partial(), req.body);
    ownImage(db, uid(req), b.photo);
    db.update('recipients', req.params.id, b);
    for (const g of db.all<{ groupId: string }>('SELECT groupId FROM groupPeople WHERE recipientId = ?', req.params.id)) bus.publish(g.groupId);
    res.json(ownRecipient(db, uid(req), req.params.id));
  });
  /** Gifts are kept, without a recipient, unless `?gifts=delete`: money may already have been spent on them. */
  r.delete('/recipients/:id', (req, res) => {
    const p = ownRecipient(db, uid(req), req.params.id);
    const shared = db.all<{ id: string; groupId: string }>('SELECT id, groupId FROM groupPeople WHERE recipientId = ?', p.id);
    db.tx(() => {
      if (req.query.gifts === 'delete') {
        for (const g of db.all<{ id: string; sharedItemId: string | null }>('SELECT id, sharedItemId FROM gifts WHERE recipientId = ? AND userId = ?', p.id, uid(req))) {
          if (g.sharedItemId) releaseItem(db, bus, g.sharedItemId);
          db.run('DELETE FROM gifts WHERE id = ?', g.id);
        }
      } else db.run('UPDATE gifts SET forLabel = ? WHERE recipientId = ? AND forLabel IS NULL', p.name, p.id);
      shared.forEach((s) => unlinkItems(db, 'personId', s.id));
      db.run('DELETE FROM recipients WHERE id = ?', p.id);
      logActivity(db, uid(req), 'recipient', `Removed ${p.name} from your recipients`);
    });
    shared.forEach((s) => bus.publish(s.groupId));
    res.json({ ok: true });
  });

  // --- Memories
  r.post('/memories', (req, res) => {
    const b = parse(memorySchema, req.body);
    const p = ownRecipient(db, uid(req), b.recipientId);
    ownImage(db, uid(req), b.photo);
    const id = db.insert('memories', { ...b, userId: uid(req), createdAt: now() });
    logActivity(db, uid(req), 'memory', `Saved a memory about ${p.name}`);
    res.status(201).json(ownMemory(db, uid(req), id));
  });
  r.patch('/memories/:id', (req, res) => {
    ownMemory(db, uid(req), req.params.id);
    const b = parsePatch(memorySchema.partial(), req.body);
    if (b.recipientId) ownRecipient(db, uid(req), b.recipientId);
    ownImage(db, uid(req), b.photo);
    db.update('memories', req.params.id, b);
    res.json(ownMemory(db, uid(req), req.params.id));
  });
  r.delete('/memories/:id', (req, res) => {
    ownMemory(db, uid(req), req.params.id);
    db.run('DELETE FROM memories WHERE id = ?', req.params.id);
    res.json({ ok: true });
  });

  // --- Gifts
  const forWhom = (g: Pick<Gift, 'recipientId' | 'forLabel'>, userId: string) => {
    const n = g.recipientId ? ownRecipient(db, userId, g.recipientId).name : g.forLabel;
    return n ? ` for ${n}` : '';
  };
  const saveProgress = (userId: string, g: Gift, next: Progress, actual?: number | null): Gift => {
    const bought = next.prep.purchased;
    db.tx(() => {
      db.update('gifts', g.id, {
        ...next,
        purchasedAt: bought ? (g.purchasedAt ?? today()) : null,
        ...(!bought && g.prep.purchased ? { actual: null, returnStatus: 'none' } : actual !== undefined ? { actual } : {}),
      });
      const after = ownGift(db, userId, g.id);
      if (after.status !== g.status) {
        const text = {
          idea: `Moved ${g.name} back to ideas`, planned: `Planned ${g.name}`, purchased: `Purchased ${g.name}`,
          wrapped: `Wrapped ${g.name}`, delivered: `Handed over ${g.name}`,
        }[after.status];
        logActivity(db, userId, after.status, text + (after.status === 'idea' ? '' : forWhom(g, userId)));
      } else if (isReady(after.prep) && !isReady(g.prep)) logActivity(db, userId, 'ready', `${g.name} is ready to give`);
    });
    const after = ownGift(db, userId, g.id);
    if (after.prep.purchased !== g.prep.purchased) pushGiftToItem(db, bus, after);
    return after;
  };

  r.post('/gifts', (req, res) => {
    const { status, memoryId, ...b } = parse(giftCreateSchema, req.body);
    const p = b.recipientId ? ownRecipient(db, uid(req), b.recipientId) : null;
    const memory = memoryId ? ownMemory(db, uid(req), memoryId) : null;
    ownImage(db, uid(req), b.photo);
    const progress = setStatus({ planned: false, prep: emptyPrep() }, status);
    const id = db.tx(() => {
      const giftId = db.insert('gifts', { ...b, ...progress, purchasedAt: progress.prep.purchased ? today() : null, userId: uid(req), createdAt: now() });
      if (memory) db.run('UPDATE memories SET giftId = ? WHERE id = ?', giftId, memory.id);
      const who = p ? ` for ${p.name}` : '';
      logActivity(db, uid(req), status, status === 'idea' ? `Saved an idea${who}: ${b.name}` : status === 'planned' ? `Added ${b.name}${who} to your shopping list` : `Added ${b.name}${who}, already ${STATUS_LABEL[status].toLowerCase()}`);
      return giftId;
    });
    res.status(201).json(ownGift(db, uid(req), id));
  });
  r.patch('/gifts/:id', (req, res) => {
    const before = ownGift(db, uid(req), req.params.id);
    const b = parsePatch(giftPatchSchema, req.body);
    if (b.recipientId) ownRecipient(db, uid(req), b.recipientId);
    ownImage(db, uid(req), b.photo);
    if (b.returnStatus && b.returnStatus !== 'none' && !before.prep.purchased) throw new HttpError(400, 'Only a purchased gift can be returned.');
    db.update('gifts', before.id, b);
    const after = ownGift(db, uid(req), before.id);
    if (after.returnStatus !== before.returnStatus) {
      pushGiftToItem(db, bus, after);
      if (after.returnStatus !== 'none') logActivity(db, uid(req), 'return', { requested: `Started returning ${after.name}`, sent: `Sent ${after.name} back`, refunded: `${after.name} was refunded` }[after.returnStatus]);
    }
    res.json(after);
  });
  r.post('/gifts/:id/step', (req, res) => {
    const g = ownGift(db, uid(req), req.params.id);
    const { step, done } = parse(stepSchema, req.body);
    res.json(saveProgress(uid(req), g, setStep(g, step, done)));
  });
  r.post('/gifts/:id/status', (req, res) => {
    const g = ownGift(db, uid(req), req.params.id);
    const { status, actual } = parse(statusSchema, req.body);
    const hasActual = Object.hasOwn(req.body as object, 'actual');
    res.json(saveProgress(uid(req), g, setStatus(g, status), hasActual ? (actual ?? null) : undefined));
  });
  r.delete('/gifts/:id', (req, res) => {
    const g = ownGift(db, uid(req), req.params.id);
    db.tx(() => {
      db.run('DELETE FROM gifts WHERE id = ?', g.id);
      logActivity(db, uid(req), 'removed', `Removed ${g.name}`);
    });
    if (g.sharedItemId) releaseItem(db, bus, g.sharedItemId);
    res.json({ ok: true });
  });

  // --- Own reminders
  r.post('/events', (req, res) => {
    const b = parse(eventSchema, req.body);
    res.status(201).json({ ...b, id: db.insert('events', { ...b, userId: uid(req) }) });
  });
  r.patch('/events/:id', (req, res) => {
    const b = parsePatch(eventSchema.partial(), req.body);
    if (!db.get('SELECT id FROM events WHERE id = ? AND userId = ?', req.params.id, uid(req))) throw notFound('That reminder');
    db.update('events', req.params.id, b);
    res.json({ ok: true });
  });
  r.delete('/events/:id', (req, res) => {
    if (!db.run('DELETE FROM events WHERE id = ? AND userId = ?', req.params.id, uid(req))) throw notFound('That reminder');
    res.json({ ok: true });
  });

  // --- Gift ideas
  const aiLimit = rateLimit(40, 60 * 60_000, 'That is a lot of ideas in one hour.');
  r.post('/suggestions', async (req, res) => {
    const b = parse(suggestSchema, req.body);
    const p = readPlanner(db, uid(req));
    const recipient = ownRecipient(db, uid(req), b.recipientId);
    const input: RecommendInput = {
      recipient, memories: p.memories.filter((m) => m.recipientId === recipient.id), gifts: p.gifts,
      rejected: p.rejected.filter((x) => x.recipientId === recipient.id).map((x) => x.name),
      shown: b.shown, budget: b.budget, currency: req.user!.settings.currency, category: b.category,
    };
    let notice: string | null = null;
    if (b.source === 'claude' && suggester && req.user!.settings.useAi) {
      try {
        aiLimit(req, res, () => {});
        const suggestions = await suggester(input);
        if (suggestions.length) {
          const out: SuggestionResult = { source: 'claude', notice, suggestions, exhausted: false };
          return void res.json(out);
        }
        notice = 'Claude had no new ideas within these limits, so these come from MPHO’s own library.';
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        notice = `${e.message} These come from MPHO’s own library instead.`;
      }
    }
    const { suggestions, exhausted, thin } = recommend(input);
    if (!notice && thin) notice = `There is not much to go on yet. Add a few interests or memories for ${recipient.name} and the ideas get better.`;
    const out: SuggestionResult = { source: 'library', notice, suggestions, exhausted };
    res.json(out);
  });
  r.post('/rejected', (req, res) => {
    const b = parse(rejectSchema, req.body);
    ownRecipient(db, uid(req), b.recipientId);
    db.run('INSERT OR IGNORE INTO rejected (id, userId, recipientId, name) VALUES (?, ?, ?, ?)', randomUUID(), uid(req), b.recipientId, b.name);
    res.status(201).json({ ok: true });
  });
  r.delete('/rejected', (req, res) => {
    const b = parse(rejectSchema, req.body);
    db.run('DELETE FROM rejected WHERE userId = ? AND recipientId = ? AND name = ?', uid(req), b.recipientId, b.name);
    res.json({ ok: true });
  });

  // --- Pictures
  r.post('/images', (req, res) => {
    const { data } = parse(imageSchema, req.body);
    const comma = data.indexOf(',');
    const bytes = /^data:image\/(?:png|jpeg|webp);base64$/.test(data.slice(0, comma)) ? Buffer.from(data.slice(comma + 1), 'base64') : null;
    const mime = bytes && MAGIC.find(([, test]) => test(bytes))?.[0];
    if (!bytes || !mime) throw new HttpError(400, 'Use a JPG, PNG or WebP picture.');
    const { n } = db.get<{ n: number }>('SELECT COUNT(*) n FROM images WHERE userId = ?', uid(req))!;
    if (n >= 500) throw new HttpError(400, 'You have reached the limit of 500 pictures.');
    res.status(201).json({ id: db.insert('images', { userId: uid(req), mime, data: bytes, createdAt: now() }) });
  });
  /** Ids are random and only handed to people who may see the picture; a session is still required. */
  r.get('/images/:id', (req, res) => {
    const img = db.get<{ mime: string; data: Uint8Array }>('SELECT mime, data FROM images WHERE id = ?', req.params.id);
    if (!img) throw notFound('That picture');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.type(img.mime).send(Buffer.from(img.data));
  });
  return r;
}

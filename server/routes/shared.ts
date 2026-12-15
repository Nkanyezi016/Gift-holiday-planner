import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import type { Response } from 'express';
import { words } from '../../shared/recommend.ts';
import { assignSchema, commentSchema, groupSchema, itemPatchSchema, itemSchema, personPatchSchema, sharePersonSchema } from '../../shared/schemas.ts';
import { emptyPrep } from '../../shared/status.ts';
import type { Recipient, ShareableField, SharedComment, SharedGroup, SharedGroupSummary, SharedItem, SharedMember, SharedPerson } from '../../shared/types.ts';
import type { Context } from '../app.ts';
import { requireUser } from '../auth.ts';
import { now } from '../db.ts';
import { HttpError, notFound, parse, parsePatch } from '../http.ts';
import { logActivity, ownRecipient } from '../planner.ts';
import { releaseMember, unlinkItems } from '../sharing.ts';

interface GroupRow { id: string; ownerId: string; name: string; description: string; inviteCode: string }
interface PersonRow { id: string; groupId: string; recipientId: string; sharedBy: string; fields: ShareableField[]; shareBirthday: boolean; wishlist: string; hiddenFrom: string[] }
interface ItemRow extends Omit<SharedItem, 'status'> { groupId: string; purchased: boolean }

/** "Kindle e-reader" and "E-reader (Kindle)" are the same idea; "Blue scarf" and "Blue mug" are not. */
export function looksLike(a: string, b: string): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const x = new Set(words(a));
  const y = new Set(words(b));
  const both = [...x].filter((w) => y.has(w)).length;
  return both > 0 && both / Math.min(x.size, y.size) >= 0.66;
}

export function sharedRoutes({ db, bus }: Context) {
  const r = Router();
  r.use('/groups', requireUser);

  const membership = (id: string, userId: string): GroupRow => {
    const g = db.get<GroupRow>('SELECT g.* FROM groups g JOIN groupMembers m ON m.groupId = g.id WHERE g.id = ? AND m.userId = ?', id, userId);
    if (!g) throw notFound('That group');
    return g;
  };
  const ownerOnly = (g: GroupRow, userId: string) => {
    if (g.ownerId !== userId) throw new HttpError(403, 'Only the person who started the group can do that.');
  };
  const members = (g: GroupRow): SharedMember[] =>
    db.all<{ userId: string; name: string; avatar: string }>('SELECT u.id AS userId, u.name, u.avatar FROM groupMembers m JOIN users u ON u.id = m.userId WHERE m.groupId = ? ORDER BY m.joinedAt', g.id)
      .map((m) => ({ ...m, isOwner: m.userId === g.ownerId }));

  const canSee = (p: PersonRow, userId: string) => p.sharedBy === userId || !p.hiddenFrom.includes(userId);
  const visiblePeople = (groupId: string, userId: string) =>
    db.all<PersonRow>('SELECT * FROM groupPeople WHERE groupId = ? ORDER BY createdAt', groupId).filter((p) => canSee(p, userId));
  /** Someone a surprise is hidden from gets the same answer as if it did not exist. */
  const person = (groupId: string, id: string, userId: string) => {
    const p = db.get<PersonRow>('SELECT * FROM groupPeople WHERE id = ? AND groupId = ?', id, groupId);
    if (!p || !canSee(p, userId)) throw notFound('That person');
    return p;
  };
  const item = (groupId: string, id: string, userId: string) => {
    const i = db.get<ItemRow>('SELECT * FROM groupItems WHERE id = ? AND groupId = ?', id, groupId);
    if (!i) throw notFound('That gift');
    person(groupId, i.personId, userId);
    return i;
  };
  const items = (groupId: string, people: Set<string>): SharedItem[] =>
    db.all<ItemRow>('SELECT * FROM groupItems WHERE groupId = ? ORDER BY createdAt', groupId).filter((i) => people.has(i.personId))
      .map(({ groupId: _, purchased, ...i }) => ({ ...i, status: purchased ? 'purchased' : i.claimedBy ? 'claimed' : 'open' }));

  const view = (g: GroupRow, userId: string): SharedGroup => {
    const rows = visiblePeople(g.id, userId);
    const ids = new Set(rows.map((p) => p.id));
    const people = rows.map((p): SharedPerson => {
      const rec = db.get<Recipient>('SELECT * FROM recipients WHERE id = ?', p.recipientId)!;
      return {
        id: p.id, name: rec.name, avatar: rec.avatar, photo: rec.photo, relationship: rec.relationship, birthday: p.shareBirthday ? rec.birthday : null,
        details: Object.fromEntries(p.fields.filter((f) => rec[f].length).map((f) => [f, rec[f]])), wishlist: p.wishlist, sharedBy: p.sharedBy,
        // Only the person who set up the surprise sees who it is hidden from.
        hiddenFrom: p.sharedBy === userId ? p.hiddenFrom : [],
      };
    });
    const list = items(g.id, ids);
    const itemIds = new Set(list.map((i) => i.id));
    const comments = db.all<SharedComment>('SELECT id, personId, itemId, userId, text, createdAt FROM groupComments WHERE groupId = ? ORDER BY createdAt, rowid', g.id)
      .filter((c) => (!c.personId || ids.has(c.personId)) && (!c.itemId || itemIds.has(c.itemId)));
    return { id: g.id, name: g.name, description: g.description, inviteCode: g.inviteCode, isOwner: g.ownerId === userId, members: members(g), people, items: list, comments };
  };
  /** Run a change, tell the other members, and answer with the fresh group. */
  const change = (id: string, userId: string, work: (g: GroupRow) => void): SharedGroup => {
    const g = membership(id, userId);
    db.tx(() => work(g));
    bus.publish(id);
    return view(membership(id, userId), userId);
  };

  // --- Groups
  r.get('/groups', (req, res) => {
    const u = req.user!.id;
    const out = db.all<GroupRow>('SELECT g.* FROM groups g JOIN groupMembers m ON m.groupId = g.id WHERE m.userId = ? ORDER BY g.createdAt DESC', u).map((g): SharedGroupSummary => {
      const people = visiblePeople(g.id, u);
      const list = items(g.id, new Set(people.map((p) => p.id)));
      return {
        id: g.id, name: g.name, description: g.description, isOwner: g.ownerId === u, members: members(g), people: people.length,
        total: list.length, claimed: list.filter((i) => i.status === 'claimed').length, purchased: list.filter((i) => i.status === 'purchased').length,
      };
    });
    res.json(out);
  });
  r.post('/groups', (req, res) => {
    const b = parse(groupSchema, req.body);
    const u = req.user!.id;
    const id = db.tx(() => {
      const groupId = db.insert('groups', { ...b, ownerId: u, inviteCode: randomBytes(16).toString('base64url'), createdAt: now() });
      db.run('INSERT INTO groupMembers (groupId, userId, joinedAt) VALUES (?, ?, ?)', groupId, u, now());
      logActivity(db, u, 'shared', `Started the planning group ${b.name}`);
      return groupId;
    });
    res.status(201).json(view(membership(id, u), u));
  });
  r.get('/groups/:id', (req, res) => void res.json(view(membership(req.params.id, req.user!.id), req.user!.id)));
  r.patch('/groups/:id', (req, res) => {
    const b = parsePatch(groupSchema.partial(), req.body);
    res.json(change(req.params.id, req.user!.id, (g) => { ownerOnly(g, req.user!.id); db.update('groups', g.id, b); }));
  });
  r.delete('/groups/:id', (req, res) => {
    const g = membership(req.params.id, req.user!.id);
    ownerOnly(g, req.user!.id);
    db.tx(() => { unlinkItems(db, 'groupId', g.id); db.run('DELETE FROM groups WHERE id = ?', g.id); });
    bus.publish(g.id);
    res.json({ ok: true });
  });

  // --- Joining and leaving
  const byCode = (code: string) => {
    const g = db.get<GroupRow>('SELECT * FROM groups WHERE inviteCode = ?', code);
    if (!g) throw new HttpError(404, 'This invite is no longer valid. Ask for a new link.');
    return g;
  };
  r.get('/invites/:code', (req, res) => {
    const g = byCode(req.params.code);
    const m = members(g);
    res.json({ id: g.id, name: g.name, description: g.description, host: m.find((x) => x.isOwner)?.name ?? '', members: m.length, joined: m.some((x) => x.userId === req.user?.id) });
  });
  r.post('/invites/:code', requireUser, (req, res) => {
    const g = byCode(req.params.code as string);
    if (db.run('INSERT OR IGNORE INTO groupMembers (groupId, userId, joinedAt) VALUES (?, ?, ?)', g.id, req.user!.id, now())) {
      logActivity(db, req.user!.id, 'shared', `Joined the planning group ${g.name}`);
      bus.publish(g.id);
    }
    res.json({ id: g.id });
  });
  r.post('/groups/:id/invite', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => { ownerOnly(g, req.user!.id); db.update('groups', g.id, { inviteCode: randomBytes(16).toString('base64url') }); }));
  });
  /** Leave, or be removed by the owner. People they shared go with them. */
  r.delete('/groups/:id/members/:userId', (req, res) => {
    const g = membership(req.params.id, req.user!.id);
    const who = req.params.userId;
    if (who !== req.user!.id) ownerOnly(g, req.user!.id);
    if (who === g.ownerId) throw new HttpError(400, 'You started this group, so you can delete it but not leave it.');
    db.tx(() => {
      releaseMember(db, g.id, who);
      for (const p of db.all<{ id: string }>('SELECT id FROM groupPeople WHERE groupId = ? AND sharedBy = ?', g.id, who)) unlinkItems(db, 'personId', p.id);
      db.run('DELETE FROM groupPeople WHERE groupId = ? AND sharedBy = ?', g.id, who);
      db.run('DELETE FROM groupMembers WHERE groupId = ? AND userId = ?', g.id, who);
    });
    bus.publish(g.id);
    bus.drop(g.id, who);
    res.json({ ok: true });
  });

  // --- People
  const checkHidden = (g: GroupRow, ids: string[], sharer: string) => {
    const known = new Set(members(g).map((m) => m.userId));
    if (ids.some((i) => !known.has(i) || i === sharer)) throw new HttpError(400, 'You can only hide this from other members of the group.');
  };
  r.post('/groups/:id/people', (req, res) => {
    const b = parse(sharePersonSchema, req.body);
    const rec = ownRecipient(db, req.user!.id, b.recipientId);
    res.status(201).json(change(req.params.id, req.user!.id, (g) => {
      checkHidden(g, b.hiddenFrom, req.user!.id);
      if (db.get('SELECT id FROM groupPeople WHERE groupId = ? AND recipientId = ?', g.id, rec.id)) throw new HttpError(409, `${rec.name} is already in this group.`);
      db.insert('groupPeople', { ...b, groupId: g.id, sharedBy: req.user!.id, createdAt: now() });
    }));
  });
  r.patch('/groups/:id/people/:pid', (req, res) => {
    const b = parsePatch(personPatchSchema, req.body);
    res.json(change(req.params.id, req.user!.id, (g) => {
      const p = person(g.id, req.params.pid, req.user!.id);
      if (p.sharedBy !== req.user!.id) throw new HttpError(403, 'Only the person who shared this profile can change it.');
      if (b.hiddenFrom) checkHidden(g, b.hiddenFrom, req.user!.id);
      db.update('groupPeople', p.id, b);
    }));
  });
  r.delete('/groups/:id/people/:pid', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      const p = person(g.id, req.params.pid, req.user!.id);
      if (p.sharedBy !== req.user!.id) ownerOnly(g, req.user!.id);
      unlinkItems(db, 'personId', p.id);
      db.run('DELETE FROM groupPeople WHERE id = ?', p.id);
    }));
  });

  // --- Gifts in the group
  r.post('/groups/:id/items', (req, res) => {
    const { force, ...b } = parse(itemSchema, req.body);
    res.status(201).json(change(req.params.id, req.user!.id, (g) => {
      person(g.id, b.personId, req.user!.id);
      const twin = db.all<ItemRow>('SELECT * FROM groupItems WHERE personId = ?', b.personId).find((i) => looksLike(i.name, b.name));
      if (twin && !force) throw new HttpError(409, `“${twin.name}” is already on the list${twin.purchased ? ' and has been bought' : twin.claimedBy ? ' and someone is buying it' : ''}.`, { code: 'similar' });
      db.insert('groupItems', { ...b, groupId: g.id, addedBy: req.user!.id, createdAt: now() });
    }));
  });
  const canEdit = (g: GroupRow, i: ItemRow, userId: string) => {
    if (i.addedBy !== userId) ownerOnly(g, userId);
  };
  r.patch('/groups/:id/items/:iid', (req, res) => {
    const b = parsePatch(itemPatchSchema, req.body);
    res.json(change(req.params.id, req.user!.id, (g) => {
      const i = item(g.id, req.params.iid, req.user!.id);
      canEdit(g, i, req.user!.id);
      db.update('groupItems', i.id, b);
    }));
  });
  r.delete('/groups/:id/items/:iid', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      const i = item(g.id, req.params.iid, req.user!.id);
      canEdit(g, i, req.user!.id);
      if (i.claimedBy && i.claimedBy !== req.user!.id) throw new HttpError(409, 'Someone is already buying this. Ask them to release it first.');
      unlinkItems(db, 'id', i.id);
      db.run('DELETE FROM groupItems WHERE id = ?', i.id);
    }));
  });
  r.post('/groups/:id/items/:iid/assign', (req, res) => {
    const { userId } = parse(assignSchema, req.body);
    res.json(change(req.params.id, req.user!.id, (g) => {
      const i = item(g.id, req.params.iid, req.user!.id);
      if (userId) {
        if (!members(g).some((m) => m.userId === userId)) throw new HttpError(400, 'Choose someone in this group.');
        if (!canSee(person(g.id, i.personId, req.user!.id), userId)) throw new HttpError(400, 'This gift cannot be assigned to that member.');
        if (i.claimedBy && i.claimedBy !== userId) throw new HttpError(409, 'Someone else is already buying this.');
      }
      db.run('UPDATE groupItems SET assignedTo = ? WHERE id = ?', userId, i.id);
    }));
  });
  /** One statement decides who gets it, so two people tapping at once cannot both succeed. */
  r.post('/groups/:id/items/:iid/claim', (req, res) => {
    const u = req.user!.id;
    res.json(change(req.params.id, u, (g) => {
      const i = item(g.id, req.params.iid, u);
      if (!db.run('UPDATE groupItems SET claimedBy = ? WHERE id = ? AND claimedBy IS NULL', u, i.id)) {
        if (i.claimedBy === u) return;
        const who = members(g).find((m) => m.userId === i.claimedBy)?.name ?? 'Someone';
        throw new HttpError(409, `${who} is already buying this one.`);
      }
      const p = person(g.id, i.personId, u);
      const rec = db.get<{ name: string; userId: string }>('SELECT name, userId FROM recipients WHERE id = ?', p.recipientId)!;
      db.insert('gifts', {
        userId: u, recipientId: rec.userId === u ? p.recipientId : null, sharedItemId: i.id, forLabel: rec.name, name: i.name, description: i.note,
        category: i.category, estimate: i.estimate, link: i.link, planned: true, prep: emptyPrep(), createdAt: now(),
      });
      logActivity(db, u, 'shared', `Claimed ${i.name} for ${rec.name} in ${g.name}`);
    }));
  });
  r.post('/groups/:id/items/:iid/release', (req, res) => {
    const u = req.user!.id;
    res.json(change(req.params.id, u, (g) => {
      const i = item(g.id, req.params.iid, u);
      if (i.claimedBy !== u) throw new HttpError(403, 'Only the person buying this can release it.');
      if (i.purchased) throw new HttpError(409, 'You have already bought this. Mark it as not purchased on your shopping list first.');
      db.run('UPDATE groupItems SET claimedBy = NULL WHERE id = ?', i.id);
      db.run('DELETE FROM gifts WHERE userId = ? AND sharedItemId = ?', u, i.id);
    }));
  });

  // --- Comments
  r.post('/groups/:id/comments', (req, res) => {
    const b = parse(commentSchema, req.body);
    res.status(201).json(change(req.params.id, req.user!.id, (g) => {
      const i = b.itemId ? item(g.id, b.itemId, req.user!.id) : null;
      const personId = i ? i.personId : b.personId ? person(g.id, b.personId, req.user!.id).id : null;
      db.insert('groupComments', { text: b.text, itemId: i?.id ?? null, personId, groupId: g.id, userId: req.user!.id, createdAt: now() });
    }));
  });
  r.delete('/groups/:id/comments/:cid', (req, res) => {
    res.json(change(req.params.id, req.user!.id, (g) => {
      if (!db.run('DELETE FROM groupComments WHERE id = ? AND groupId = ? AND userId = ?', req.params.cid, g.id, req.user!.id)) throw notFound('That comment');
    }));
  });

  // --- Live updates
  r.get('/groups/:id/live', (req, res: Response) => {
    const g = membership(req.params.id as string, req.user!.id);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(': hello\n\n');
    const stop = bus.subscribe(g.id, req.user!.id, res);
    const beat = setInterval(() => res.write(': beat\n\n'), 25_000);
    res.on('close', () => { clearInterval(beat); stop(); });
  });
  return r;
}

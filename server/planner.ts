import type { Activity, Gift, Memory, Planner, PlannerEvent, Recipient, RejectedIdea } from '../shared/types.ts';
import { statusOf } from '../shared/status.ts';
import type { Db } from './db.ts';
import { now } from './db.ts';
import { notFound } from './http.ts';

type GiftRow = Omit<Gift, 'status'> & { userId?: string };
export const toGift = ({ userId: _, ...row }: GiftRow): Gift => ({ ...row, status: statusOf(row) });
const strip = <T extends object>(row: T & { userId?: string }): T => {
  const { userId: _, ...rest } = row;
  return rest as T;
};

export function readPlanner(db: Db, userId: string): Planner {
  return {
    recipients: db.all<Recipient>('SELECT * FROM recipients WHERE userId = ? ORDER BY name COLLATE NOCASE', userId).map(strip),
    memories: db.all<Memory>('SELECT * FROM memories WHERE userId = ? ORDER BY date DESC, createdAt DESC', userId).map(strip),
    gifts: db.all<GiftRow>('SELECT * FROM gifts WHERE userId = ? ORDER BY createdAt DESC', userId).map(toGift),
    events: db.all<PlannerEvent>('SELECT id, title, date, kind FROM events WHERE userId = ? ORDER BY date', userId),
    activity: db.all<Activity>('SELECT id, kind, text, createdAt FROM activity WHERE userId = ? ORDER BY createdAt DESC, rowid DESC LIMIT 30', userId),
    rejected: db.all<RejectedIdea>('SELECT id, recipientId, name FROM rejected WHERE userId = ?', userId),
    santaDates: db.all(
      `SELECT DISTINCT g.id, g.name AS title, g.exchangeDate AS date FROM santaGroups g
       LEFT JOIN santaParticipants p ON p.groupId = g.id AND p.userId = ?
       WHERE g.exchangeDate IS NOT NULL AND (g.ownerId = ? OR p.id IS NOT NULL)`, userId, userId),
  };
}

export function ownRecipient(db: Db, userId: string, id: string): Recipient {
  const r = db.get<Recipient>('SELECT * FROM recipients WHERE id = ? AND userId = ?', id, userId);
  if (!r) throw notFound('That person');
  return strip(r);
}
export function ownGift(db: Db, userId: string, id: string): Gift {
  const g = db.get<GiftRow>('SELECT * FROM gifts WHERE id = ? AND userId = ?', id, userId);
  if (!g) throw notFound('That gift');
  return toGift(g);
}
export function ownMemory(db: Db, userId: string, id: string): Memory {
  const m = db.get<Memory>('SELECT * FROM memories WHERE id = ? AND userId = ?', id, userId);
  if (!m) throw notFound('That memory');
  return strip(m);
}
/** Only the uploader can attach a picture. */
export function ownImage(db: Db, userId: string, id: string | null | undefined): void {
  if (id && !db.get('SELECT id FROM images WHERE id = ? AND userId = ?', id, userId)) throw notFound('That picture');
}

export function logActivity(db: Db, userId: string, kind: string, text: string): void {
  db.insert('activity', { userId, kind, text, createdAt: now() });
  db.run('DELETE FROM activity WHERE userId = ? AND id NOT IN (SELECT id FROM activity WHERE userId = ? ORDER BY createdAt DESC, rowid DESC LIMIT 200)', userId, userId);
}

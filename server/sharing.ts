import type { Gift } from '../shared/types.ts';
import type { Bus } from './bus.ts';
import type { Db } from './db.ts';

/** Keeps a claimed item in a shared group and the buyer's own copy of the gift in step. */

export function pushGiftToItem(db: Db, bus: Bus, gift: Pick<Gift, 'sharedItemId' | 'prep' | 'returnStatus'>): void {
  if (!gift.sharedItemId) return;
  const item = db.get<{ groupId: string }>('SELECT groupId FROM groupItems WHERE id = ?', gift.sharedItemId);
  if (!item) return;
  db.run('UPDATE groupItems SET purchased = ? WHERE id = ?', gift.prep.purchased && gift.returnStatus !== 'refunded', gift.sharedItemId);
  bus.publish(item.groupId);
}

/** The buyer deleted their copy, so the item is free for someone else. */
export function releaseItem(db: Db, bus: Bus, itemId: string): void {
  const item = db.get<{ groupId: string }>('SELECT groupId FROM groupItems WHERE id = ?', itemId);
  if (!item) return;
  db.run('UPDATE groupItems SET claimedBy = NULL, purchased = 0 WHERE id = ?', itemId);
  bus.publish(item.groupId);
}

/** Give up everything a member had claimed in a group. Their own list keeps the gifts, no longer linked. */
export function releaseMember(db: Db, groupId: string, userId: string): void {
  db.run('UPDATE gifts SET sharedItemId = NULL WHERE userId = ? AND sharedItemId IN (SELECT id FROM groupItems WHERE groupId = ?)', userId, groupId);
  db.run('UPDATE groupItems SET claimedBy = NULL, purchased = 0 WHERE groupId = ? AND claimedBy = ?', groupId, userId);
  db.run('UPDATE groupItems SET assignedTo = NULL WHERE groupId = ? AND assignedTo = ?', groupId, userId);
}

/** Before shared items disappear, unlink buyers' gifts so nothing they bought is lost. */
export function unlinkItems(db: Db, where: 'id' | 'personId' | 'groupId', value: string): void {
  db.run(`UPDATE gifts SET sharedItemId = NULL WHERE sharedItemId IN (SELECT id FROM groupItems WHERE ${where} = ?)`, value);
}

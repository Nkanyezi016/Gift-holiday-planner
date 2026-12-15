import type { Response } from 'express';

/**
 * Tells open pages that a shared group changed. Only the fact of a change is sent,
 * never its content, so each page re-reads what its own user may see.
 *
 * Listeners live in this process. To run several server instances, replace
 * `publish` with a message broker that every instance subscribes to.
 */
export class Bus {
  private listeners = new Map<string, Set<{ userId: string; res: Response }>>();

  subscribe(groupId: string, userId: string, res: Response): () => void {
    const set = this.listeners.get(groupId) ?? new Set();
    this.listeners.set(groupId, set);
    const entry = { userId, res };
    set.add(entry);
    return () => {
      set.delete(entry);
      if (!set.size) this.listeners.delete(groupId);
    };
  }
  publish(groupId: string): void {
    for (const { res } of this.listeners.get(groupId) ?? []) res.write('data: changed\n\n');
  }
  /** Close a removed member's streams straight away. */
  drop(groupId: string, userId: string): void {
    for (const l of this.listeners.get(groupId) ?? []) if (l.userId === userId) l.res.end();
  }
}

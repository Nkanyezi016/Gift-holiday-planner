import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

const MIGRATIONS = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, passwordHash TEXT NOT NULL,
    avatar TEXT NOT NULL, isDemo INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL, createdAt TEXT NOT NULL
  );
  CREATE TABLE sessions (
    tokenHash TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expiresAt INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(userId);

  CREATE TABLE images (
    id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, mime TEXT NOT NULL, data BLOB NOT NULL, createdAt TEXT NOT NULL
  );

  CREATE TABLE recipients (
    id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, avatar TEXT NOT NULL, photo TEXT, relationship TEXT NOT NULL, birthday TEXT, ageGroup TEXT,
    interests TEXT NOT NULL, colours TEXT NOT NULL, brands TEXT NOT NULL, personality TEXT NOT NULL, dislikes TEXT NOT NULL, categories TEXT NOT NULL,
    notes TEXT NOT NULL, budget REAL, createdAt TEXT NOT NULL
  );
  CREATE INDEX recipients_user ON recipients(userId);

  CREATE TABLE gifts (
    id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipientId TEXT REFERENCES recipients(id) ON DELETE SET NULL, sharedItemId TEXT, forLabel TEXT,
    name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, photo TEXT,
    estimate REAL, actual REAL, link TEXT, store TEXT, planned INTEGER NOT NULL, prep TEXT NOT NULL, purchasedAt TEXT,
    deliveryMethod TEXT, trackingRef TEXT, expectedDate TEXT, returnStatus TEXT NOT NULL DEFAULT 'none', returnBy TEXT,
    wrapNotes TEXT NOT NULL DEFAULT '', cardMessage TEXT NOT NULL DEFAULT '', personalNotes TEXT NOT NULL DEFAULT '', deliveryNotes TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL
  );
  CREATE INDEX gifts_user ON gifts(userId);
  CREATE INDEX gifts_shared ON gifts(sharedItemId);

  CREATE TABLE memories (
    id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipientId TEXT NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
    text TEXT NOT NULL, category TEXT, link TEXT, photo TEXT, date TEXT NOT NULL, giftId TEXT REFERENCES gifts(id) ON DELETE SET NULL, createdAt TEXT NOT NULL
  );
  CREATE INDEX memories_user ON memories(userId);

  CREATE TABLE events (id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL);
  CREATE TABLE activity (id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, createdAt TEXT NOT NULL);
  CREATE INDEX activity_user ON activity(userId, createdAt);
  CREATE TABLE rejected (
    id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, recipientId TEXT NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
    name TEXT NOT NULL, UNIQUE(recipientId, name)
  );

  CREATE TABLE santaGroups (
    id TEXT PRIMARY KEY, ownerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, exchangeDate TEXT, spendLimit REAL,
    currency TEXT NOT NULL, note TEXT NOT NULL, inviteCode TEXT NOT NULL UNIQUE, drawnAt TEXT, createdAt TEXT NOT NULL
  );
  CREATE TABLE santaParticipants (
    id TEXT PRIMARY KEY, groupId TEXT NOT NULL REFERENCES santaGroups(id) ON DELETE CASCADE, userId TEXT REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL, avatar TEXT NOT NULL, wishlist TEXT NOT NULL DEFAULT '', token TEXT UNIQUE, revealedAt TEXT, position INTEGER NOT NULL
  );
  CREATE INDEX santaParticipants_group ON santaParticipants(groupId);
  CREATE TABLE santaExclusions (
    id TEXT PRIMARY KEY, groupId TEXT NOT NULL REFERENCES santaGroups(id) ON DELETE CASCADE,
    a TEXT NOT NULL REFERENCES santaParticipants(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES santaParticipants(id) ON DELETE CASCADE
  );
  CREATE TABLE santaDraws (
    giverId TEXT PRIMARY KEY REFERENCES santaParticipants(id) ON DELETE CASCADE, groupId TEXT NOT NULL REFERENCES santaGroups(id) ON DELETE CASCADE,
    receiverId TEXT NOT NULL UNIQUE REFERENCES santaParticipants(id) ON DELETE CASCADE, CHECK (giverId <> receiverId)
  );

  CREATE TABLE groups (
    id TEXT PRIMARY KEY, ownerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL,
    inviteCode TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL
  );
  CREATE TABLE groupMembers (
    groupId TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, joinedAt TEXT NOT NULL,
    PRIMARY KEY (groupId, userId)
  );
  CREATE TABLE groupPeople (
    id TEXT PRIMARY KEY, groupId TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, recipientId TEXT NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
    sharedBy TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, fields TEXT NOT NULL, shareBirthday INTEGER NOT NULL, wishlist TEXT NOT NULL, hiddenFrom TEXT NOT NULL, createdAt TEXT NOT NULL,
    UNIQUE (groupId, recipientId)
  );
  CREATE TABLE groupItems (
    id TEXT PRIMARY KEY, groupId TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, personId TEXT NOT NULL REFERENCES groupPeople(id) ON DELETE CASCADE,
    name TEXT NOT NULL, note TEXT NOT NULL, link TEXT, category TEXT NOT NULL, estimate REAL,
    addedBy TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, assignedTo TEXT REFERENCES users(id) ON DELETE SET NULL,
    claimedBy TEXT REFERENCES users(id) ON DELETE SET NULL, purchased INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL
  );
  CREATE INDEX groupItems_group ON groupItems(groupId);
  CREATE TABLE groupComments (
    id TEXT PRIMARY KEY, groupId TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, personId TEXT REFERENCES groupPeople(id) ON DELETE CASCADE,
    itemId TEXT REFERENCES groupItems(id) ON DELETE CASCADE, userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, createdAt TEXT NOT NULL
  );
  CREATE INDEX groupComments_group ON groupComments(groupId);
  `,
];

const JSON_COLUMNS = new Set(['settings', 'interests', 'colours', 'brands', 'personality', 'dislikes', 'categories', 'prep', 'fields', 'hiddenFrom']);
const BOOL_COLUMNS = new Set(['isDemo', 'planned', 'shareBirthday', 'purchased']);

export type Value = string | number | boolean | null | object | Uint8Array;
export type Row = Record<string, Value>;

/** A thin layer over SQLite: JSON and boolean columns are converted, everything is a prepared statement. */
export class Db {
  readonly sql: DatabaseSync;
  private depth = 0;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.sql = new DatabaseSync(path);
    this.sql.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000;');
    const { user_version: at } = this.sql.prepare('PRAGMA user_version').get() as { user_version: number };
    for (let v = at; v < MIGRATIONS.length; v++) {
      this.tx(() => this.sql.exec(`${MIGRATIONS[v]}; PRAGMA user_version = ${v + 1};`));
    }
  }

  private out<T>(row: Record<string, unknown>): T {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      o[k] = JSON_COLUMNS.has(k) && typeof v === 'string' ? JSON.parse(v) : BOOL_COLUMNS.has(k) && v !== null ? v === 1 : v;
    }
    return o as T;
  }
  private in(v: Value | undefined): SQLInputValue {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v instanceof Uint8Array) return v;
    return typeof v === 'object' ? JSON.stringify(v) : v;
  }

  all<T>(query: string, ...args: Value[]): T[] {
    return this.sql.prepare(query).all(...args.map((a) => this.in(a))).map((r) => this.out<T>(r as Record<string, unknown>));
  }
  get<T>(query: string, ...args: Value[]): T | undefined {
    const r = this.sql.prepare(query).get(...args.map((a) => this.in(a)));
    return r ? this.out<T>(r as Record<string, unknown>) : undefined;
  }
  /** Returns how many rows changed. */
  run(query: string, ...args: Value[]): number {
    return Number(this.sql.prepare(query).run(...args.map((a) => this.in(a))).changes);
  }
  /** Table and column names only ever come from code, never from a request. */
  insert(table: string, row: object): string {
    const r = { id: randomUUID(), ...row } as Record<string, Value>;
    const keys = Object.keys(r);
    this.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map((k) => r[k] ?? null));
    return r.id as string;
  }
  update(table: string, id: string, patch: object): void {
    const p = patch as Record<string, Value>;
    const keys = Object.keys(p).filter((k) => p[k] !== undefined);
    if (keys.length) this.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map((k) => p[k]!), id);
  }
  tx<T>(work: () => T): T {
    if (this.depth) return work();
    this.sql.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const result = work();
      this.sql.exec('COMMIT');
      return result;
    } catch (e) {
      this.sql.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }
}

export const now = () => new Date().toISOString();

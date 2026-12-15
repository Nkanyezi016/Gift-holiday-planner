import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import type { Settings, User } from '../shared/types.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';

const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const SESSION_DAYS = 60;
const COOKIE = 'mpho_session';

export interface UserRow {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatar: string;
  isDemo: boolean;
  settings: Settings;
  createdAt: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserRow;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}
export async function checkPassword(password: string, stored: string | undefined): Promise<boolean> {
  // Do the same work for unknown accounts, so timing does not reveal which emails exist.
  const [salt, hash] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':') as [string, string];
  const got = await derive(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(got, Buffer.from(hash, 'hex')) && stored !== undefined;
}

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

function readCookie(req: Request): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? '');
  return m?.[1] ?? null;
}

export function startSession(db: Db, req: Request, res: Response, userId: string, days = SESSION_DAYS): void {
  const token = randomBytes(32).toString('base64url');
  const maxAge = days * 86_400_000;
  db.run('DELETE FROM sessions WHERE expiresAt < ?', Date.now());
  db.run('INSERT INTO sessions (tokenHash, userId, expiresAt) VALUES (?, ?, ?)', hashToken(token), userId, Date.now() + maxAge);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge, path: '/' });
}
export function endSession(db: Db, req: Request, res: Response): void {
  const token = readCookie(req);
  if (token) db.run('DELETE FROM sessions WHERE tokenHash = ?', hashToken(token));
  res.clearCookie(COOKIE, { path: '/' });
}
/** Sign out everywhere else, for example after a password change. */
export function endOtherSessions(db: Db, req: Request, userId: string): void {
  db.run('DELETE FROM sessions WHERE userId = ? AND tokenHash <> ?', userId, hashToken(readCookie(req) ?? ''));
}

export function loadUser(db: Db) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = readCookie(req);
    if (token) req.user = db.get<UserRow>('SELECT u.* FROM sessions s JOIN users u ON u.id = s.userId WHERE s.tokenHash = ? AND s.expiresAt > ?', hashToken(token), Date.now());
    next();
  };
}
export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  next();
}

export function publicUser(u: UserRow, aiAvailable: boolean): User {
  const { passwordHash: _, ...rest } = u;
  return { ...rest, aiAvailable };
}

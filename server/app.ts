import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { Suggester } from './ai.ts';
import { loadUser, requireUser } from './auth.ts';
import { Bus } from './bus.ts';
import type { Db } from './db.ts';
import { HttpError } from './http.ts';
import { accountRoutes } from './routes/account.ts';
import { plannerRoutes } from './routes/planner.ts';
import { santaRoutes } from './routes/santa.ts';
import { sharedRoutes } from './routes/shared.ts';

export interface Context {
  db: Db;
  bus: Bus;
  suggester: Suggester | null;
  /** When off, visitors skip the sign-in page and get their own planner with sample data. */
  signIn: boolean;
}

/** The JSON API, without a listener, so tests can run it against an in-memory database. */
export function createApp(db: Db, suggester: Suggester | null = null, signIn = true) {
  const ctx: Context = { db, bus: new Bus(), suggester, signIn };
  const app = express();
  app.disable('x-powered-by');
  // Set when running behind a reverse proxy, so client addresses and https are read correctly.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // Private Secret Santa and invite links must not leak to shops through the referrer.
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  const api = express.Router();
  api.use((req, _res, next) => {
    const { origin, host } = req.headers;
    if (req.method !== 'GET' && origin && URL.canParse(origin) && new URL(origin).host !== host) throw new HttpError(403, 'That request came from another site.');
    next();
  });
  api.use('/images', express.json({ limit: '4mb' }));
  api.use(express.json({ limit: '200kb' }));
  api.use(loadUser(db));
  api.use(accountRoutes(ctx));
  api.use(santaRoutes(ctx));
  api.use(sharedRoutes(ctx));
  api.use(requireUser, plannerRoutes(ctx));
  api.use(() => { throw new HttpError(404, 'There is nothing here.'); });
  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as Partial<HttpError> & { type?: string };
    if (res.headersSent) return void res.end();
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message, fields: err.fields, code: err.code });
    if (e.type === 'entity.too.large') return void res.status(413).json({ error: 'That is too large to upload.' });
    if (e.type === 'entity.parse.failed') return void res.status(400).json({ error: 'That request could not be read.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });
  app.use('/api', api);
  return app;
}

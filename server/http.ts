import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { fieldErrors } from '../shared/schemas.ts';

export class HttpError extends Error {
  status: number;
  fields?: Record<string, string>;
  code?: string;
  constructor(status: number, message: string, extra: { fields?: Record<string, string>; code?: string } = {}) {
    super(message);
    this.status = status;
    this.fields = extra.fields;
    this.code = extra.code;
  }
}
export const notFound = (what = 'That') => new HttpError(404, `${what} could not be found. It may have been removed.`);

export function parse<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body ?? {});
  if (r.success) return r.data;
  const fields = fieldErrors(r.error);
  throw new HttpError(400, Object.values(fields)[0] ?? 'Please check the form.', { fields });
}

/** Parse a partial update and keep only the keys that were sent, so schema defaults cannot overwrite stored values. */
export function parsePatch<S extends z.ZodType>(schema: S, body: unknown): Partial<z.output<S>> {
  const out = parse(schema, body) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(out).filter(([k]) => Object.hasOwn((body ?? {}) as object, k))) as Partial<z.output<S>>;
}

/** Small fixed-window limiter, kept in memory. Enough for one process. */
export function rateLimit(max: number, windowMs: number, message: string) {
  const hits = new Map<string, { n: number; until: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const t = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < t) hits.delete(k);
    const key = req.ip ?? 'unknown';
    const h = hits.get(key);
    if (!h || h.until < t) hits.set(key, { n: 1, until: t + windowMs });
    else if (++h.n > max) throw new HttpError(429, message);
    next();
  };
}

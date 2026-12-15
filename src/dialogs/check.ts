import type { z } from 'zod';
import { fieldErrors } from '../../shared/schemas.ts';
import { ApiError } from '../lib/api.ts';

/** Apply the server's own rules before sending, so mistakes show up straight away. */
export function check(schema: z.ZodType, value: unknown): void {
  const r = schema.safeParse(value);
  if (!r.success) throw new ApiError(400, 'Please check the highlighted fields.', fieldErrors(r.error));
}

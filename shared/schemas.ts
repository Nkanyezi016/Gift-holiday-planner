import { z } from 'zod';
import { CURRENCIES } from './money.ts';
import { AGE_GROUPS, CATEGORIES, RELATIONSHIPS, USER_AVATARS } from './options.ts';
import { PREP_STEPS, STATUSES } from './status.ts';

// Zod would otherwise try `new Function`, which the Content-Security-Policy refuses.
z.config({ jitless: true });

/** Request bodies. The server is the authority; the client reuses these to validate before sending. */

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const required = (what: string, max: number) => text(max).min(1, `${what} is needed.`);
const optional = (max: number) => text(max).nullish().transform((v) => v || null);

const isDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a real date.').refine(isDay, 'Use a real date.');
const optionalDay = z.union([day, z.literal(''), z.null()]).optional().transform((v) => v || null);
/** Year is optional, so `--02-29` is checked against a leap year. */
const birthday = z
  .union([z.string().regex(/^(\d{4}|-)-\d{2}-\d{2}$/, 'Use a real date.').refine((s) => isDay(s.startsWith('--') ? `2024-${s.slice(2)}` : s), 'Use a real date.'), z.literal(''), z.null()])
  .optional()
  .transform((v) => v || null);

const money = z.number('Enter an amount.').finite().min(0, 'Use zero or more.').max(100_000_000, 'That amount is too large.').transform((n) => Math.round(n * 100) / 100);
const optionalMoney = money.nullish().transform((v) => v ?? null);
const link = z
  .union([z.literal(''), z.null(), z.string().trim().max(2000).refine((s) => {
    try { return ['http:', 'https:'].includes(new URL(s).protocol); } catch { return false; }
  }, 'Start the link with http:// or https://.')])
  .optional()
  .transform((v) => v || null);
const imageRef = z.string().regex(/^[0-9a-f-]{36}$/).nullish().transform((v) => v ?? null);
const tags = z.array(text(60).min(1)).max(30).default([]);
const id = z.string().min(1).max(64);

export const registerSchema = z.object({
  name: required('Your name', 60),
  email: z.email('That email address does not look right.').max(200).transform((e) => e.toLowerCase()),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Your email is needed.').max(200),
  password: z.string().min(1, 'Your password is needed.').max(200),
});
export const passwordSchema = z.object({ current: z.string().min(1, 'Your current password is needed.'), next: z.string().min(8, 'Use at least 8 characters.').max(200) });
export const profileSchema = z.object({ name: required('Your name', 60), avatar: z.enum(USER_AVATARS) }).partial();

export const settingsSchema = z
  .object({
    currency: z.enum(CURRENCIES.map((c) => c.code) as [string, ...string[]]),
    holidayName: required('A name for the holiday', 40),
    holidayDate: day,
    budget: money.nullable(),
    shoppingDeadline: day.nullable(),
    deliveryDeadline: day.nullable(),
    categoryBudgets: z.record(z.string(), money).refine((r) => Object.keys(r).every((k) => (CATEGORIES as readonly string[]).includes(k)), 'Unknown category.'),
    theme: z.enum(['light', 'evening', 'auto']),
    useAi: z.boolean(),
  })
  .partial();

export const recipientSchema = z.object({
  name: required('A name', 80),
  avatar: z.enum(USER_AVATARS).default('puffs'),
  photo: imageRef,
  relationship: z.enum(RELATIONSHIPS, 'Choose a relationship.').default('Other'),
  birthday,
  ageGroup: z.enum(AGE_GROUPS).nullish().transform((v) => v ?? null),
  interests: tags,
  colours: tags,
  brands: tags,
  personality: tags,
  dislikes: tags,
  categories: tags,
  notes: text(4000).default(''),
  budget: optionalMoney,
});

export const memorySchema = z.object({
  recipientId: id,
  text: required('A short note', 500),
  category: optional(40),
  link,
  photo: imageRef,
  date: day,
});

export const giftSchema = z.object({
  recipientId: id.nullish().transform((v) => v ?? null),
  name: required('A name for the gift', 140),
  description: text(1000).default(''),
  reason: text(1000).default(''),
  category: z.enum(CATEGORIES).default('Other'),
  photo: imageRef,
  estimate: optionalMoney,
  actual: optionalMoney,
  link,
  store: optional(120),
  deliveryMethod: optional(60),
  trackingRef: optional(120),
  expectedDate: optionalDay,
  returnStatus: z.enum(['none', 'requested', 'sent', 'refunded']).default('none'),
  returnBy: optionalDay,
  wrapNotes: text(2000).default(''),
  cardMessage: text(4000).default(''),
  personalNotes: text(2000).default(''),
  deliveryNotes: text(2000).default(''),
});
export const giftCreateSchema = giftSchema.extend({
  status: z.enum(STATUSES).default('planned'),
  /** The memory this idea grew from, so the journal can show it has been used. */
  memoryId: id.optional(),
});
export const giftPatchSchema = giftSchema.partial();
export const stepSchema = z.object({ step: z.enum(PREP_STEPS), done: z.boolean() });
export const statusSchema = z.object({ status: z.enum(STATUSES), actual: optionalMoney.optional() });

export const eventSchema = z.object({ title: required('A title', 120), date: day, kind: required('A type', 40).default('Celebration') });

export const suggestSchema = z.object({
  recipientId: id,
  budget: optionalMoney,
  category: z.enum(CATEGORIES).nullish().transform((v) => v ?? null),
  shown: z.array(text(200)).max(200).default([]),
  source: z.enum(['library', 'claude']).default('library'),
});
export const rejectSchema = z.object({ recipientId: id, name: required('An idea', 200) });

export const santaGroupSchema = z.object({
  name: required('A group name', 80),
  exchangeDate: optionalDay,
  spendLimit: optionalMoney,
  note: text(1000).default(''),
});
export const santaCreateSchema = santaGroupSchema.extend({ includeMe: z.boolean().default(true), participants: z.array(required('A name', 60)).max(60).default([]) });
export const participantSchema = z.object({ name: required('A name', 60), wishlist: text(1000).default('') });
export const exclusionSchema = z.object({ a: id, b: id }).refine((e) => e.a !== e.b, 'Choose two different people.');
export const wishlistSchema = z.object({ wishlist: text(1000) });

export const SHAREABLE = ['interests', 'colours', 'brands', 'personality', 'dislikes', 'categories'] as const;
export const groupSchema = z.object({ name: required('A group name', 80), description: text(500).default('') });
export const sharePersonSchema = z.object({
  recipientId: id,
  fields: z.array(z.enum(SHAREABLE)).default([]),
  shareBirthday: z.boolean().default(true),
  wishlist: text(2000).default(''),
  hiddenFrom: z.array(id).max(50).default([]),
});
export const personPatchSchema = z.object({ wishlist: text(2000), hiddenFrom: z.array(id).max(50), fields: z.array(z.enum(SHAREABLE)), shareBirthday: z.boolean() }).partial();
export const itemSchema = z.object({
  personId: id,
  name: required('A name for the gift', 140),
  note: text(500).default(''),
  link,
  category: z.enum(CATEGORIES).default('Other'),
  estimate: optionalMoney,
  /** Add it even though something similar is already listed. */
  force: z.boolean().default(false),
});
export const itemPatchSchema = z.object({ name: required('A name for the gift', 140), note: text(500), link, category: z.enum(CATEGORIES), estimate: optionalMoney }).partial();
export const assignSchema = z.object({ userId: id.nullable() });
export const commentSchema = z.object({ text: required('A comment', 1000), personId: id.nullish().transform((v) => v ?? null), itemId: id.nullish().transform((v) => v ?? null) });
export const imageSchema = z.object({ data: z.string().max(4_000_000, 'That picture is too large.') });

export type RecipientInput = z.input<typeof recipientSchema>;
export type MemoryInput = z.input<typeof memorySchema>;
export type GiftInput = z.input<typeof giftCreateSchema>;
export type GiftPatch = z.input<typeof giftPatchSchema>;
export type ItemInput = z.input<typeof itemSchema>;

/** First problem per field, ready to show beside the input. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[i.path.join('.') || 'form'] ??= i.message;
  return out;
}

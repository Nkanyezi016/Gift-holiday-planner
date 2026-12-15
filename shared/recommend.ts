import { ageGroupOf, formatDay, today } from './dates.ts';
import { LIBRARY } from './library.ts';
import type { LibraryGift } from './library.ts';
import { currencyOf, formatMoney } from './money.ts';
import { AGE_GROUPS } from './options.ts';
import type { Gift, Memory, Recipient, Suggestion } from './types.ts';

/**
 * Rule-based gift matching. No model is involved: each suggestion is scored
 * against what the user has recorded, and its reason lists the facts that matched.
 */

export interface RecommendInput {
  recipient: Recipient;
  memories: Memory[];
  gifts: Gift[];
  rejected: string[];
  /** Names already shown in this session. */
  shown: string[];
  budget: number | null;
  currency: string;
  category?: string | null;
  count?: number;
  now?: string;
}

const STOP = new Set('a an and the of for to in on with her his their she he they it is was i my me new some that this one really very would like likes love loves want wants wanted wanting mentioned said get buy have has had been try trying learn learning see go going day box set kit two good day home family'.split(' '));

/** Lower-case words with simple plural and -ing endings folded, so "braais" meets "braai". */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
}
function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 6 && w.endsWith('ling')) return w.slice(0, -4);
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

const WISH = /\b(?:want(?:s|ed|ing)?|wish(?:es|ed)? for|would (?:love|like)|needs?|has been eyeing|keeps? (?:looking at|talking about)|asked for|saving (?:up )?for|looking for|could use)\s+(?:to (?:try|get|buy|have|own)\s+)?(?:(?:a|an|the|that|those|some|another|a pair of|one of those|her own|his own|their own)\s+)?(?:new\s+)?([^.,;:!?]+)/i;

/** "She mentioned wanting a Kindle." becomes "Kindle". Activities ("to learn …") are left to tag matching. */
export function wishIn(text: string): string | null {
  const m = WISH.exec(text);
  if (!m) return null;
  const phrase = m[1]!.replace(/\b(?:for|but|because|since|so that|when|from when|and (?:she|he|they)|(?:her|his|their|my|she|he|they) \w+)\b.*$/i, '').trim();
  if (!phrase || /^(?:to|that|me|us|it)\b/i.test(phrase) || phrase.split(/\s+/).length > 6) return null;
  return phrase[0]!.toUpperCase() + phrase.slice(1);
}

/** A journal note inside quotation marks: quotes within it become single, and it ends without a full stop. */
const quote = (m: Memory) => `“${m.text.trim().replace(/[“”"]([^“”"]*)[“”"]/g, '‘$1’').replace(/\.(?=’$)|[.\s]+$/, '')}”`;
/** What a note is about. "Saved a photo of a robe" is about the robe, not about photos. */
const about = (m: Memory) => words(m.text.replace(/\b(?:photo|picture|pic|screenshot|video|link)s? (?:of|to)\b/gi, ' '));

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const norm = (s: string) => s.trim().toLowerCase();

export function shopLink(name: string, currency: string): { link: string; linkLabel: string } {
  const q = encodeURIComponent(name.replace(/[’']/g, ''));
  return currency === 'ZAR'
    ? { link: `https://www.takealot.com/all?qsearch=${q}`, linkLabel: 'Search Takealot' }
    : { link: `https://www.google.com/search?tbm=shop&q=${q}`, linkLabel: 'Search Google Shopping' };
}

/** Round to a believable price for the currency's scale. */
function nice(n: number): number {
  const step = n >= 1000 ? 50 : n >= 200 ? 10 : n >= 20 ? 5 : 1;
  return Math.max(1, Math.round(n / step) * step);
}

interface Scored {
  gift: LibraryGift;
  score: number;
  estimate: number;
  reason: string;
}

function scoreGift(gift: LibraryGift, input: RecommendInput, ageIndex: number): Scored | null {
  const { recipient: r, memories, budget, currency } = input;
  if (gift.only && !gift.only.includes(r.relationship)) return null;
  if (r.relationship === 'Pet' && !gift.only?.includes('Pet')) return null;
  if (ageIndex >= 0 && !gift.ages.includes(ageIndex)) return null;
  // Without an age, do not guess that someone is a small child.
  if (ageIndex < 0 && gift.ages.every((a) => a <= 1)) return null;
  if (input.category && gift.category !== input.category) return null;

  const rate = currencyOf(currency).perRand;
  const lo = gift.price[0] * rate;
  const hi = gift.price[1] * rate;
  if (budget !== null && lo > budget) return null;

  const tags = new Set(gift.tags.map(stem));
  const content = new Set([...tags, ...words(gift.name), ...words(gift.description)]);
  if (r.dislikes.flatMap(words).some((d) => content.has(d))) return null;

  let score = 0;
  const parts: string[] = [];

  const interests = r.interests.filter((i) => words(i).some((w) => tags.has(w)));
  score += Math.min(interests.length, 3) * 4;

  const hits = memories
    .map((m) => ({ m, n: about(m).filter((w) => tags.has(w)).length }))
    .filter((h) => h.n > 0)
    .sort((a, b) => b.n - a.n || b.m.date.localeCompare(a.m.date));
  if (hits[0]) {
    score += 6 + Math.min(hits[0].n, 3);
    parts.push(`On ${formatDay(hits[0].m.date)} you noted: ${quote(hits[0].m)}.`);
  }
  if (interests.length) parts.push(`${hits.length ? 'It also fits' : 'Fits'} their love of ${list(interests.slice(0, 2).map(norm))}.`);

  const traits = r.personality.filter((p) => gift.traits.includes(p));
  score += Math.min(traits.length, 2) * 1.5;
  if (traits.length && parts.length < 3) parts.push(`A good match for someone ${list(traits.slice(0, 2).map((t) => (t === 'Homebody' ? 'who loves being home' : norm(t))))}.`);

  if (r.categories.includes(gift.category)) {
    score += 2.5;
    if (!parts.length) parts.push(`You marked ${norm(gift.category)} as something they enjoy.`);
  }
  if (gift.only) score += 1;

  if (gift.colour && r.colours.length) {
    score += 0.5;
    if (score > 2 && parts.length < 3) parts.push(`Look for it in ${norm(r.colours[0]!)}.`);
  }
  if (gift.name.startsWith('Voucher for') && r.brands.length) {
    score += 3;
    parts.unshift(`They already love ${list(r.brands.slice(0, 2))}.`);
  }

  const fits = budget !== null ? Math.min(hi, budget) : hi;
  const estimate = nice(budget !== null && hi > budget ? Math.min(budget, (lo + fits) / 2) : (lo + hi) / 2);
  if (budget !== null) {
    if (hi <= budget) score += 1;
    if (hi < budget * 0.4) score -= 1; // A token gift when there is room for something better.
    if (parts.length < 3) parts.push(`Within the ${formatMoney(budget, currency)} budget.`);
  }
  return { gift, score, estimate, reason: parts.join(' ') };
}

export interface RecommendOutput {
  suggestions: Suggestion[];
  exhausted: boolean;
  /** True when the profile gave the engine nothing to work with. */
  thin: boolean;
}

export function recommend(input: RecommendInput): RecommendOutput {
  const { recipient: r, memories, currency } = input;
  const count = input.count ?? 4;
  const taken = new Set([...input.rejected, ...input.shown, ...input.gifts.filter((g) => g.recipientId === r.id).map((g) => g.name)].map(norm));
  const group = ageGroupOf(r, input.now ?? today());
  const ageIndex = group ? AGE_GROUPS.indexOf(group) : -1;

  const scored = LIBRARY.filter((g) => !taken.has(norm(g.name)))
    .map((g) => scoreGift(g, input, ageIndex))
    .filter((s): s is Scored => s !== null);
  const relevant = scored.filter((s) => s.score >= 3).sort((a, b) => b.score - a.score || a.gift.name.localeCompare(b.gift.name));

  const out: Suggestion[] = [];
  let picked = 0;

  // Things they asked for outright come first, unless the library already has them.
  if (!input.category) {
    for (const m of [...memories].filter((x) => !x.giftId).sort((a, b) => b.date.localeCompare(a.date))) {
      const wish = wishIn(m.text);
      if (!wish || taken.has(norm(wish)) || out.length >= 2) continue;
      // The last word names the thing itself: "linen robe" is a robe, not anything linen.
      const thing = words(wish).at(-1);
      if (scored.some((s) => thing && words(s.gift.name).includes(thing))) continue;
      out.push({
        name: wish,
        description: 'Straight from your journal. Check the size, shade or model before you buy.',
        estimate: null,
        reason: `On ${formatDay(m.date)} you noted: ${quote(m)}. It is hard to beat something they asked for.`,
        category: m.category === 'Size or fit' ? 'Fashion & accessories' : 'Other',
        ...shopLink(wish, currency),
      });
      taken.add(norm(wish));
    }
  }

  // Keep a batch varied: at most two from one category unless the user asked for one.
  const perCategory = new Map<string, number>();
  const later: Scored[] = [];
  const take = (s: Scored) => {
    picked++;
    out.push({ name: s.gift.name, description: s.gift.description, estimate: s.estimate, reason: s.reason, category: s.gift.category, ...shopLink(s.gift.name, currency) });
  };
  for (const s of relevant) {
    if (out.length >= count) break;
    const n = perCategory.get(s.gift.category) ?? 0;
    if (n >= 2 && !input.category) { later.push(s); continue; }
    perCategory.set(s.gift.category, n + 1);
    take(s);
  }
  for (const s of later) if (out.length < count) take(s);

  return {
    suggestions: out,
    exhausted: relevant.length <= picked,
    thin: !r.interests.length && !r.personality.length && !r.categories.length && !memories.length,
  };
}

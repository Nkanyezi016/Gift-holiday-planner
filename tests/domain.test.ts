import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summariseBudget } from '../shared/budget.ts';
import { ageGroupOf, daysBetween, nextBirthday, nextChristmas } from '../shared/dates.ts';
import { formatMoney, sumMoney } from '../shared/money.ts';
import { recommend, wishIn } from '../shared/recommend.ts';
import { DrawError, drawNames, isValidDraw } from '../shared/santa.ts';
import { emptyPrep, isReady, setStatus, setStep, statusOf } from '../shared/status.ts';
import type { Gift, GiftStatus, Memory, Recipient } from '../shared/types.ts';

const gift = (g: Partial<Gift>, status: GiftStatus = 'planned'): Gift => {
  const p = setStatus({ planned: false, prep: emptyPrep() }, status);
  return {
    id: Math.random().toString(36), recipientId: null, sharedItemId: null, forLabel: null, name: 'Gift', description: '', reason: '', category: 'Other', photo: null,
    estimate: null, actual: null, link: null, store: null, purchasedAt: null, deliveryMethod: null, trackingRef: null, expectedDate: null, returnStatus: 'none', returnBy: null,
    wrapNotes: '', cardMessage: '', personalNotes: '', deliveryNotes: '', createdAt: '', ...p, status: statusOf(p), ...g,
  };
};
const person = (p: Partial<Recipient> = {}): Recipient => ({
  id: 'r', name: 'Sis', avatar: 'puffs', photo: null, relationship: 'Sister', birthday: null, ageGroup: 'Young adult (20–35)', interests: [], colours: [], brands: [],
  personality: [], dislikes: [], categories: [], notes: '', budget: null, createdAt: '', ...p,
});
const memory = (text: string, m: Partial<Memory> = {}): Memory => ({ id: text, recipientId: 'r', text, category: null, link: null, photo: null, date: '2026-03-04', giftId: null, createdAt: '', ...m });
const rand = (n: number) => formatMoney(n, 'ZAR');

test('money: adds in cents and formats rand', () => {
  assert.equal(sumMoney([0.1, 0.2, null]), 0.3);
  assert.equal(formatMoney(12500, 'ZAR'), 'R12 500');
  assert.equal(formatMoney(1249.5, 'ZAR'), 'R1 249.50');
  assert.equal(formatMoney(-40, 'USD'), '−$40');
});

test('budget: totals, remaining, variance and refunds', () => {
  const b = summariseBudget([
    gift({ recipientId: 'r', estimate: 400, actual: 450, category: 'Travel' }, 'purchased'),
    gift({ recipientId: 'r', estimate: 300 }, 'planned'),
    gift({ estimate: 999 }, 'idea'),
    gift({ estimate: 200, actual: 180, returnStatus: 'refunded' }, 'purchased'),
    gift({ estimate: 100 }, 'purchased'),
  ], [person({ budget: 700 })], { budget: 1000, categoryBudgets: { Travel: 400 } }, rand);
  assert.equal(b.spent, 550);
  assert.equal(b.remaining, 450);
  assert.equal(b.estimated, 800);
  assert.equal(b.projected, 850);
  assert.equal(b.difference, 50);
  assert.equal(b.level, 'near');
  const r = b.byRecipient.find((l) => l.key === 'r')!;
  assert.deepEqual([r.spent, r.projected, r.level], [450, 750, 'over']);
  assert.ok(b.warnings.some((w) => w.key === 'Travel' && w.level === 'over' && w.text.includes('R50')));
});

test('budget: no budget means no warnings and no remaining figure', () => {
  const b = summariseBudget([gift({ estimate: 5000 })], [], { budget: null, categoryBudgets: {} }, rand);
  assert.equal(b.remaining, null);
  assert.deepEqual(b.warnings, []);
});

test('status: the checklist and the status cannot disagree', () => {
  let p = { planned: false, prep: emptyPrep() };
  p = setStep(p, 'wrapped', true);
  assert.equal(statusOf(p), 'wrapped');
  assert.ok(p.prep.purchased && p.prep.paper && p.planned);
  p = setStep(setStep(p, 'tag', true), 'card', true);
  assert.ok(isReady(p.prep));
  p = setStep(p, 'purchased', false);
  assert.equal(statusOf(p), 'planned');
  assert.ok(!p.prep.wrapped && p.prep.card);
  for (const s of ['idea', 'planned', 'purchased', 'wrapped', 'delivered'] as const) assert.equal(statusOf(setStatus(p, s)), s);
});

test('dates: birthdays, leap days and Christmas', () => {
  assert.equal(nextBirthday('--02-29', '2027-01-10'), '2027-02-28');
  assert.equal(nextBirthday('1990-02-29', '2028-01-10'), '2028-02-29');
  assert.equal(nextBirthday('--01-03', '2026-12-15'), '2027-01-03');
  assert.equal(nextChristmas('2026-12-25'), '2026-12-25');
  assert.equal(nextChristmas('2026-12-26'), '2027-12-25');
  assert.equal(daysBetween('2026-12-15', '2026-12-25'), 10);
  assert.equal(ageGroupOf({ birthday: '2006-12-16', ageGroup: null }, '2026-12-15'), 'Teen (13–19)');
  assert.equal(ageGroupOf({ birthday: '2006-12-15', ageGroup: null }, '2026-12-15'), 'Young adult (20–35)');
});

test('santa: thousands of draws obey every rule', () => {
  for (let n = 3; n <= 12; n++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    const exclusions: [string, string][] = n >= 6 ? [['p0', 'p1'], ['p2', 'p3'], ['p0', 'p4']] : [];
    for (let i = 0; i < 400; i++) {
      const draw = drawNames({ ids, exclusions }, Math.random);
      assert.ok(isValidDraw({ ids, exclusions }, draw));
    }
  }
});

test('santa: finds the only possible draw, and refuses impossible ones', () => {
  // p0 may only give to p1, and so on round the circle, once both directions of every other pair are blocked.
  const ids = Array.from({ length: 40 }, (_, i) => `p${i}`);
  const exclusions = ids.flatMap((a, i) => ids.slice(i + 1).filter((_, k) => k !== 0 && !(i === 0 && k === ids.length - 2)).map((b): [string, string] => [a, b]));
  const draw = drawNames({ ids, exclusions }, Math.random);
  assert.ok(isValidDraw({ ids, exclusions }, draw));
  assert.throws(() => drawNames({ ids: ['a', 'b', 'c'], exclusions: [['a', 'b'], ['a', 'c']] }, Math.random), DrawError);
  assert.throws(() => drawNames({ ids: ['a', 'b'], exclusions: [] }, Math.random), DrawError);
});

test('santa: every valid draw for four people is about equally likely', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const seen = new Map<string, number>();
  for (let i = 0; i < 9000; i++) {
    const k = [...drawNames({ ids, exclusions: [] }, Math.random)].join();
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  assert.equal(seen.size, 9);
  for (const n of seen.values()) assert.ok(n > 800 && n < 1200, `count ${n}`);
});

test('ideas: use the profile, the journal, the budget and the dislikes', () => {
  const sister = person({ interests: ['Reading', 'Skincare', 'Travelling'], colours: ['Sage green'] });
  const base = { recipient: sister, memories: [], gifts: [], rejected: [], shown: [], budget: 500, currency: 'ZAR', now: '2026-12-15' };
  const a = recommend(base);
  assert.equal(a.suggestions.length, 4);
  for (const s of a.suggestions) {
    assert.ok((s.estimate ?? 0) <= 500, `${s.name} ${s.estimate}`);
    assert.match(s.reason, /reading|skincare|travelling/i);
  }
  const b = recommend({ ...base, shown: a.suggestions.map((s) => s.name) });
  assert.equal(b.suggestions.filter((s) => a.suggestions.some((x) => x.name === s.name)).length, 0);
  const c = recommend({ ...base, recipient: person({ interests: ['Coffee', 'Tea'], dislikes: ['coffee'] }), budget: null });
  assert.ok(c.suggestions.length > 0 && c.suggestions.every((s) => !/coffee/i.test(s.name)));
});

test('ideas: journal notes lead, and are quoted', () => {
  const out = recommend({ recipient: person({ relationship: 'Brother' }), memories: [memory('He has been wanting to learn photography.')], gifts: [], rejected: [], shown: [], budget: 2000, currency: 'ZAR' });
  assert.match(out.suggestions[0]!.name, /photograph|camera/i);
  assert.match(out.suggestions[0]!.reason, /4 March you noted: “He has been wanting to learn photography”/);
  const wish = recommend({ recipient: person(), memories: [memory('Wants a linen robe for summer.')], gifts: [], rejected: [], shown: [], budget: null, currency: 'ZAR' });
  assert.equal(wish.suggestions[0]!.name, 'Linen robe');
  assert.equal(wish.suggestions[0]!.estimate, null);
});

test('ideas: children and thin profiles are handled with care', () => {
  const kid = recommend({ recipient: person({ relationship: 'Niece', ageGroup: 'Child (4–12)', interests: ['Art', 'Food', 'Reading'] }), memories: [], gifts: [], rejected: [], shown: [], budget: null, currency: 'ZAR', count: 30 });
  assert.ok(kid.suggestions.length > 3 && kid.suggestions.every((s) => !/wine|grooming|perfume/i.test(s.name)));
  const thin = recommend({ recipient: person(), memories: [], gifts: [], rejected: [], shown: [], budget: 500, currency: 'ZAR' });
  assert.ok(thin.thin);
});

test('ideas: wishes are read out of plain notes', () => {
  assert.equal(wishIn('She mentioned wanting a Kindle.'), 'Kindle');
  assert.equal(wishIn('Wants to try that rose face oil her friend uses.'), 'Rose face oil');
  assert.equal(wishIn('He needs new running shoes because his are worn'), 'Running shoes');
  assert.equal(wishIn('He loves Arsenal.'), null);
});

test('a note about a photo of something is not read as a wish for photos', () => {
  const r = recommend({ recipient: person({ interests: ['Reading'] }), memories: [memory('Saved a photo of a linen robe. “One day.”')], gifts: [], rejected: [], shown: [], budget: null, currency: 'ZAR', count: 12 });
  assert.ok(!r.suggestions.some((s) => /photo book/i.test(s.name) && s.reason.includes('linen robe')));
});

import { addDays, daysBetween, nextBirthday } from './dates.ts';
import { isOnList, isReady, isRefunded } from './status.ts';
import type { Planner, Settings } from './types.ts';

export interface Reminder {
  id: string;
  kind: 'birthday' | 'celebration' | 'shopping' | 'delivery' | 'santa' | 'return' | 'holiday';
  title: string;
  detail: string;
  date: string;
  days: number;
  href: string;
  /** Own events can be edited; the rest follow from other data. */
  eventId?: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Everything with a date attached, soonest first. Overdue deadlines stay while there is still work to do. */
export function buildReminders(p: Planner, s: Settings, now: string, horizon = 60): Reminder[] {
  const out: Reminder[] = [];
  const add = (r: Omit<Reminder, 'days'>) => out.push({ ...r, days: daysBetween(now, r.date) });
  const live = p.gifts.filter((g) => isOnList(g) && !isRefunded(g));
  const toBuy = live.filter((g) => !g.prep.purchased);
  const toGive = live.filter((g) => !g.prep.delivered);
  const name = new Map(p.recipients.map((r) => [r.id, r.name]));

  for (const r of p.recipients) {
    if (r.birthday) add({ id: `b-${r.id}`, kind: 'birthday', title: `${r.name}’s birthday`, detail: 'Anything in their journal?', date: nextBirthday(r.birthday, now), href: `/recipients/${r.id}` });
  }
  if (s.holidayDate >= now) add({ id: 'holiday', kind: 'holiday', title: s.holidayName, detail: 'The day itself', date: s.holidayDate, href: '/' });
  if (s.shoppingDeadline && (s.shoppingDeadline >= now || toBuy.length)) {
    add({ id: 'shop', kind: 'shopping', title: 'Finish shopping', detail: toBuy.length ? `${plural(toBuy.length, 'gift')} still to buy` : 'Everything is bought', date: s.shoppingDeadline, href: '/shopping' });
  }
  if (s.deliveryDeadline && (s.deliveryDeadline >= now || toGive.length)) {
    const notReady = toGive.filter((g) => !isReady(g.prep)).length;
    add({ id: 'deliver', kind: 'delivery', title: 'Have gifts ready to give', detail: notReady ? `${plural(notReady, 'gift')} not ready yet` : 'All ready', date: s.deliveryDeadline, href: '/preparation' });
  }
  for (const g of live) {
    const who = (g.recipientId && name.get(g.recipientId)) || g.forLabel;
    if (g.prep.purchased && !g.prep.delivered && g.expectedDate) add({ id: `d-${g.id}`, kind: 'delivery', title: `${g.name} arrives`, detail: who ? `For ${who}` : 'Delivery', date: g.expectedDate, href: `/shopping?gift=${g.id}` });
    if (g.prep.purchased && g.returnBy && (g.returnStatus === 'none' || g.returnStatus === 'requested') && g.returnBy >= now) add({ id: `r-${g.id}`, kind: 'return', title: `Last day to return ${g.name}`, detail: g.store ?? (who ? `For ${who}` : ''), date: g.returnBy, href: `/shopping?gift=${g.id}` });
  }
  for (const d of p.santaDates) if (d.date >= now) add({ id: `s-${d.id}`, kind: 'santa', title: d.title, detail: 'Secret Santa exchange', date: d.date, href: `/secret-santa/${d.id}` });
  for (const e of p.events) if (e.date >= now) add({ id: `e-${e.id}`, kind: 'celebration', title: e.title, detail: e.kind, date: e.date, href: '/', eventId: e.id });

  const limit = addDays(now, horizon);
  return out.filter((r) => r.date <= limit).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

import { AGE_GROUPS } from './options.ts';
import type { AgeGroup } from './options.ts';

/** All planner dates are calendar days (`YYYY-MM-DD`), never instants, so time zones cannot shift them. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = () => toDay(new Date());

const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86_400_000);
export function addDays(day: string, n: number): string {
  return new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10);
}

export function nextChristmas(from = today()): string {
  const year = Number(from.slice(0, 4));
  return from <= `${year}-12-25` ? `${year}-12-25` : `${year + 1}-12-25`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export { MONTHS };

export function formatDay(day: string | null, opts: { year?: boolean; short?: boolean } = {}): string {
  if (!day) return '';
  const m = day.startsWith('--') ? Number(day.slice(2, 4)) : Number(day.slice(5, 7));
  const d = Number(day.slice(-2));
  const month = opts.short ? MONTHS[m - 1]!.slice(0, 3) : MONTHS[m - 1]!;
  return `${d} ${month}${opts.year && !day.startsWith('--') ? ` ${day.slice(0, 4)}` : ''}`;
}

export function relativeDays(n: number): string {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : formatDay(iso.slice(0, 10), { year: true, short: true });
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The next time a birthday falls, on or after `from`. 29 February is celebrated on the 28th in other years. */
export function nextBirthday(birthday: string, from = today()): string {
  const md = birthday.slice(-5);
  const at = (y: number) => `${y}-${md === '02-29' && !isLeap(y) ? '02-28' : md}`;
  const year = Number(from.slice(0, 4));
  return at(year) >= from ? at(year) : at(year + 1);
}

export function ageOn(birthday: string | null, on = today()): number | null {
  if (!birthday || birthday.startsWith('--')) return null;
  const years = Number(on.slice(0, 4)) - Number(birthday.slice(0, 4));
  return on.slice(5) >= birthday.slice(5) ? years : years - 1;
}

export function ageGroupOf(r: { birthday: string | null; ageGroup: string | null }, on = today()): AgeGroup | null {
  const age = ageOn(r.birthday, on);
  if (age === null || age < 0) return (AGE_GROUPS as readonly string[]).includes(r.ageGroup ?? '') ? (r.ageGroup as AgeGroup) : null;
  const i = age <= 3 ? 0 : age <= 12 ? 1 : age <= 19 ? 2 : age <= 35 ? 3 : age <= 59 ? 4 : 5;
  return AGE_GROUPS[i]!;
}

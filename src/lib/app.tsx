import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { summariseBudget } from '../../shared/budget.ts';
import type { BudgetSummary } from '../../shared/budget.ts';
import { today } from '../../shared/dates.ts';
import { formatMoney } from '../../shared/money.ts';
import { buildReminders } from '../../shared/reminders.ts';
import type { Reminder } from '../../shared/reminders.ts';
import { setStep, statusOf } from '../../shared/status.ts';
import type { Gift, Planner, PrepStep, Recipient, Settings, User } from '../../shared/types.ts';
import { useToast } from '../ui/feedback.tsx';
import { ApiError, api } from './api.ts';

export interface Me { user: User | null; signIn: boolean }
const meQuery = { queryKey: ['me'], queryFn: () => api.get<Me>('/me') };
export const useMe = () => useQuery({ ...meQuery, select: (r: Me) => r.user });
/** Whether this server asks people to sign in. Undefined until known. */
export const useSignIn = () => useQuery({ ...meQuery, select: (r: Me) => r.signIn }).data;

/** The current day, kept right when the app stays open past midnight. */
export function useToday(): string {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const t = setInterval(() => setDay(today()), 60_000);
    return () => clearInterval(t);
  }, []);
  return day;
}

export interface App {
  user: User;
  settings: Settings;
  planner: Planner;
  today: string;
  money: (n: number | null | undefined) => string;
  budget: BudgetSummary;
  reminders: Reminder[];
  person: (id: string | null) => Recipient | undefined;
  /** Who a gift is for, including gifts that came from a shared group. */
  nameFor: (g: Pick<Gift, 'recipientId' | 'forLabel'>) => string | null;
}

const AppContext = createContext<App | null>(null);
export function useApp(): App {
  const a = useContext(AppContext);
  if (!a) throw new Error('useApp needs AppProvider');
  return a;
}

export function AppProvider({ user, fallback, failed, children }: { user: User; fallback: ReactNode; failed: (retry: () => void) => ReactNode; children: ReactNode }) {
  const q = useQuery({ queryKey: ['planner'], queryFn: () => api.get<Planner>('/planner') });
  const day = useToday();
  const value = useMemo((): App | null => {
    if (!q.data) return null;
    const people = new Map(q.data.recipients.map((r) => [r.id, r]));
    const money = (n: number | null | undefined) => formatMoney(n, user.settings.currency);
    const person = (id: string | null) => (id ? people.get(id) : undefined);
    return {
      user, settings: user.settings, planner: q.data, today: day, money, person,
      budget: summariseBudget(q.data.gifts, q.data.recipients, user.settings, money),
      reminders: buildReminders(q.data, user.settings, day),
      nameFor: (g) => person(g.recipientId)?.name ?? g.forLabel,
    };
  }, [q.data, user, day]);
  if (!value) return q.isError ? failed(() => void q.refetch()) : fallback;
  return <AppContext value={value}>{children}</AppContext>;
}

/** Run a change, refresh everything that may depend on it, and tell the user how it went. Resolves to undefined on failure. */
export function useAct() {
  const qc = useQueryClient();
  const toast = useToast();
  return useCallback(
    async <T,>(work: () => Promise<T>, done?: string | ((r: T) => string)): Promise<T | undefined> => {
      try {
        const r = await work();
        await qc.invalidateQueries();
        if (done) toast(typeof done === 'function' ? done(r) : done);
        return r;
      } catch (e) {
        toast(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.', 'bad');
        if (e instanceof ApiError && [401, 404, 409].includes(e.status)) void qc.invalidateQueries();
        return undefined;
      }
    },
    [qc, toast],
  );
}

/** Ticking a checklist step shows at once; the server applies the same rule and has the last word. */
export function useStep() {
  const qc = useQueryClient();
  const act = useAct();
  return (gift: Gift, step: PrepStep, done: boolean) => {
    qc.setQueryData<Planner>(['planner'], (p) => p && { ...p, gifts: p.gifts.map((g) => (g.id === gift.id ? ((n) => ({ ...g, ...n, status: statusOf(n) }))(setStep(g, step, done)) : g)) });
    return act(() => api.post<Gift>(`/gifts/${gift.id}/step`, { step, done }));
  };
}

/** Form state with per-field messages from the server. */
export function useForm<T extends object>(initial: T) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (key in e || e.form ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== key && k !== 'form')) : e));
  };
  const submit = async (work: (v: T) => Promise<void>) => {
    setBusy(true);
    setErrors({});
    try {
      await work(values);
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      const a = e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Please try again.');
      setErrors(Object.keys(a.fields).length ? { ...a.fields, form: Object.keys(a.fields).some((k) => k in values) ? '' : a.message } : { form: a.message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { values, set, setValues, errors, setErrors, busy, submit };
}

const LOOK = 'mpho-look';
/** The look used last on this device, so the page opens in it before the account has loaded. */
function lastLook(): string | null {
  try { return localStorage.getItem(LOOK); } catch { return null; }
}
function paint(theme: string | null | undefined) {
  const evening = theme === 'evening' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = evening ? 'evening' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', evening ? '#221a38' : '#c6b8f2');
}
export const paintLastLook = () => paint(lastLook());

export function useTheme(theme: Settings['theme'] | undefined) {
  useEffect(() => {
    if (theme) try { localStorage.setItem(LOOK, theme); } catch { /* Private browsing: it is only a head start. */ }
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => paint(theme ?? lastLook());
    apply();
    dark.addEventListener('change', apply);
    return () => dark.removeEventListener('change', apply);
  }, [theme]);
}

export const usePageTitle = (title: string) => useEffect(() => { document.title = `${title} · MPHO`; }, [title]);

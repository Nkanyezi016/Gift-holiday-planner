import { sumMoney } from './money.ts';
import { isOnList, isRefunded } from './status.ts';
import type { Gift, Recipient, Settings } from './types.ts';

export type BudgetLevel = 'none' | 'ok' | 'near' | 'over';

export interface BudgetLine {
  key: string;
  label: string;
  budget: number | null;
  /** Estimates for everything on the list, bought or not. */
  estimated: number;
  spent: number;
  /** Spent so far, plus estimates for what is still to buy. */
  projected: number;
  level: BudgetLevel;
}

export interface BudgetSummary extends BudgetLine {
  remaining: number | null;
  /** Percentage of the budget already spent; can exceed 100. */
  used: number;
  /** Actual minus estimate, over bought gifts that have both figures. Positive means it cost more. */
  difference: number;
  compared: number;
  unpriced: number;
  byRecipient: BudgetLine[];
  byCategory: BudgetLine[];
  warnings: { level: 'near' | 'over'; text: string; key: string }[];
}

export const NEAR = 0.85;

export function spentOn(g: Gift): number {
  if (!g.prep.purchased || isRefunded(g)) return 0;
  return g.actual ?? g.estimate ?? 0;
}

export function levelOf(budget: number | null, spent: number, projected: number): BudgetLevel {
  if (budget === null) return 'none';
  if (spent > budget || projected > budget) return 'over';
  if (projected > 0 && projected >= budget * NEAR) return 'near';
  return 'ok';
}

function line(key: string, label: string, budget: number | null, gifts: Gift[]): BudgetLine {
  const live = gifts.filter((g) => isOnList(g) && !isRefunded(g));
  const spent = sumMoney(live.map(spentOn));
  const projected = sumMoney([spent, ...live.filter((g) => !g.prep.purchased).map((g) => g.estimate)]);
  return { key, label, budget, estimated: sumMoney(live.map((g) => g.estimate ?? g.actual)), spent, projected, level: levelOf(budget, spent, projected) };
}

export function summariseBudget(
  gifts: Gift[],
  recipients: Pick<Recipient, 'id' | 'name' | 'budget'>[],
  settings: Pick<Settings, 'budget' | 'categoryBudgets'>,
  money: (n: number) => string,
): BudgetSummary {
  const total = line('total', 'Holiday budget', settings.budget, gifts);
  const compared = gifts.filter((g) => g.prep.purchased && !isRefunded(g) && g.actual !== null && g.estimate !== null);

  const byRecipient = recipients
    .map((r) => line(r.id, r.name, r.budget, gifts.filter((g) => g.recipientId === r.id)))
    .filter((l) => l.budget !== null || l.estimated > 0 || l.spent > 0);
  const known = new Set(recipients.map((r) => r.id));
  const loose = line('none', 'No recipient yet', null, gifts.filter((g) => !g.recipientId || !known.has(g.recipientId)));
  if (loose.estimated > 0 || loose.spent > 0) byRecipient.push(loose);

  const categories = new Set([...Object.keys(settings.categoryBudgets), ...gifts.filter(isOnList).map((g) => g.category)]);
  const byCategory = [...categories]
    .map((c) => line(c, c, settings.categoryBudgets[c] ?? null, gifts.filter((g) => g.category === c)))
    .filter((l) => l.budget !== null || l.estimated > 0 || l.spent > 0)
    .sort((a, b) => b.projected - a.projected);

  const warnings: BudgetSummary['warnings'] = [];
  const warn = (l: BudgetLine, whose: string) => {
    if (l.budget === null || l.level === 'ok' || l.level === 'none') return;
    const b = l.budget;
    const text =
      l.spent > b ? `${whose} is over by ${money(l.spent - b)}.`
      : l.projected > b ? `${whose} will be over by ${money(l.projected - b)} once everything on the list is bought.`
      : `${whose} has ${money(b - l.projected)} left after everything on the list.`;
    warnings.push({ level: l.level, text, key: l.key });
  };
  warn(total, 'Your holiday budget');
  byRecipient.forEach((l) => warn(l, `${l.label}’s budget`));
  byCategory.forEach((l) => warn(l, `The ${l.label} budget`));

  return {
    ...total,
    remaining: settings.budget === null ? null : sumMoney([settings.budget, -total.spent]),
    used: settings.budget ? Math.round((total.spent / settings.budget) * 100) : 0,
    difference: sumMoney(compared.flatMap((g) => [g.actual, -(g.estimate ?? 0)])),
    compared: compared.length,
    unpriced: gifts.filter((g) => isOnList(g) && !isRefunded(g) && g.estimate === null && g.actual === null).length,
    byRecipient,
    byCategory,
    warnings,
  };
}

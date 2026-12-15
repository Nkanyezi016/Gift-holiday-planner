import type { Gift, GiftStatus, Prep, PrepStep } from './types.ts';

export const STATUSES: GiftStatus[] = ['idea', 'planned', 'purchased', 'wrapped', 'delivered'];
export const STATUS_LABEL: Record<GiftStatus, string> = {
  idea: 'Idea', planned: 'Planned', purchased: 'Purchased', wrapped: 'Wrapped', delivered: 'Delivered',
};

export const PREP_STEPS: PrepStep[] = ['purchased', 'paper', 'wrapped', 'tag', 'card', 'delivered'];
export const PREP_LABEL: Record<PrepStep, string> = {
  purchased: 'Gift purchased', paper: 'Wrapping paper chosen', wrapped: 'Gift wrapped',
  tag: 'Gift tag prepared', card: 'Card written', delivered: 'Handed over or delivered',
};

/** Everything needed before the gift can be handed over. */
export const READY_STEPS: PrepStep[] = ['purchased', 'paper', 'wrapped', 'tag', 'card'];

export const emptyPrep = (): Prep => ({ purchased: false, paper: false, wrapped: false, tag: false, card: false, delivered: false });

export interface Progress {
  planned: boolean;
  prep: Prep;
}

/**
 * The checklist is the single source of truth and the status is read from it,
 * so a gift can never say "wrapped" on one page and "planned" on another.
 */
export function statusOf({ planned, prep }: Progress): GiftStatus {
  if (prep.delivered) return 'delivered';
  if (prep.wrapped) return 'wrapped';
  if (prep.purchased) return 'purchased';
  return planned ? 'planned' : 'idea';
}

/** Tick or untick one step and keep the others consistent with it. */
export function setStep({ planned, prep }: Progress, step: PrepStep, done: boolean): Progress {
  const next = { ...prep, [step]: done };
  if (done && (step === 'wrapped' || step === 'delivered')) next.purchased = true;
  if (done && step === 'wrapped') next.paper = true;
  if (!done && step === 'purchased') next.wrapped = next.delivered = false;
  if (!done && step === 'paper') next.wrapped = false;
  return { planned: planned || Object.values(next).some(Boolean), prep: next };
}

/** Move straight to a status, clearing whatever comes after it. */
export function setStatus({ prep }: Progress, status: GiftStatus): Progress {
  const at = STATUSES.indexOf(status);
  const next: Prep = {
    ...prep,
    purchased: at >= 2,
    wrapped: at === 3 || (at === 4 && prep.wrapped),
    delivered: at === 4,
  };
  if (next.wrapped) next.paper = true;
  return { planned: at >= 1, prep: next };
}

export const prepDone = (prep: Prep) => PREP_STEPS.filter((s) => prep[s]).length;
export const prepPercent = (prep: Prep) => Math.round((prepDone(prep) / PREP_STEPS.length) * 100);
export const isReady = (prep: Prep) => READY_STEPS.every((s) => prep[s]);

/** Sent back for a refund: no longer a gift to prepare, and no longer money spent. */
export const isRefunded = (g: Pick<Gift, 'returnStatus'>) => g.returnStatus === 'refunded';
/** Gifts on the shopping list are the ones the user has committed to. */
export const isOnList = (g: Gift) => g.status !== 'idea';
export const needsPreparing = (g: Gift) => isOnList(g) && !isRefunded(g) && !g.prep.delivered && !isReady(g.prep);

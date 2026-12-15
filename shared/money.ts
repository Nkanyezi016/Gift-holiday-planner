export interface Currency {
  code: string;
  label: string;
  locale: string;
  /** Rough units of this currency per rand. Only used to scale the built-in idea library's price guide. */
  perRand: number;
}

export const CURRENCIES: Currency[] = [
  { code: 'ZAR', label: 'South African rand (R)', locale: 'en-ZA', perRand: 1 },
  { code: 'BWP', label: 'Botswana pula (P)', locale: 'en-BW', perRand: 0.75 },
  { code: 'LSL', label: 'Lesotho loti (L)', locale: 'en-LS', perRand: 1 },
  { code: 'NAD', label: 'Namibian dollar (N$)', locale: 'en-NA', perRand: 1 },
  { code: 'SZL', label: 'Eswatini lilangeni (E)', locale: 'en-SZ', perRand: 1 },
  { code: 'KES', label: 'Kenyan shilling (KSh)', locale: 'en-KE', perRand: 7 },
  { code: 'NGN', label: 'Nigerian naira (₦)', locale: 'en-NG', perRand: 85 },
  { code: 'USD', label: 'US dollar ($)', locale: 'en-US', perRand: 0.056 },
  { code: 'EUR', label: 'Euro (€)', locale: 'en-IE', perRand: 0.049 },
  { code: 'GBP', label: 'British pound (£)', locale: 'en-GB', perRand: 0.043 },
  { code: 'AUD', label: 'Australian dollar (A$)', locale: 'en-AU', perRand: 0.085 },
];

const SYMBOL: Record<string, string> = {
  ZAR: 'R', BWP: 'P', LSL: 'L', NAD: 'N$', SZL: 'E', KES: 'KSh ', NGN: '₦', USD: '$', EUR: '€', GBP: '£', AUD: 'A$',
};

export function currencyOf(code: string): Currency {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]!;
}

export const symbolOf = (code: string) => SYMBOL[currencyOf(code).code]!.trim();

/** `R1 250` or `R1 249.50`: cents only appear when there are some. */
export function formatMoney(amount: number | null | undefined, code: string): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '–';
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(cents / 100).toString();
  const group = currencyOf(code).code === 'ZAR' ? ' ' : ',';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const rest = cents % 100 ? `.${String(cents % 100).padStart(2, '0')}` : '';
  return `${amount < 0 && cents ? '−' : ''}${SYMBOL[currencyOf(code).code]}${grouped}${rest}`;
}

/** Sum in cents so R0.10 + R0.20 stays R0.30. */
export function sumMoney(values: (number | null | undefined)[]): number {
  return values.reduce<number>((t, v) => t + Math.round((v ?? 0) * 100), 0) / 100;
}

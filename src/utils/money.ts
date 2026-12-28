// Money the way a family in Kazakhstan counts it. The base keeps costs in US dollars; next to them the cabinet
// shows tenge at an approximate rate (the same default the family and language budgets start from), always
// marked «≈» — the exact sum depends on the day's rate.
import { nameLanguage } from './uniName';

export const USD_KZT = 520;

/** «2,6 млн» / «780 тыс.» — the parts the dictionary wraps into «≈ … ₸» (a decimal comma outside English). */
export function tengeParts(usd: number, rate: number = USD_KZT): { unit: 'mln' | 'thousand'; n: string } {
  const value = usd * rate;
  if (value >= 1_000_000) {
    const mln = value / 1_000_000;
    const text = mln >= 10 ? Math.round(mln).toString() : mln.toFixed(1).replace(/\.0$/, '');
    return { unit: 'mln', n: nameLanguage() === 'en' ? text : text.replace('.', ',') };
  }
  return { unit: 'thousand', n: String(Math.max(1, Math.round(value / 1000))) };
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Approximate tenge for a dollar sum, in the language of the interface: «≈ 2,6 млн ₸». */
export function tengeApprox(usd: number, t: Translate): string {
  const { unit, n } = tengeParts(usd);
  return t(unit === 'mln' ? 'money.mln' : 'money.thousand', { n });
}

/** The same without «≈» — for the parts of a sum that is already marked as approximate: «624 тыс. ₸». */
export function tengePlain(usd: number, t: Translate): string {
  if (!usd) return '0 ₸';
  const { unit, n } = tengeParts(usd);
  return t(unit === 'mln' ? 'money.mln.plain' : 'money.thousand.plain', { n });
}

/** Dollar thresholds of the budget tiers («до $5 000», «до $15 000», «$25 000 и выше»). */
const BUDGET_USD: Record<string, number> = { up_to_5k: 5000, up_to_15k: 15000, above_25k: 25000 };

/**
 * The name of a budget tier with tenge next to the dollars of the base: «до $5 000 (≈ 2,6 млн ₸)» — a family in
 * Kazakhstan counts in tenge, the thresholds are kept in dollars.
 */
export function budgetLabel(tier: string | undefined, t: Translate): string {
  if (!tier) return '';
  const usd = BUDGET_USD[tier];
  return usd ? `${t(`quick.budget.${tier}`)} (${tengeApprox(usd, t)})` : t(`quick.budget.${tier}`);
}

const dollars = (usd: number) => `${usd.toLocaleString('en-US')}`;

/**
 * A yearly sum the way the applicant counts it: tenge for an institution in Kazakhstan (the base keeps dollars, so
 * the sum is marked «≈»), dollars everywhere else. `part` — a part of a sum already shown with «≈».
 */
export function localCost(usd: number, uni: { region?: string }, t: Translate, part = false): string {
  if (uni.region !== 'kazakhstan') return dollars(usd);
  return part ? tengePlain(usd, t) : usd ? tengeApprox(usd, t) : '0 ₸';
}

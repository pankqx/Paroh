import type { MoneyEntry } from '../../shared/types/Money';

/** The signs the money tracker can show. Amounts are stored without one, so switching never changes a number. */
export const CURRENCIES = ['₹', '$', '€', '£'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const CURRENCY_KEY = 'paroh.money.currency';

export interface MoneyTotals {
  /** Open money others owe you. */
  take: number;
  /** Open money you owe others. */
  give: number;
  /** take − give: above 0 means you are owed more than you owe. */
  net: number;
}

/** Totals of what is still open; settled entries count for nothing. */
export function moneyTotals(entries: readonly MoneyEntry[]): MoneyTotals {
  let take = 0;
  let give = 0;
  for (const e of entries) {
    if (e.settled) continue;
    if (e.kind === 'take') take += e.amount;
    else give += e.amount;
  }
  // Work in paise/cents so 0.1 + 0.2 shows as 0.3.
  const round = (n: number) => Math.round(n * 100) / 100;
  return { take: round(take), give: round(give), net: round(take - give) };
}

/** Open first (soonest due, then newest), settled after (most recently settled first). */
export function groupMoney(entries: readonly MoneyEntry[]): { open: MoneyEntry[]; settled: MoneyEntry[] } {
  const open = entries.filter((e) => !e.settled);
  const settled = entries.filter((e) => e.settled);
  open.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.date.localeCompare(a.date));
  settled.sort((a, b) => (b.settledDate ?? '').localeCompare(a.settledDate ?? '') || b.date.localeCompare(a.date));
  return { open, settled };
}

/** Everyone in the list once, A to Z, ignoring case ("ravi" and "Ravi" are the same person). */
export function moneyPeople(entries: readonly MoneyEntry[]): string[] {
  const seen = new Map<string, string>();
  for (const e of entries) {
    const key = e.person.toLocaleLowerCase();
    if (!seen.has(key)) seen.set(key, e.person);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function samePerson(a: string, b: string): boolean {
  return a.toLocaleLowerCase() === b.toLocaleLowerCase();
}

/** "₹1,250" or "$12.50", grouped the Indian way for rupees. */
export function formatMoney(amount: number, currency: Currency): string {
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  const whole = Number.isInteger(Math.round(amount * 100) / 100);
  const text = Math.abs(amount).toLocaleString(locale, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${amount < 0 ? '−' : ''}${currency}${text}`;
}

/** Reads what was typed in the amount box: "1,250", "12.5", "₹300". Null when it is not an amount above 0. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[₹$€£,\s]/g, '');
  if (!/^\d*\.?\d+$/.test(clean)) return null;
  const n = Math.round(Number(clean) * 100) / 100;
  return n > 0 ? n : null;
}

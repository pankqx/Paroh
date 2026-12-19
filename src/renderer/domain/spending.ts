import type { SpendEntry } from '../../shared/types/Spending';

/** The categories offered before you have written any of your own. */
export const DEFAULT_CATEGORIES = ['Food', 'Travel', 'Shopping', 'Bills', 'Rent', 'Health', 'Education', 'Entertainment', 'Subscriptions', 'Gifts', 'Other'] as const;

const round = (n: number) => Math.round(n * 100) / 100;

/** "2026-12-19" → "2026-12". */
export const monthOf = (date: string) => date.slice(0, 7);

/** "2026-12" moved by a number of months: shiftMonth("2026-12", 1) → "2027-01". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** "2026-12" → "December 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** The default categories, then your own words from past entries (most used first), each once, ignoring case. */
export function spendingCategories(entries: readonly SpendEntry[]): string[] {
  const known = new Set<string>(DEFAULT_CATEGORIES.map((c) => c.toLocaleLowerCase()));
  const counts = new Map<string, { name: string; count: number }>();
  for (const e of entries) {
    const key = e.category.toLocaleLowerCase();
    if (known.has(key)) continue;
    const seen = counts.get(key);
    if (seen) seen.count++;
    else counts.set(key, { name: e.category, count: 1 });
  }
  const own = [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((c) => c.name);
  return [...DEFAULT_CATEGORIES, ...own];
}

export function inMonth(entries: readonly SpendEntry[], month: string): SpendEntry[] {
  return entries.filter((e) => monthOf(e.date) === month);
}

export function spentIn(entries: readonly SpendEntry[], month: string): number {
  return round(inMonth(entries, month).reduce((sum, e) => sum + e.amount, 0));
}

export interface CategoryShare {
  category: string;
  total: number;
  /** Part of the month's spending, 0 to 1. */
  share: number;
}

/** Where the month's money went, biggest first. "food" and "Food" count as one. */
export function categoryBreakdown(entries: readonly SpendEntry[], month: string): CategoryShare[] {
  const totals = new Map<string, { category: string; total: number }>();
  for (const e of inMonth(entries, month)) {
    const key = e.category.toLocaleLowerCase();
    const row = totals.get(key) ?? { category: e.category, total: 0 };
    row.total += e.amount;
    totals.set(key, row);
  }
  const all = [...totals.values()].reduce((sum, r) => sum + r.total, 0);
  return [...totals.values()]
    .map((r) => ({ category: r.category, total: round(r.total), share: all ? r.total / all : 0 }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
}

export interface SpendDay {
  date: string;
  total: number;
  entries: SpendEntry[];
}

/** The month's entries by day, newest day first; within a day, in the order they were added (newest first). */
export function spendingDays(entries: readonly SpendEntry[], month: string): SpendDay[] {
  const days = new Map<string, SpendEntry[]>();
  for (const e of inMonth(entries, month)) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return [...days.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, list]) => ({ date, entries: list, total: round(list.reduce((sum, e) => sum + e.amount, 0)) }));
}

export interface BudgetState {
  /** How much is left; 0 when over. */
  left: number;
  /** How far over; 0 when within. */
  over: number;
  /** Spent ÷ budget, kept between 0 and 1 for a progress bar. */
  share: number;
}

export function budgetState(spent: number, budget: number): BudgetState {
  return { left: round(Math.max(0, budget - spent)), over: round(Math.max(0, spent - budget)), share: budget > 0 ? Math.min(1, spent / budget) : 0 };
}

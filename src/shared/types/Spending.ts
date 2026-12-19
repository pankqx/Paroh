/** How a spend was paid. Optional on every entry. */
export const PAID_WITH = ['Cash', 'UPI', 'Card', 'Bank', 'Other'] as const;
export type PaidWith = (typeof PAID_WITH)[number];

/** One line of `<vault>/Spending.md`: money you spent. Amounts are plain numbers, like Money.md. */
export interface SpendEntry {
  id: string;
  /** The day it was spent, YYYY-MM-DD. */
  date: string;
  /** Always more than 0, at most two decimals. */
  amount: number;
  /** What it was spent on, like "Food" or a word of your own. */
  category: string;
  note?: string;
  paidWith?: PaidWith;
}

/** Everything in Spending.md: the entries and an optional monthly budget. */
export interface SpendingData {
  entries: SpendEntry[];
  /** How much you want to spend in a month, if you set a limit. */
  budget?: number;
}

export interface SpendInput {
  date: string;
  amount: number;
  category: string;
  note?: string;
  paidWith?: PaidWith;
}

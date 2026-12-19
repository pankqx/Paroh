/** `take`: someone owes you. `give`: you owe someone. */
export type MoneyKind = 'take' | 'give';

/** One line of `<vault>/Money.md`. Amounts are plain numbers; the currency sign is a choice kept on the device. */
export interface MoneyEntry {
  id: string;
  kind: MoneyKind;
  person: string;
  /** Always more than 0, at most two decimals. */
  amount: number;
  note?: string;
  /** The day it happened, YYYY-MM-DD. */
  date: string;
  /** When it should be paid back, if there is a date. */
  dueDate?: string;
  settled: boolean;
  settledDate?: string;
}

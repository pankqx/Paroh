/**
 * `reducing`: interest on what is still owed each month (a normal bank EMI).
 * `flat`: interest on the full amount for the whole term, so it costs more than the rate suggests.
 */
export type InterestType = 'reducing' | 'flat';

/** Money the lender kept before paying out, like a processing fee. */
export interface LoanCharge {
  label: string;
  amount: number;
}

/** Money paid back. More than one EMI in a month counts as a prepayment. */
export interface LoanPayment {
  id: string;
  date: string;
  amount: number;
  note?: string;
}

/** One section of `<vault>/Loans.md`. */
export interface Loan {
  id: string;
  name: string;
  lender?: string;
  /** The amount borrowed, before charges. */
  principal: number;
  charges: LoanCharge[];
  /** Interest rate in % per year. */
  rate: number;
  interestType: InterestType;
  /** Tenure in months. */
  months: number;
  /** The day the money came in, YYYY-MM-DD. */
  startDate: string;
  /** The first EMI's due date; its day of the month is the EMI day. */
  firstEmiDate: string;
  /** The bank's own EMI figure, when it differs from the worked-out one. */
  emiOverride?: number;
  note?: string;
  closed: boolean;
  closedDate?: string;
  payments: LoanPayment[];
}

export interface LoanInput {
  name: string;
  lender?: string;
  principal: number;
  charges: LoanCharge[];
  rate: number;
  interestType: InterestType;
  months: number;
  startDate: string;
  firstEmiDate: string;
  emiOverride?: number;
  note?: string;
}

export interface LoanPaymentInput {
  date: string;
  amount: number;
  note?: string;
}

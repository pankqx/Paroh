import type { InterestType, Loan } from '../../shared/types/Loan';

/*
 * Loan maths, kept pure so it can be tested on its own. Money is rounded to paise at each step, like a bank
 * statement. Months are counted as whole months from the first EMI's month; days inside a month don't matter.
 */

const round = (n: number) => Math.round(n * 100) / 100;
/** Below half a paisa counts as nothing left. */
const DONE = 0.005;
/** A loan that would take longer than this is not going to end; stop counting. */
const MAX_ROWS = 1200;

export const monthlyRate = (annualPercent: number) => annualPercent / 12 / 100;

/**
 * The monthly instalment.
 * Reducing balance: P·r·(1+r)^n / ((1+r)^n − 1), with r the monthly rate; at 0% it is simply P ÷ n.
 * Flat: the whole interest (P × rate × years) is added up front and split evenly.
 */
export function workedOutEmi(principal: number, annualPercent: number, months: number, type: InterestType): number {
  if (principal <= 0 || months < 1) return 0;
  if (type === 'flat') return round((principal + (principal * annualPercent * months) / 12 / 100) / months);
  const r = monthlyRate(annualPercent);
  if (r === 0) return round(principal / months);
  const grow = (1 + r) ** months;
  return round((principal * r * grow) / (grow - 1));
}

/** The EMI the loan really uses: the bank's own figure if you wrote one, otherwise the worked-out one. */
export function loanEmi(loan: Loan): number {
  return loan.emiOverride && loan.emiOverride > 0 ? loan.emiOverride : workedOutEmi(loan.principal, loan.rate, loan.months, loan.interestType);
}

export function chargesTotal(loan: Loan): number {
  return round(loan.charges.reduce((sum, c) => sum + c.amount, 0));
}

/** What actually reached your account: the amount borrowed minus the charges taken out. */
export function receivedAmount(loan: Loan): number {
  return round(loan.principal - chargesTotal(loan));
}

/* Months as one running number, so "2027-01" minus "2026-12" is 1. */
export const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

/** The EMI day in a given month, kept inside the month (the 31st becomes the 28th in February). */
export function dateInMonth(index: number, day: number): string {
  const y = Math.floor(index / 12);
  const m = index % 12;
  const last = new Date(y, m + 1, 0).getDate();
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

export interface ScheduleRow {
  /** 1 for the first instalment. */
  n: number;
  date: string;
  payment: number;
  interest: number;
  principal: number;
  /** Principal still owed after this payment. */
  balance: number;
  /** True for a payment you recorded, false for one still to come. */
  paid: boolean;
}

/** The flat-rate interest for the whole term. */
const flatInterest = (loan: Loan) => round((loan.principal * loan.rate * loan.months) / 12 / 100);

/**
 * Where a loan stands after the payments you recorded, plus the instalments still to come.
 *
 * Reducing balance: each payment first pays the interest that grew since the last paid month (one month for an
 * ordinary EMI, more after a missed month, none for a second payment in the same month), and the rest cuts the
 * principal. So a payment bigger than the EMI, or an extra one in the same month, is a prepayment.
 *
 * Flat: the total to repay is fixed, and every rupee paid is part interest and part principal in the same proportion.
 */
function walk(loan: Loan, payments: Loan['payments']) {
  const emi = loanEmi(loan);
  const r = monthlyRate(loan.rate);
  const day = Number(loan.firstEmiDate.slice(8, 10)) || 1;
  const flat = loan.interestType === 'flat';
  const interestTotal = flat ? flatInterest(loan) : 0;
  const payable = loan.principal + interestTotal;

  const rows: ScheduleRow[] = [];
  let balance = loan.principal;
  let left = payable; // flat only: everything still to repay
  let lastMonth = monthIndex(loan.firstEmiDate) - 1;
  let interestPaid = 0;

  const step = (date: string, amount: number, paid: boolean) => {
    let interest: number;
    let principal: number;
    if (flat) {
      interest = round((amount * interestTotal) / payable);
      principal = round(amount - interest);
      left = round(left - amount);
    } else {
      const months = Math.max(0, monthIndex(date) - lastMonth);
      interest = round(balance * ((1 + r) ** months - 1));
      principal = round(amount - interest);
    }
    balance = round(Math.max(0, balance - principal));
    lastMonth = Math.max(lastMonth, monthIndex(date));
    interestPaid = round(interestPaid + interest);
    rows.push({ n: rows.length + 1, date, payment: round(amount), interest, principal, balance, paid });
  };

  const sorted = [...payments].sort((a, b) => a.date.localeCompare(b.date));
  for (const p of sorted) step(p.date, p.amount, true);
  const paidSoFar = round(sorted.reduce((sum, p) => sum + p.amount, 0));
  const balanceNow = balance;
  const nextMonth = Math.max(monthIndex(loan.firstEmiDate), lastMonth + 1);

  // The instalments still to come, at the EMI, the last one just big enough to finish.
  let neverEnds = false;
  for (let month = nextMonth; rows.length < MAX_ROWS; month++) {
    const owed = flat ? left : round(balance * (1 + r) ** Math.max(1, month - lastMonth));
    if ((flat ? left : balance) <= DONE) break;
    if (!flat && emi <= owed - balance) {
      // The EMI doesn't even cover the month's interest, so the loan would never end.
      neverEnds = true;
      break;
    }
    // Rounding leaves a few paise at the end; fold anything under a rupee into the last instalment.
    step(dateInMonth(month, day), owed - emi < 1 ? owed : emi, false);
  }
  if (rows.length >= MAX_ROWS && (flat ? left : balance) > DONE) neverEnds = true;
  return { emi, rows, paidSoFar, balanceNow, flatLeft: flat ? round(payable - paidSoFar) : 0, nextMonth, day, neverEnds, interestTotal };
}

export interface LoanPlan {
  emi: number;
  /** Everything you'll pay over the loan, from the original plan. */
  totalPayable: number;
  totalInterest: number;
  charges: number;
  /** What borrowing costs you in all: interest plus charges. */
  costOfLoan: number;
  received: number;
  /** The yearly rate on the money that actually reached you, counting the charges. */
  realRate: number;
}

/** The loan as planned on day one, before any payment. */
export function loanPlan(loan: Loan): LoanPlan {
  const { emi, rows } = walk(loan, []);
  const totalPayable = round(rows.reduce((sum, r) => sum + r.payment, 0));
  const totalInterest = round(totalPayable - loan.principal);
  const charges = chargesTotal(loan);
  const received = receivedAmount(loan);
  return { emi, totalPayable, totalInterest, charges, costOfLoan: round(totalInterest + charges), received, realRate: realYearlyRate(received, rows.map((r) => r.payment)) };
}

/**
 * The yearly rate that makes the money you received worth the same as the instalments you pay back, one a month.
 * Found by halving the search range (bisection), which always lands for this shape of cash flow.
 * Shown as monthly rate × 12, the way Indian lenders quote rates, so it compares straight with the loan's own rate.
 */
export function realYearlyRate(received: number, monthlyPayments: readonly number[]): number {
  const total = monthlyPayments.reduce((sum, p) => sum + p, 0);
  if (received <= 0 || total <= received) return 0;
  const worth = (i: number) => monthlyPayments.reduce((sum, p, t) => sum + p / (1 + i) ** (t + 1), 0);
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 200 && hi - lo > 1e-12; k++) {
    const mid = (lo + hi) / 2;
    if (worth(mid) > received) lo = mid;
    else hi = mid;
  }
  return round(((lo + hi) / 2) * 12 * 100);
}

export interface LoanStatus {
  emi: number;
  paidSoFar: number;
  /** Principal still owed. */
  balance: number;
  /** Flat loans: everything still to repay. Reducing: principal plus the next month's interest, roughly. */
  stillToPay: number;
  emisLeft: number;
  /** The next instalment's due date, or none once it is paid off. */
  nextDue?: string;
  overdue: boolean;
  /** Paid off, or closed by hand. */
  done: boolean;
  /** Share of the principal paid back, 0 to 1. */
  progress: number;
  /** What the next instalment is: the EMI, or less when that finishes the loan. */
  nextPayment: number;
  /** An instalment is due this month or earlier and not yet recorded. */
  dueNow: boolean;
  /** A payment is already recorded this month. */
  paidThisMonth: boolean;
  /** The EMI is below the monthly interest, so the loan would never finish. */
  neverEnds: boolean;
  /** Payments made, then the instalments still to come. */
  schedule: ScheduleRow[];
}

export function loanStatus(loan: Loan, today: string): LoanStatus {
  const w = walk(loan, loan.payments);
  const future = w.rows.filter((r) => !r.paid);
  const paidOff = (loan.interestType === 'flat' ? w.flatLeft : w.balanceNow) <= DONE;
  const done = loan.closed || paidOff;
  const nextDue = done ? undefined : dateInMonth(w.nextMonth, w.day);
  return {
    emi: w.emi,
    paidSoFar: w.paidSoFar,
    balance: w.balanceNow,
    stillToPay: round(future.reduce((sum, r) => sum + r.payment, 0)),
    emisLeft: done ? 0 : future.length,
    nextDue,
    overdue: nextDue !== undefined && nextDue < today,
    done,
    progress: loan.principal > 0 ? Math.min(1, Math.max(0, 1 - w.balanceNow / loan.principal)) : 0,
    nextPayment: future[0]?.payment ?? 0,
    dueNow: !done && w.nextMonth <= monthIndex(today),
    paidThisMonth: loan.payments.some((p) => monthIndex(p.date) === monthIndex(today)),
    neverEnds: w.neverEnds,
    schedule: w.rows,
  };
}

/** The EMIs due each month across loans that are still running. */
export function monthlyEmiTotal(loans: readonly Loan[], today: string): number {
  return round(loans.reduce((sum, l) => (loanStatus(l, today).done ? sum : sum + loanEmi(l)), 0));
}

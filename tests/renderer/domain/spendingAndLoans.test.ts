import { describe, expect, it } from 'vitest';
import { budgetState, categoryBreakdown, monthOf, shiftMonth, spendingCategories, spendingDays, spentIn } from '../../../src/renderer/domain/spending';
import { chargesTotal, dateInMonth, loanEmi, loanPlan, loanStatus, monthlyEmiTotal, realYearlyRate, receivedAmount, workedOutEmi } from '../../../src/renderer/domain/loans';
import type { Loan } from '../../../src/shared/types/Loan';
import type { SpendEntry } from '../../../src/shared/types/Spending';

const s = (over: Partial<SpendEntry>): SpendEntry => ({ id: Math.random().toString(36), date: '2026-12-10', amount: 100, category: 'Food', ...over });

describe('spending', () => {
  const list = [s({ amount: 0.1 }), s({ amount: 0.2, category: 'food', date: '2026-12-12' }), s({ amount: 500, category: 'Rent' }), s({ amount: 70, date: '2026-11-30' }), s({ amount: 5, category: 'Books' }), s({ amount: 5, category: 'books' }), s({ amount: 1, category: 'Pets' })];

  it('moves between months', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthOf('2026-12-19')).toBe('2026-12');
  });

  it('totals a month without float noise', () => {
    expect(spentIn(list, '2026-12')).toBe(511.3);
    expect(spentIn(list, '2026-11')).toBe(70);
    expect(spentIn([], '2026-12')).toBe(0);
  });

  it('breaks a month down by category, biggest first, ignoring case', () => {
    const rows = categoryBreakdown(list, '2026-12');
    expect(rows.map((r) => [r.category, r.total])).toEqual([
      ['Rent', 500],
      ['Books', 10],
      ['Pets', 1],
      ['Food', 0.3],
    ]);
    expect(rows.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1);
  });

  it('groups by day, newest first, with day totals', () => {
    expect(spendingDays(list, '2026-12').map((d) => [d.date, d.total, d.entries.length])).toEqual([
      ['2026-12-12', 0.2, 1],
      ['2026-12-10', 511.1, 5],
    ]);
  });

  it('offers the default categories, then your own, most used first', () => {
    const cats = spendingCategories(list);
    expect(cats.slice(0, 3)).toEqual(['Food', 'Travel', 'Shopping']);
    expect(cats.slice(-2)).toEqual(['Books', 'Pets']);
    expect(cats.filter((c) => c.toLowerCase() === 'food')).toHaveLength(1);
  });

  it('says what is left of a budget, or how far over', () => {
    expect(budgetState(4000, 10000)).toEqual({ left: 6000, over: 0, share: 0.4 });
    expect(budgetState(12000.5, 10000)).toEqual({ left: 0, over: 2000.5, share: 1 });
  });
});

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l',
  name: 'Loan',
  principal: 100000,
  charges: [],
  rate: 12,
  interestType: 'reducing',
  months: 12,
  startDate: '2026-12-01',
  firstEmiDate: '2027-01-05',
  closed: false,
  payments: [],
  ...over,
});

describe('loan maths', () => {
  it('works out the EMI the way banks do', () => {
    expect(workedOutEmi(100000, 12, 12, 'reducing')).toBe(8884.88);
    expect(workedOutEmi(100000, 12, 12, 'flat')).toBe(9333.33);
    expect(workedOutEmi(120000, 0, 12, 'reducing')).toBe(10000);
    expect(workedOutEmi(500000, 9, 60, 'reducing')).toBe(10379.18);
    expect(loanEmi(loan({ emiOverride: 8900 }))).toBe(8900);
  });

  it('plans the whole loan: interest, total, charges and the real rate', () => {
    const plan = loanPlan(loan({ charges: [{ label: 'Processing fee', amount: 1180 }, { label: 'Other', amount: 820 }] }));
    expect(plan.emi).toBe(8884.88);
    expect(plan.totalPayable).toBeCloseTo(106618.55, 1);
    expect(plan.totalInterest).toBeCloseTo(6618.55, 1);
    expect(plan.charges).toBe(2000);
    expect(plan.received).toBe(98000);
    expect(plan.costOfLoan).toBeCloseTo(8618.55, 1);
    // Charges taken out up front push the real rate above the quoted 12%.
    expect(plan.realRate).toBeGreaterThan(15.5);
    expect(plan.realRate).toBeLessThan(16.5);
  });

  it('finds the quoted rate when nothing is taken out, and the higher real rate of a flat loan', () => {
    expect(loanPlan(loan()).realRate).toBeCloseTo(12, 1);
    const flat = loanPlan(loan({ interestType: 'flat' }));
    expect(flat.totalInterest).toBeCloseTo(12000, 1);
    expect(flat.realRate).toBeGreaterThan(21);
    expect(flat.realRate).toBeLessThan(22);
    expect(realYearlyRate(1000, [500, 500])).toBe(0);
    expect(realYearlyRate(0, [500])).toBe(0);
  });

  it('adds up charges and what reached you', () => {
    const l = loan({ charges: [{ label: 'Fee', amount: 0.1 }, { label: 'GST', amount: 0.2 }] });
    expect(chargesTotal(l)).toBe(0.3);
    expect(receivedAmount(l)).toBe(99999.7);
  });

  it('plans twelve instalments that end at zero', () => {
    const { schedule, emisLeft, nextDue, overdue, balance, done } = loanStatus(loan(), '2026-12-19');
    expect(schedule).toHaveLength(12);
    expect(emisLeft).toBe(12);
    expect(schedule[0]).toMatchObject({ n: 1, date: '2027-01-05', interest: 1000, principal: 7884.88, balance: 92115.12, paid: false });
    expect(schedule[11].balance).toBe(0);
    expect(nextDue).toBe('2027-01-05');
    expect(overdue).toBe(false);
    expect(balance).toBe(100000);
    expect(done).toBe(false);
  });

  it('tracks payments, a missed month and a prepayment', () => {
    const l = loan({ payments: [{ id: 'a', date: '2027-01-05', amount: 8884.88 }] });
    const after = loanStatus(l, '2027-01-20');
    expect(after).toMatchObject({ paidSoFar: 8884.88, balance: 92115.12, emisLeft: 11, nextDue: '2027-02-05', paidThisMonth: true, dueNow: false });
    expect(loanStatus(l, '2027-02-10')).toMatchObject({ overdue: true, dueNow: true });

    // A second payment in the same month goes all to the principal and shortens the loan.
    const pre = loanStatus(loan({ payments: [...l.payments, { id: 'b', date: '2027-01-25', amount: 30000 }] }), '2027-01-26');
    expect(pre.balance).toBe(62115.12);
    expect(pre.emisLeft).toBeLessThan(11);
    expect(pre.schedule[1]).toMatchObject({ interest: 0, principal: 30000, paid: true });

    // Skipping February means March's payment pays two months of interest.
    const skip = loanStatus(loan({ payments: [...l.payments, { id: 'c', date: '2027-03-05', amount: 8884.88 }] }), '2027-03-06');
    expect(skip.schedule[1].interest).toBeCloseTo(92115.12 * (1.01 ** 2 - 1), 1);
  });

  it('knows when a loan is paid off or closed', () => {
    const big = loanStatus(loan({ payments: [{ id: 'a', date: '2027-01-05', amount: 101000 }] }), '2027-01-10');
    expect(big).toMatchObject({ done: true, balance: 0, emisLeft: 0, nextDue: undefined, overdue: false, progress: 1 });
    expect(loanStatus(loan({ closed: true }), '2027-05-10')).toMatchObject({ done: true, overdue: false });
  });

  it('works through a flat loan', () => {
    const l = loan({ interestType: 'flat', payments: [{ id: 'a', date: '2027-01-05', amount: 9333.33 }] });
    const st = loanStatus(l, '2027-01-10');
    expect(st.schedule[0].interest).toBe(1000);
    expect(st.emisLeft).toBe(11);
    expect(st.stillToPay).toBeCloseTo(112000 - 9333.33, 1);
  });

  it('notices an EMI that would never pay off the loan', () => {
    expect(loanStatus(loan({ emiOverride: 900 }), '2026-12-19').neverEnds).toBe(true);
  });

  it('keeps the EMI day inside short months', () => {
    expect(dateInMonth(2027 * 12 + 1, 31)).toBe('2027-02-28');
    expect(dateInMonth(2028 * 12 + 1, 31)).toBe('2028-02-29');
  });

  it('adds up EMIs of running loans only', () => {
    expect(monthlyEmiTotal([loan(), loan({ closed: true }), loan({ emiOverride: 1000.5 })], '2026-12-19')).toBe(9885.38);
  });
});

import { describe, expect, it } from 'vitest';
import { formatMoney, groupMoney, moneyPeople, moneyTotals, parseAmount } from '../../../src/renderer/domain/money';
import type { MoneyEntry } from '../../../src/shared/types/Money';

const e = (over: Partial<MoneyEntry>): MoneyEntry => ({ id: Math.random().toString(36), kind: 'take', person: 'Ravi', amount: 100, date: '2026-12-01', settled: false, ...over });

describe('money tracker', () => {
  it('totals only what is still open', () => {
    const list = [e({ amount: 0.1 }), e({ amount: 0.2 }), e({ kind: 'give', amount: 50 }), e({ amount: 999, settled: true })];
    expect(moneyTotals(list)).toEqual({ take: 0.3, give: 50, net: -49.7 });
    expect(moneyTotals([])).toEqual({ take: 0, give: 0, net: 0 });
  });

  it('puts open first, soonest due on top, and the latest settled first', () => {
    const a = e({ id: 'a', date: '2026-12-05' });
    const b = e({ id: 'b', dueDate: '2026-12-10' });
    const c = e({ id: 'c', dueDate: '2026-12-03' });
    const d = e({ id: 'd', settled: true, settledDate: '2026-12-02' });
    const f = e({ id: 'f', settled: true, settledDate: '2026-12-09' });
    const g = groupMoney([a, b, c, d, f]);
    expect(g.open.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(g.settled.map((x) => x.id)).toEqual(['f', 'd']);
  });

  it('lists each person once, ignoring case', () => {
    expect(moneyPeople([e({ person: 'ravi' }), e({ person: 'Merel' }), e({ person: 'Ravi' })])).toEqual(['Merel', 'ravi']);
  });

  it('formats with the chosen sign, rupees grouped the Indian way', () => {
    expect(formatMoney(125000, '₹')).toBe('₹1,25,000');
    expect(formatMoney(12.5, '$')).toBe('$12.50');
    expect(formatMoney(-40, '€')).toBe('−€40');
  });

  it('reads what was typed in the amount box', () => {
    expect(parseAmount('1,250')).toBe(1250);
    expect(parseAmount('₹ 12.505')).toBe(12.51);
    expect(parseAmount('.5')).toBe(0.5);
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});

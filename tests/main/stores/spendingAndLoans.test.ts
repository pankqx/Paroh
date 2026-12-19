import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntryService } from '../../../src/main/EntryService';
import { BoardStore } from '../../../src/main/stores/BoardStore';
import { DemoStore } from '../../../src/main/stores/DemoStore';
import { HabitStore } from '../../../src/main/stores/HabitStore';
import { LoanStore } from '../../../src/main/stores/LoanStore';
import { NoteStore } from '../../../src/main/stores/NoteStore';
import { PageStore } from '../../../src/main/stores/PageStore';
import { TaskStore } from '../../../src/main/stores/TaskStore';
import { SpendingStore } from '../../../src/main/stores/SpendingStore';
import { parseLoans, serializeLoans } from '../../../src/shared/loansMarkdown';
import { parseSpending, serializeSpending } from '../../../src/shared/spendingMarkdown';
import type { Loan, LoanInput } from '../../../src/shared/types/Loan';
import type { Result } from '../../../src/shared/types/Result';
import type { SpendingData } from '../../../src/shared/types/Spending';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('spending as Markdown', () => {
  const data: SpendingData = {
    budget: 15000,
    entries: [
      { id: 's1', date: '2026-12-19', amount: 250, category: 'Food', note: 'Lunch with Ravi', paidWith: 'UPI' },
      { id: 's2', date: '2026-12-18', amount: 1200.5, category: 'Eating out', note: 'Dinner: birthday 🎂' },
      { id: 's3', date: '2026-12-01', amount: 0.75, category: 'Travel', paidWith: 'Cash' },
    ],
  };

  it('reads back exactly what it wrote, budget too', () => {
    expect(parseSpending(serializeSpending(data), '2000-01-01')).toEqual(data);
    expect(parseSpending(serializeSpending({ entries: [] }), '2000-01-01')).toEqual({ entries: [] });
  });

  it('writes one readable line per spend', () => {
    const md = serializeSpending(data);
    expect(md).toContain('budget: 15000');
    expect(md).toContain('- 2026-12-19 250 Food: Lunch with Ravi 💳 UPI 🆔 s1');
    expect(md).toContain('- 2026-12-18 1200.5 Eating out: Dinner: birthday 🎂 🆔 s2');
  });

  it('reads lines written by hand and skips the rest', () => {
    const md = ['# Spending', '- 2026-12-10 ₹1,250 Rent', '- 40 Snacks: chips 💳 upi', '- 2026-12-11 0 Nothing', '* 2026-12-12 99 Books 💳 wallet', 'Loose text', '- [ ] take 50 from Sam', '- Buy milk'].join('\n');
    const read = parseSpending(md, '2026-12-19');
    expect(read.entries.map((e) => [e.date, e.amount, e.category, e.note, e.paidWith])).toEqual([
      ['2026-12-10', 1250, 'Rent', undefined, undefined],
      ['2026-12-19', 40, 'Snacks', 'chips', 'UPI'],
      ['2026-12-12', 99, 'Books', undefined, 'Other'],
    ]);
    expect(read.budget).toBeUndefined();
    expect(parseSpending(md, '2026-12-19').entries.map((e) => e.id)).toEqual(read.entries.map((e) => e.id));
  });

  it('ignores a broken frontmatter instead of failing', () => {
    expect(parseSpending('---\nbudget: [oops\n---\n- 2026-12-01 10 Food', '2026-12-19').entries).toHaveLength(1);
  });
});

const bike: Loan = {
  id: 'l1',
  name: 'Bike loan',
  lender: 'HDFC Bank',
  principal: 100000,
  charges: [
    { label: 'Processing fee', amount: 1180 },
    { label: 'GST 18', amount: 212.4 },
  ],
  rate: 12,
  interestType: 'reducing',
  months: 12,
  startDate: '2026-12-05',
  firstEmiDate: '2027-01-05',
  closed: false,
  payments: [
    { id: 'p1', date: '2027-01-05', amount: 8884.88 },
    { id: 'p2', date: '2027-01-20', amount: 20000, note: 'Prepayment: bonus' },
  ],
};
const gold: Loan = { id: 'l2', name: 'Gold loan', principal: 50000, charges: [], rate: 10.5, interestType: 'flat', months: 6, startDate: '2026-11-01', firstEmiDate: '2026-12-01', emiOverride: 9000, note: 'From the co-op', closed: true, closedDate: '2026-12-19', payments: [] };

describe('loans as Markdown', () => {
  it('reads back exactly what it wrote', () => {
    expect(parseLoans(serializeLoans([bike, gold]), '2000-01-01')).toEqual([bike, gold]);
    expect(parseLoans(serializeLoans([]), '2000-01-01')).toEqual([]);
  });

  it('writes a readable section per loan', () => {
    const md = serializeLoans([bike]);
    expect(md).toContain('## Bike loan\n- Lender: HDFC Bank\n- Borrowed: 100000\n- Charge: Processing fee 1180\n- Charge: GST 18 212.4\n- Rate: 12% reducing\n- Months: 12');
    expect(md).toContain('### Payments\n- 2027-01-05 8884.88 🆔 p1\n- 2027-01-20 20000: Prepayment: bonus 🆔 p2');
  });

  it('reads a loan written by hand, with sensible defaults', () => {
    const md = ['# Loans', '## Phone EMI', '- borrowed: ₹30,000', '- months: 6', '- rate: 15', '- charge: 500', '- 2027-01-10 5200', '## Broken', '- Rate: 9%', 'text'].join('\n');
    const [loan, ...rest] = parseLoans(md, '2026-12-19');
    expect(rest).toEqual([]);
    expect(loan).toMatchObject({ name: 'Phone EMI', principal: 30000, months: 6, rate: 15, interestType: 'reducing', startDate: '2026-12-19', firstEmiDate: '2027-01-19', charges: [{ label: 'Charges', amount: 500 }], closed: false });
    expect(loan.payments.map((p) => [p.date, p.amount])).toEqual([['2027-01-10', 5200]]);
    expect(parseLoans(md, '2026-12-19')[0].id).toBe(loan.id);
  });

  it('keeps the first EMI inside a short month', () => {
    expect(parseLoans('## X\n- Borrowed: 100\n- Months: 1\n- Taken on: 2027-01-31', '2026-12-19')[0].firstEmiDate).toBe('2027-02-28');
  });
});

describe('SpendingStore and LoanStore', () => {
  let root: string;
  let service: EntryService;
  const today = '2026-12-19';

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-spend-'));
    service = await EntryService.open(root);
  });
  afterEach(async () => {
    service.close();
    await rm(root, { recursive: true, force: true });
  });

  it('adds, edits, budgets and deletes spends in Spending.md', async () => {
    const store = new SpendingStore(service.fs, () => today);
    expect(value(await store.list())).toEqual({ entries: [] });
    const lunch = value(await store.create({ date: today, amount: 250, category: ' Food ', note: 'Lunch\nwith Ravi 🆔', paidWith: 'UPI' }));
    expect(lunch).toMatchObject({ category: 'Food', note: 'Lunch with Ravi', paidWith: 'UPI' });
    value(await store.create({ date: '2026-12-01', amount: 99, category: 'Books' }));
    value(await store.update(lunch.id, { date: today, amount: 300, category: 'Food' }));
    value(await store.setBudget(10000));
    const md = await readFile(join(root, 'Spending.md'), 'utf8');
    expect(md).toContain(`- 2026-12-19 300 Food 🆔 ${lunch.id}`);
    expect(md).toContain('budget: 10000');
    expect(value(await store.list()).entries.map((e) => e.amount)).toEqual([300, 99]);

    expect((await store.create({ date: today, amount: 0, category: 'Food' })).ok).toBe(false);
    expect((await store.create({ date: today, amount: 5, category: 'A: B' })).ok).toBe(false);
    expect((await store.create({ date: 'soon', amount: 5, category: 'Food' })).ok).toBe(false);

    value(await store.remove(lunch.id));
    value(await store.setBudget(null));
    expect(value(await store.list())).toEqual({ entries: [expect.objectContaining({ category: 'Books' })] });
    expect((await store.remove('gone')).ok).toBe(false);
  });

  it('keeps loans, payments and closing in Loans.md', async () => {
    const store = new LoanStore(service.fs, () => today);
    const input: LoanInput = { name: 'Bike loan', lender: 'HDFC', principal: 100000, charges: [{ label: 'Processing fee', amount: 1180 }], rate: 12, interestType: 'reducing', months: 12, startDate: '2026-12-05', firstEmiDate: '2027-01-05' };
    const loan = value(await store.create(input));
    value(await store.addPayment(loan.id, { date: '2027-02-05', amount: 8884.88 }));
    const paid = value(await store.addPayment(loan.id, { date: '2027-01-05', amount: 8884.88, note: 'First' }));
    expect(paid.payments.map((p) => p.date)).toEqual(['2027-01-05', '2027-02-05']);
    const edited = value(await store.update(loan.id, { ...input, rate: 11 }));
    expect(edited.payments).toHaveLength(2);
    expect(value(await store.setClosed(loan.id, true))).toMatchObject({ closed: true, closedDate: today });
    value(await store.removePayment(loan.id, paid.payments[1].id));

    const md = await readFile(join(root, 'Loans.md'), 'utf8');
    expect(md).toContain('- Rate: 11% reducing');
    expect(md).toContain(`- Closed: ${today}`);
    expect(value(await store.list())[0].payments).toHaveLength(1);

    expect((await store.create({ ...input, charges: [{ label: 'Fee', amount: 100000 }] })).ok).toBe(false);
    expect((await store.create({ ...input, months: 0 })).ok).toBe(false);
    expect((await store.create({ ...input, emiOverride: 500 })).ok).toBe(false);
    expect((await store.addPayment(loan.id, { date: today, amount: -1 })).ok).toBe(false);

    value(await store.remove(loan.id));
    expect(value(await store.list())).toEqual([]);
  });

  it('the demo adds a few spends and a loan, and takes exactly those away again', async () => {
    const fs = service.fs;
    const spending = new SpendingStore(fs, () => today);
    const loans = new LoanStore(fs, () => today);
    const demo = new DemoStore({ fs, pages: new PageStore(fs), notes: new NoteStore(fs), tasks: new TaskStore(fs), habits: new HabitStore(service), boards: new BoardStore(fs), spending, loans });
    value(await demo.seedIfNew());
    expect(value(await spending.list()).entries).toHaveLength(3);
    expect(value(await loans.list()).map((l) => l.name)).toEqual(['Laptop loan (demo)']);
    const mine = value(await spending.create({ date: today, amount: 40, category: 'Food' }));
    value(await demo.setOn(false));
    expect(value(await spending.list()).entries.map((e) => e.id)).toEqual([mine.id]);
    expect(value(await loans.list())).toEqual([]);
  });

  it('turns down a category of only marker emoji instead of writing a line that reads back empty', async () => {
    const store = new SpendingStore(service.fs, () => today);
    const r = await store.create({ date: today, amount: 5, category: ' 💳 ' });
    expect(r.ok).toBe(false);
    expect(value(await store.list())).toEqual({ entries: [] });
  });

  it('gives copied lines their own ids in Spending.md and Loans.md, and reads Windows line endings', async () => {
    await writeFile(join(root, 'Spending.md'), '---\r\nbudget: 900\r\n---\r\n- 2026-12-19 250 Food 🆔 a\r\n- 2026-12-19 250 Food 🆔 a\r\n');
    const spending = new SpendingStore(service.fs, () => today);
    const read = value(await spending.list());
    expect(read.budget).toBe(900);
    expect(read.entries.map((e) => e.id)).toEqual(['a', 'a-2']);
    value(await spending.remove('a-2'));
    expect(value(await spending.list()).entries.map((e) => e.id)).toEqual(['a']);

    const loan = '## Car\r\n- Borrowed: 500000\r\n- Months: 60\r\n- ID: c\r\n\r\n### Payments\r\n- 2026-12-05 10000 🆔 p\r\n- 2026-12-05 10000 🆔 p\r\n';
    await writeFile(join(root, 'Loans.md'), `${loan}\r\n${loan}`);
    const loans = new LoanStore(service.fs, () => today);
    const [one, two] = value(await loans.list());
    expect([one.id, two.id]).toEqual(['c', 'c-2']);
    expect([...one.payments, ...two.payments].map((p) => p.id)).toEqual(['p', 'p-2', 'p-3', 'p-4']);
    value(await loans.removePayment('c', 'p-2'));
    expect(value(await loans.list()).map((l) => l.payments.length)).toEqual([1, 2]);
  });

  it('reads a Loans.md edited by hand', async () => {
    await writeFile(join(root, 'Loans.md'), '## Car\n- Borrowed: 500000\n- Months: 60\n- Rate: 9% reducing\n');
    const store = new LoanStore(service.fs, () => today);
    const [car] = value(await store.list());
    value(await store.addPayment(car.id, { date: today, amount: 10379 }));
    expect(value(await store.list())[0]).toMatchObject({ name: 'Car', payments: [expect.objectContaining({ amount: 10379 })] });
  });
});

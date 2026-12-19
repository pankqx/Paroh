import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntryService } from '../../../src/main/EntryService';
import { BoardStore } from '../../../src/main/stores/BoardStore';
import { DemoStore } from '../../../src/main/stores/DemoStore';
import { HabitStore } from '../../../src/main/stores/HabitStore';
import { MoneyStore } from '../../../src/main/stores/MoneyStore';
import { NoteStore } from '../../../src/main/stores/NoteStore';
import { PageStore } from '../../../src/main/stores/PageStore';
import { TaskStore } from '../../../src/main/stores/TaskStore';
import { formatAmount, parseMoney, serializeMoney } from '../../../src/shared/moneyMarkdown';
import type { MoneyEntry } from '../../../src/shared/types/Money';
import type { Result } from '../../../src/shared/types/Result';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('money as Markdown', () => {
  const entries: MoneyEntry[] = [
    { id: 'm1', kind: 'take', person: 'Ravi', amount: 500, date: '2026-12-01', settled: false },
    { id: 'm2', kind: 'give', person: 'Merel Riha', amount: 1200.5, note: 'Concert: two tickets 🎵', date: '2026-12-02', dueDate: '2026-12-20', settled: true, settledDate: '2026-12-15' },
    { id: 'm3', kind: 'take', person: 'Mom', amount: 0.75, note: 'Bus', date: '2026-12-03', dueDate: '2026-12-04', settled: false },
  ];

  it('reads back exactly what it wrote', () => {
    expect(parseMoney(serializeMoney(entries), '2000-01-01')).toEqual(entries);
    expect(parseMoney(serializeMoney([]), '2000-01-01')).toEqual([]);
  });

  it('writes one readable line per entry', () => {
    const md = serializeMoney(entries);
    expect(md).toContain('- [ ] take 500 from Ravi ➕ 2026-12-01 🆔 m1');
    expect(md).toContain('- [x] give 1200.5 to Merel Riha: Concert: two tickets 🎵 ➕ 2026-12-02 📅 2026-12-20 ✅ 2026-12-15 🆔 m2');
  });

  it('keeps a note on one line', () => {
    const md = serializeMoney([{ ...entries[0], note: 'Line one\n  line two' }]);
    expect(parseMoney(md, '2000-01-01')[0].note).toBe('Line one line two');
  });

  it('reads lines written by hand, with a currency sign or commas, and skips the rest', () => {
    const md = ['# Money', '- [ ] take ₹1,250 from Ravi: Trip', '- [X] give 40 to Sam', '- [ ] take 0 from Nobody', '- [ ] lend 50 to Sam', 'Loose text', '- [ ] Buy milk'].join('\n');
    const read = parseMoney(md, '2026-12-19');
    expect(read.map((e) => [e.kind, e.amount, e.person, e.note, e.settled, e.date, e.settledDate])).toEqual([
      ['take', 1250, 'Ravi', 'Trip', false, '2026-12-19', undefined],
      ['give', 40, 'Sam', undefined, true, '2026-12-19', '2026-12-19'],
    ]);
    // Ids stay the same from one read to the next until Paroh writes them down.
    expect(parseMoney(md, '2026-12-19').map((e) => e.id)).toEqual(read.map((e) => e.id));
  });

  it('formats amounts without float noise', () => {
    expect(formatAmount(0.1 + 0.2)).toBe('0.3');
    expect(formatAmount(1200)).toBe('1200');
  });
});

describe('MoneyStore', () => {
  let root: string;
  let service: EntryService;
  let today = '2026-12-19';
  const store = () => new MoneyStore(service.fs, () => today);

  beforeEach(async () => {
    today = '2026-12-19';
    root = await mkdtemp(join(tmpdir(), 'paroh-money-'));
    service = await EntryService.open(root);
  });
  afterEach(async () => {
    service.close();
    await rm(root, { recursive: true, force: true });
  });

  it('keeps marker emoji out of names and notes, so a note never reads back as a date or an id', async () => {
    const entry = value(await store().create({ kind: 'give', person: 'Merel ✅', amount: 90, note: 'Tickets 📅 2026-01-01 🆔 x', date: today, dueDate: '2026-12-30' }));
    expect(entry).toMatchObject({ person: 'Merel', note: 'Tickets 2026-01-01 x', dueDate: '2026-12-30' });
    expect(value(await store().list())).toEqual([entry]);
    expect((await store().create({ kind: 'give', person: '🆔', amount: 90, date: today })).ok).toBe(false);
  });

  it('gives a copied line its own id, so deleting one entry leaves the other', async () => {
    const line = '- [x] take 500 from Ravi ➕ 2026-12-01 ✅ 2026-12-02 🆔 same';
    await writeFile(join(root, 'Money.md'), `${line}\r\n${line}\r\n`);
    const [a, b] = value(await store().list());
    expect([a.id, b.id]).toEqual(['same', 'same-2']);
    value(await store().remove(b.id));
    expect(value(await store().list())).toEqual([expect.objectContaining({ id: 'same', settled: true })]);
  });

  it('adds, settles, edits and deletes entries in Money.md', async () => {
    const lunch = value(await store().create({ kind: 'take', person: '  Ravi ', amount: 250, note: 'Lunch', date: today }));
    expect(lunch).toMatchObject({ kind: 'take', person: 'Ravi', amount: 250, settled: false });
    expect(await readFile(join(root, 'Money.md'), 'utf8')).toContain(`- [ ] take 250 from Ravi: Lunch ➕ ${today} 🆔 ${lunch.id}`);

    today = '2026-12-21';
    expect(value(await store().toggle(lunch.id))).toMatchObject({ settled: true, settledDate: '2026-12-21' });
    // Editing keeps it settled.
    expect(value(await store().update(lunch.id, { kind: 'take', person: 'Ravi', amount: 300, date: '2026-12-19', dueDate: '2026-12-25' }))).toMatchObject({ amount: 300, settled: true, settledDate: '2026-12-21', dueDate: '2026-12-25' });
    expect(value(await store().list())[0].note).toBeUndefined();
    expect(value(await store().toggle(lunch.id)).settledDate).toBeUndefined();

    value(await store().remove(lunch.id));
    expect(value(await store().list())).toEqual([]);
  });

  it('turns away entries it could not write back', async () => {
    const base = { kind: 'give' as const, person: 'Sam', amount: 10, date: today };
    expect((await store().create({ ...base, person: ' ' })).ok).toBe(false);
    expect((await store().create({ ...base, person: 'Sam: work' })).ok).toBe(false);
    expect((await store().create({ ...base, amount: 0 })).ok).toBe(false);
    expect((await store().create({ ...base, amount: 0.001 })).ok).toBe(false);
    expect((await store().create({ ...base, amount: Number.NaN })).ok).toBe(false);
    expect((await store().create({ ...base, date: '2026-02-30' })).ok).toBe(false);
    expect((await store().remove('nope')).ok).toBe(false);
  });

  it('keeps entries typed by hand in another editor', async () => {
    await writeFile(join(root, 'Money.md'), '- [ ] give 99 to Sam: Pizza\n');
    const [pizza] = value(await store().list());
    expect(pizza).toMatchObject({ kind: 'give', amount: 99, person: 'Sam', note: 'Pizza' });
    value(await store().toggle(pizza.id));
    expect(await readFile(join(root, 'Money.md'), 'utf8')).toMatch(/- \[x\] give 99 to Sam: Pizza ➕ 2026-12-19 ✅ 2026-12-19 🆔 md-/);
  });

  it('the demo adds two entries and takes exactly those away again', async () => {
    const fs = service.fs;
    const money = store();
    const demo = new DemoStore({ fs, pages: new PageStore(fs), notes: new NoteStore(fs), tasks: new TaskStore(fs), habits: new HabitStore(service), boards: new BoardStore(fs), money });
    value(await demo.seedIfNew());
    expect(value(await money.list()).map((e) => [e.kind, e.person])).toEqual([
      ['take', 'Ravi'],
      ['give', 'Merel'],
    ]);
    const mine = value(await money.create({ kind: 'give', person: 'Sam', amount: 5, date: today }));
    value(await demo.setOn(false));
    expect(value(await money.list()).map((e) => e.id)).toEqual([mine.id]);
  });
});

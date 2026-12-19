import { isNotFound, type VaultFs } from '../../shared/fs/VaultFs';
import { toEntryDate } from '../../shared/localDate';
import { parseSpending, serializeSpending } from '../../shared/spendingMarkdown';
import { isEntryDate } from '../../shared/types/Entry';
import { err, ok, type Result } from '../../shared/types/Result';
import { PAID_WITH, type SpendEntry, type SpendInput, type SpendingData } from '../../shared/types/Spending';

const FILE = 'Spending.md';

/** What you spent, kept like Money.md: `Spending.md` in the vault, one readable line per spend. */
export class SpendingStore {
  constructor(
    private fs: VaultFs,
    private today: () => string = () => toEntryDate(new Date()),
  ) {}

  list(): Promise<Result<SpendingData>> {
    return attempt(() => this.read());
  }

  async create(input: SpendInput): Promise<Result<SpendEntry>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((data) => {
      const entry: SpendEntry = { id: crypto.randomUUID(), ...clean(input) };
      data.entries.unshift(entry);
      return entry;
    });
  }

  async update(id: string, input: SpendInput): Promise<Result<SpendEntry>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((data) => {
      const entry = find(data, id);
      const next: SpendEntry = { id: entry.id, ...clean(input) };
      data.entries[data.entries.indexOf(entry)] = next;
      return next;
    });
  }

  remove(id: string): Promise<Result<void>> {
    return this.write((data) => {
      data.entries.splice(data.entries.indexOf(find(data, id)), 1);
    });
  }

  /** Sets the monthly budget, or clears it with null or 0. */
  setBudget(amount: number | null): Promise<Result<SpendingData>> {
    if (amount !== null && (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount >= 1e12)) return Promise.resolve(err('Write a budget of 0 or more'));
    return this.write((data) => {
      const value = amount ? Math.round(amount * 100) / 100 : 0;
      if (value > 0) data.budget = value;
      else delete data.budget;
      return data;
    });
  }

  private async read(): Promise<SpendingData> {
    try {
      return parseSpending(await this.fs.readText(FILE), this.today());
    } catch (e) {
      if (isNotFound(e)) return { entries: [] };
      throw e;
    }
  }

  private queue: Promise<unknown> = Promise.resolve();

  /** Read-modify-write, one at a time, so two quick clicks can't overwrite each other. */
  private write<T>(change: (data: SpendingData) => T): Promise<Result<T>> {
    const run = this.queue.then(() =>
      attempt(async () => {
        const data = await this.read();
        const result = change(data);
        // Newest day first; a sort that keeps ties in place, so a new spend stays on top of its day.
        data.entries.sort((a, b) => b.date.localeCompare(a.date));
        const text = serializeSpending(data);
        await this.fs.writeTextAtomic(FILE, text, (written) => {
          const back = parseSpending(written, this.today());
          return back.entries.length === data.entries.length && back.budget === data.budget ? null : `${FILE} did not read back the same`;
        });
        return result;
      }),
    );
    this.queue = run;
    return run;
  }
}

function find(data: SpendingData, id: string): SpendEntry {
  const entry = data.entries.find((e) => e.id === id);
  if (!entry) throw new Error('That spend no longer exists');
  return entry;
}

function validate(input: SpendInput): string | null {
  if (typeof input?.amount !== 'number' || !Number.isFinite(input.amount) || Math.round(input.amount * 100) <= 0) return 'Write an amount above 0';
  if (input.amount >= 1e12) return 'That amount is too large';
  // Checked as it will be saved, so a category of only marker emoji never writes a line that can't be read back.
  const category = typeof input.category === 'string' ? tidy(input.category) : '';
  if (!category) return 'Choose what it was spent on';
  if (category.length > 40) return 'Keep the category under 40 characters';
  // The file uses "Category: note", so a colon in the category would split it in the wrong place.
  if (category.includes(':')) return 'Leave the colon out of the category';
  if (!isEntryDate(input.date)) return 'That date is not a real date';
  if (input.paidWith !== undefined && !(PAID_WITH as readonly string[]).includes(input.paidWith)) return 'Choose how it was paid';
  if (input.note && input.note.length > 300) return 'Keep the note under 300 characters';
  return null;
}

/** One line, no marker emoji (they would be read back as fields). */
const tidy = (s: string) => s.replace(/[💳🆔]/gu, '').replace(/\s+/g, ' ').trim();

function clean(input: SpendInput): Omit<SpendEntry, 'id'> {
  const note = input.note ? tidy(input.note) : '';
  return {
    date: input.date,
    amount: Math.round(input.amount * 100) / 100,
    category: tidy(input.category),
    ...(note ? { note } : {}),
    ...(input.paidWith ? { paidWith: input.paidWith } : {}),
  };
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}

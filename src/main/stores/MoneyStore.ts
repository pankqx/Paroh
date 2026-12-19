import type { VaultFs } from '../../shared/fs/VaultFs';
import type { MoneyInput } from '../../shared/ipc-contract';
import { toEntryDate } from '../../shared/localDate';
import { parseMoney, serializeMoney } from '../../shared/moneyMarkdown';
import { isEntryDate } from '../../shared/types/Entry';
import type { MoneyEntry } from '../../shared/types/Money';
import { err, ok, type Result } from '../../shared/types/Result';
import { readList, writeList } from '../vault/listFile';

/** Money to take and to give, kept like Tasks.md: `Money.md` in the vault, a checklist any editor can read. */
export class MoneyStore {
  private readonly file;

  constructor(
    private fs: VaultFs,
    private today: () => string = () => toEntryDate(new Date()),
  ) {
    // Money never lived in a JSON file; the legacy path is only there because readList asks for one.
    this.file = { path: 'Money.md', legacyJson: '.paroh/money.json', legacyKey: 'entries', parse: (text: string) => parseMoney(text, this.today()), serialize: serializeMoney };
  }

  list(): Promise<Result<MoneyEntry[]>> {
    return attempt(() => readList(this.fs, this.file));
  }

  async create(input: MoneyInput): Promise<Result<MoneyEntry>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((entries) => {
      const entry: MoneyEntry = { id: crypto.randomUUID(), ...clean(input), settled: false };
      entries.push(entry);
      return entry;
    });
  }

  async update(id: string, input: MoneyInput): Promise<Result<MoneyEntry>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((entries) => {
      const entry = find(entries, id);
      const next: MoneyEntry = { id: entry.id, ...clean(input), settled: entry.settled, ...(entry.settledDate ? { settledDate: entry.settledDate } : {}) };
      entries[entries.indexOf(entry)] = next;
      return next;
    });
  }

  /** Ticks an entry settled (dated today), or opens it again. */
  toggle(id: string): Promise<Result<MoneyEntry>> {
    return this.write((entries) => {
      const entry = find(entries, id);
      if (entry.settled) {
        entry.settled = false;
        delete entry.settledDate;
      } else {
        entry.settled = true;
        entry.settledDate = this.today();
      }
      return entry;
    });
  }

  remove(id: string): Promise<Result<void>> {
    return this.write((entries) => {
      entries.splice(entries.indexOf(find(entries, id)), 1);
    });
  }

  private queue: Promise<unknown> = Promise.resolve();

  /** Read-modify-write, one at a time, so two quick clicks can't overwrite each other. */
  private write<T>(change: (entries: MoneyEntry[]) => T): Promise<Result<T>> {
    const run = this.queue.then(() =>
      attempt(async () => {
        const entries = await readList(this.fs, this.file);
        const result = change(entries);
        await writeList(this.fs, this.file, entries);
        return result;
      }),
    );
    this.queue = run;
    return run;
  }
}

function find(entries: MoneyEntry[], id: string): MoneyEntry {
  const entry = entries.find((e) => e.id === id);
  if (!entry) throw new Error('That entry no longer exists');
  return entry;
}

function validate(input: MoneyInput): string | null {
  if (input?.kind !== 'take' && input?.kind !== 'give') return 'Choose take or give';
  const person = typeof input.person === 'string' ? tidy(input.person) : '';
  if (!person) return 'Write who it is with';
  if (person.length > 80) return 'Keep the name under 80 characters';
  // The file uses "Name: note", so a colon in the name would split it in the wrong place.
  if (person.includes(':')) return 'Leave the colon out of the name';
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || Math.round(input.amount * 100) <= 0) return 'Write an amount above 0';
  if (input.amount >= 1e12) return 'That amount is too large';
  if (!isEntryDate(input.date)) return 'That date is not a real date';
  if (input.dueDate !== undefined && input.dueDate !== '' && !isEntryDate(input.dueDate)) return 'That due date is not a real date';
  if (input.note && input.note.length > 300) return 'Keep the note under 300 characters';
  return null;
}

/** One line, no marker emoji: in Money.md they mark the dates and the id, so one typed in a note would be read back as a field. */
const tidy = (s: string) => s.replace(/[➕📅✅🆔]/gu, '').replace(/\s+/g, ' ').trim();

function clean(input: MoneyInput): Omit<MoneyEntry, 'id' | 'settled' | 'settledDate'> {
  const note = input.note ? tidy(input.note) : '';
  return {
    kind: input.kind,
    person: tidy(input.person),
    amount: Math.round(input.amount * 100) / 100,
    date: input.date,
    ...(note ? { note } : {}),
    ...(input.dueDate ? { dueDate: input.dueDate } : {}),
  };
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}

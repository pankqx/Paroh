import type { VaultFs } from '../../shared/fs/VaultFs';
import { toEntryDate } from '../../shared/localDate';
import { parseLoans, serializeLoans } from '../../shared/loansMarkdown';
import { isEntryDate } from '../../shared/types/Entry';
import type { Loan, LoanInput, LoanPayment, LoanPaymentInput } from '../../shared/types/Loan';
import { err, ok, type Result } from '../../shared/types/Result';
import { readList, writeList } from '../vault/listFile';

/** Loans and what you paid on them, kept like Money.md: `Loans.md` in the vault, a section per loan. */
export class LoanStore {
  private readonly file;

  constructor(
    private fs: VaultFs,
    private today: () => string = () => toEntryDate(new Date()),
  ) {
    // Loans never lived in a JSON file; the legacy path is only there because readList asks for one.
    this.file = { path: 'Loans.md', legacyJson: '.paroh/loans.json', legacyKey: 'loans', parse: (text: string) => parseLoans(text, this.today()), serialize: serializeLoans };
  }

  list(): Promise<Result<Loan[]>> {
    return attempt(() => readList(this.fs, this.file));
  }

  async create(input: LoanInput): Promise<Result<Loan>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((loans) => {
      const loan: Loan = { id: crypto.randomUUID(), ...clean(input), closed: false, payments: [] };
      loans.push(loan);
      return loan;
    });
  }

  /** Changes the loan's terms; its payments and closed state stay as they are. */
  async update(id: string, input: LoanInput): Promise<Result<Loan>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((loans) => {
      const loan = find(loans, id);
      const next: Loan = { id: loan.id, ...clean(input), closed: loan.closed, ...(loan.closedDate ? { closedDate: loan.closedDate } : {}), payments: loan.payments };
      loans[loans.indexOf(loan)] = next;
      return next;
    });
  }

  remove(id: string): Promise<Result<void>> {
    return this.write((loans) => {
      loans.splice(loans.indexOf(find(loans, id)), 1);
    });
  }

  /** Closes a finished loan (dated today), or opens it again. */
  setClosed(id: string, closed: boolean): Promise<Result<Loan>> {
    return this.write((loans) => {
      const loan = find(loans, id);
      loan.closed = closed;
      if (closed) loan.closedDate = this.today();
      else delete loan.closedDate;
      return loan;
    });
  }

  async addPayment(id: string, input: LoanPaymentInput): Promise<Result<Loan>> {
    if (typeof input?.amount !== 'number' || !Number.isFinite(input.amount) || Math.round(input.amount * 100) <= 0) return err('Write an amount above 0');
    if (input.amount >= 1e12) return err('That amount is too large');
    if (!isEntryDate(input.date)) return err('That date is not a real date');
    if (input.note && input.note.length > 200) return err('Keep the note under 200 characters');
    return this.write((loans) => {
      const loan = find(loans, id);
      const note = input.note ? tidy(input.note) : '';
      const payment: LoanPayment = { id: crypto.randomUUID(), date: input.date, amount: Math.round(input.amount * 100) / 100, ...(note ? { note } : {}) };
      loan.payments.push(payment);
      loan.payments.sort((a, b) => a.date.localeCompare(b.date));
      return loan;
    });
  }

  removePayment(id: string, paymentId: string): Promise<Result<Loan>> {
    return this.write((loans) => {
      const loan = find(loans, id);
      const at = loan.payments.findIndex((p) => p.id === paymentId);
      if (at < 0) throw new Error('That payment no longer exists');
      loan.payments.splice(at, 1);
      return loan;
    });
  }

  private queue: Promise<unknown> = Promise.resolve();

  /** Read-modify-write, one at a time, so two quick clicks can't overwrite each other. */
  private write<T>(change: (loans: Loan[]) => T): Promise<Result<T>> {
    const run = this.queue.then(() =>
      attempt(async () => {
        const loans = await readList(this.fs, this.file);
        const result = change(loans);
        await writeList(this.fs, this.file, loans);
        return result;
      }),
    );
    this.queue = run;
    return run;
  }
}

function find(loans: Loan[], id: string): Loan {
  const loan = loans.find((l) => l.id === id);
  if (!loan) throw new Error('That loan no longer exists');
  return loan;
}

const isAmount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.round(n * 100) > 0 && n < 1e12;

function validate(input: LoanInput): string | null {
  const name = input?.name ? tidy(input.name).replace(/^#+\s*/, '') : '';
  if (!name) return 'Give the loan a name';
  if (name.length > 80) return 'Keep the name under 80 characters';
  if (input.lender && input.lender.length > 80) return 'Keep the lender under 80 characters';
  if (!isAmount(input.principal)) return 'Write the amount borrowed, above 0';
  if (!Array.isArray(input.charges)) return 'Charges are missing';
  for (const c of input.charges) {
    if (!isAmount(c?.amount)) return 'Each charge needs an amount above 0';
    if ((c.label ?? '').length > 40) return 'Keep each charge name under 40 characters';
  }
  if (input.charges.reduce((sum, c) => sum + c.amount, 0) >= input.principal) return 'The charges can’t be more than the amount borrowed';
  if (typeof input.rate !== 'number' || !Number.isFinite(input.rate) || input.rate < 0 || input.rate > 100) return 'Write a yearly rate between 0 and 100%';
  if (input.interestType !== 'reducing' && input.interestType !== 'flat') return 'Choose reducing or flat interest';
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 600) return 'Write the tenure in whole months, 1 to 600';
  if (!isEntryDate(input.startDate)) return 'The date you took it is not a real date';
  if (!isEntryDate(input.firstEmiDate)) return 'The first EMI date is not a real date';
  if (input.emiOverride !== undefined) {
    if (!isAmount(input.emiOverride)) return 'Write an EMI above 0, or leave it empty';
    // Below one month's interest, a reducing loan would never be paid off.
    if (input.interestType === 'reducing' && input.emiOverride <= (input.principal * input.rate) / 1200) return 'That EMI doesn’t cover the monthly interest';
  }
  if (input.note && input.note.length > 300) return 'Keep the note under 300 characters';
  return null;
}

/** One line, no marker emoji (they would be read back as fields). */
const tidy = (s: string) => s.replace(/🆔/gu, '').replace(/\s+/g, ' ').trim();
const round = (n: number) => Math.round(n * 100) / 100;

function clean(input: LoanInput): Omit<Loan, 'id' | 'closed' | 'closedDate' | 'payments'> {
  const lender = input.lender ? tidy(input.lender) : '';
  const note = input.note ? tidy(input.note) : '';
  return {
    name: tidy(input.name).replace(/^#+\s*/, ''),
    ...(lender ? { lender } : {}),
    principal: round(input.principal),
    charges: input.charges.map((c) => ({ label: tidy(c.label ?? '') || 'Charges', amount: round(c.amount) })),
    rate: round(input.rate),
    interestType: input.interestType,
    months: input.months,
    startDate: input.startDate,
    firstEmiDate: input.firstEmiDate,
    ...(input.emiOverride ? { emiOverride: round(input.emiOverride) } : {}),
    ...(note ? { note } : {}),
  };
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}

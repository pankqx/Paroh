import { stringify } from 'yaml';
import { formatAmount } from './moneyMarkdown';
import { AMOUNT, DATE, handId, oneLine, readAmount, splitFrontmatter, takeField, uniqueId } from './ledgerMarkdown';
import type { InterestType, Loan, LoanCharge, LoanPayment } from './types/Loan';

/*
 * Loans as plain Markdown in the vault (`Loans.md`), a section per loan, its payments listed under it:
 *
 *   ## Bike loan
 *   - Lender: HDFC Bank
 *   - Borrowed: 100000
 *   - Charge: Processing fee 1180
 *   - Rate: 12% reducing
 *   - Months: 12
 *   - Taken on: 2026-12-05
 *   - First EMI: 2027-01-05
 *   - EMI: 8885            (only when the bank's figure differs from the worked-out one)
 *   - ID: 3f2a…
 *
 *   ### Payments
 *   - 2027-01-05 8885 🆔 p1
 *   - 2027-02-05 20000: Prepayment 🆔 p2
 *
 * Field names are read in any case. A loan written by hand needs at least "Borrowed" and "Months".
 */

export function serializeLoans(loans: readonly Loan[]): string {
  const lines = [
    `---\n${stringify({ schema_version: 1, kind: 'loans' }).trimEnd()}\n---\n`,
    '# Loans',
    '',
    '<!-- Paroh keeps this file. One section per loan, with its payments under it. Rates are % per year. -->',
  ];
  for (const loan of loans) {
    lines.push('', `## ${oneLine(loan.name)}`);
    if (loan.lender) lines.push(`- Lender: ${oneLine(loan.lender)}`);
    lines.push(`- Borrowed: ${formatAmount(loan.principal)}`);
    for (const c of loan.charges) lines.push(`- Charge: ${oneLine(c.label)} ${formatAmount(c.amount)}`);
    lines.push(`- Rate: ${formatAmount(loan.rate)}% ${loan.interestType}`, `- Months: ${loan.months}`, `- Taken on: ${loan.startDate}`, `- First EMI: ${loan.firstEmiDate}`);
    if (loan.emiOverride) lines.push(`- EMI: ${formatAmount(loan.emiOverride)}`);
    if (loan.note) lines.push(`- Note: ${oneLine(loan.note)}`);
    if (loan.closed) lines.push(`- Closed: ${loan.closedDate ?? loan.startDate}`);
    lines.push(`- ID: ${loan.id}`);
    if (loan.payments.length) {
      lines.push('', '### Payments');
      for (const p of loan.payments) lines.push(`- ${p.date} ${formatAmount(p.amount)}${p.note ? `: ${oneLine(p.note)}` : ''} 🆔 ${p.id}`);
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

const FIELD_RE = /^[-*+]\s+([A-Za-z ]+?):\s*(.*)$/;
const PAYMENT_RE = new RegExp(`^[-*+]\\s+(${DATE})\\s+${AMOUNT}(.*)$`, 'u');

interface Draft {
  name: string;
  fields: Map<string, string>;
  charges: LoanCharge[];
  payments: LoanPayment[];
}

export function parseLoans(text: string, fallbackDate: string): Loan[] {
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  for (const raw of splitFrontmatter(text).body.split('\n')) {
    const line = raw.trim();
    const heading = /^##\s+(?!#)(.+)$/.exec(line);
    if (heading) {
      current = { name: heading[1].trim(), fields: new Map(), charges: [], payments: [] };
      drafts.push(current);
      continue;
    }
    if (!current) continue;
    const pay = PAYMENT_RE.exec(line);
    if (pay) {
      const payment = paymentLine(pay[1], pay[2], pay[3], current.payments.length, current.name);
      if (payment) current.payments.push(payment);
      continue;
    }
    const field = FIELD_RE.exec(line);
    if (!field) continue;
    const key = field[1].trim().toLowerCase();
    if (key === 'charge') {
      const charge = chargeLine(field[2]);
      if (charge) current.charges.push(charge);
    } else if (!current.fields.has(key)) {
      current.fields.set(key, field[2].trim());
    }
  }
  const loanIds = new Set<string>();
  const paymentIds = new Set<string>();
  return drafts
    .map((d, i) => toLoan(d, i, fallbackDate))
    .filter((l): l is Loan => l !== null)
    .map((l) => ({ ...l, id: uniqueId(l.id, loanIds), payments: l.payments.map((p) => ({ ...p, id: uniqueId(p.id, paymentIds) })) }));
}

/** "Processing fee 1180" → { label, amount }. A bare amount is just "Charges". */
function chargeLine(text: string): LoanCharge | null {
  const m = new RegExp(`^(.*?)\\s*${AMOUNT}$`, 'u').exec(text.trim());
  if (!m) return null;
  const amount = readAmount(m[2]);
  if (amount === null || amount <= 0) return null;
  return { label: m[1].trim() || 'Charges', amount };
}

function paymentLine(date: string, amountText: string, rest: string, position: number, loanName: string): LoanPayment | null {
  const amount = readAmount(amountText);
  if (amount === null || amount <= 0) return null;
  const state = { text: rest };
  const id = takeField(state, /\s*🆔\s*([\w-]+)/u);
  const note = state.text.replace(/^\s*:\s*/, '').trim();
  const payment: LoanPayment = { id: id ?? handId(position, `${loanName}:${date}:${amount}:${note}`), date, amount };
  if (note) payment.note = note;
  return payment;
}

function toLoan(d: Draft, position: number, fallbackDate: string): Loan | null {
  const f = (key: string) => d.fields.get(key);
  const principal = readAmount((f('borrowed') ?? '').replace(/[₹$€£\s]/g, ''));
  const months = Number.parseInt(f('months') ?? '', 10);
  if (!d.name || principal === null || principal <= 0 || !Number.isInteger(months) || months < 1) return null;

  // "12% reducing", "10.5 flat", "9%".
  const rateMatch = /([\d.]+)\s*%?\s*(reducing|flat)?/i.exec(f('rate') ?? '');
  const rate = rateMatch ? Math.max(0, Number(rateMatch[1]) || 0) : 0;
  const interestType: InterestType = rateMatch?.[2]?.toLowerCase() === 'flat' ? 'flat' : 'reducing';
  const date = (key: string) => new RegExp(`^${DATE}$`).exec(f(key) ?? '')?.[0];
  const startDate = date('taken on') ?? fallbackDate;
  const emi = readAmount((f('emi') ?? '').replace(/[₹$€£\s]/g, ''));
  const closedDate = date('closed');

  const loan: Loan = {
    id: f('id') || handId(position, `${d.name}:${principal}:${months}`),
    name: d.name,
    principal,
    charges: d.charges,
    rate: Math.round(rate * 100) / 100,
    interestType,
    months,
    startDate,
    firstEmiDate: date('first emi') ?? addMonth(startDate),
    closed: closedDate !== undefined,
    payments: d.payments,
  };
  const lender = f('lender');
  if (lender) loan.lender = lender;
  if (emi !== null && emi > 0) loan.emiOverride = emi;
  const note = f('note');
  if (note) loan.note = note;
  if (closedDate) loan.closedDate = closedDate;
  return loan;
}

/** The same day a month later, kept inside the month (31 Jan → 28 Feb). */
function addMonth(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(y, m + 1, 0).getDate();
  const next = new Date(y, m, Math.min(d, last));
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

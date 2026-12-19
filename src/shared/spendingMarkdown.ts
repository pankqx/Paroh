import { stringify } from 'yaml';
import { formatAmount } from './moneyMarkdown';
import { AMOUNT, DATE, handId, oneLine, readAmount, splitFrontmatter, takeField, uniqueId } from './ledgerMarkdown';
import { PAID_WITH, type PaidWith, type SpendEntry, type SpendingData } from './types/Spending';

/*
 * What you spent, as plain Markdown in the vault (`Spending.md`), one line per spend, newest first:
 *
 *   - 2026-12-19 250 Food: Lunch with Ravi 💳 UPI 🆔 3f2a…
 *   - 2026-12-18 1200 Bills: Phone recharge 🆔 9b1c…
 *
 * The category comes before the first ": " and the note after it. The monthly budget, if set, sits in the
 * frontmatter. A line written by hand (a date, an amount, a category) is read too and gets an id when Paroh saves.
 */

export function serializeSpending(data: SpendingData): string {
  const front: Record<string, unknown> = { schema_version: 1, kind: 'spending' };
  if (data.budget) front.budget = data.budget;
  const lines = [
    `---\n${stringify(front).trimEnd()}\n---\n`,
    '# Spending',
    '',
    '<!-- Paroh keeps this list. One line per spend: date, amount, what it was on, then an optional note after ": ". -->',
    '',
  ];
  for (const e of data.entries) {
    const head = `${e.date} ${formatAmount(e.amount)} ${oneLine(e.category)}${e.note ? `: ${oneLine(e.note)}` : ''}`;
    const fields = [e.paidWith ? `💳 ${e.paidWith}` : '', `🆔 ${e.id}`].filter(Boolean);
    lines.push(`- ${head} ${fields.join(' ')}`);
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// "- 2026-12-19 250 Food", "- ₹1,250 Travel: Bus" (the date may be left out when written by hand).
const LINE_RE = new RegExp(`^[-*+]\\s+(?:(${DATE})\\s+)?${AMOUNT}\\s+(.+)$`, 'u');

export function parseSpending(text: string, fallbackDate: string): SpendingData {
  const { fields, body } = splitFrontmatter(text);
  const entries: SpendEntry[] = [];
  const ids = new Set<string>();
  for (const raw of body.split('\n')) {
    const m = LINE_RE.exec(raw.trim());
    if (!m) continue;
    const amount = readAmount(m[2]);
    if (amount === null || amount <= 0) continue;
    const entry = spendLine(m[1] ?? fallbackDate, amount, m[3], entries.length);
    if (entry) entries.push({ ...entry, id: uniqueId(entry.id, ids) });
  }
  const budget = typeof fields.budget === 'number' && fields.budget > 0 ? Math.round(fields.budget * 100) / 100 : undefined;
  return budget ? { entries, budget } : { entries };
}

function spendLine(date: string, amount: number, rest: string, position: number): SpendEntry | null {
  const state = { text: rest };
  const id = takeField(state, /\s*🆔\s*([\w-]+)/u);
  const paid = takeField(state, /\s*💳\s*(\S+)/u);
  const split = state.text.indexOf(': ');
  const category = (split >= 0 ? state.text.slice(0, split) : state.text).trim();
  const note = split >= 0 ? state.text.slice(split + 2).trim() : '';
  if (!category) return null;
  const entry: SpendEntry = { id: id ?? handId(position, `${date}:${amount}:${category}:${note}`), date, amount, category };
  if (note) entry.note = note;
  const paidWith = paid ? readPaidWith(paid) : undefined;
  if (paidWith) entry.paidWith = paidWith;
  return entry;
}

/** "upi" → "UPI"; a word Paroh doesn't know counts as "Other". */
function readPaidWith(word: string): PaidWith {
  return PAID_WITH.find((p) => p.toLowerCase() === word.toLowerCase()) ?? 'Other';
}

import { stringify } from 'yaml';
import { uniqueId } from './ledgerMarkdown';
import type { MoneyEntry, MoneyKind } from './types/Money';

/*
 * The money tracker as plain Markdown in the vault (`Money.md`), in the same checklist style as Tasks.md:
 *
 *   - [ ] take 500 from Ravi: Lunch on Friday ➕ 2026-12-19 📅 2026-12-26 🆔 3f2a…
 *   - [x] give 1200 to Merel: Concert tickets ➕ 2026-12-10 ✅ 2026-12-15 🆔 9b1c…
 *
 * "take" is money someone owes you, "give" is money you owe. The tick means settled. A line written by hand,
 * without an id, gets one the next time Paroh saves the file. Lines that are not entries are ignored.
 */

const DATE = '\\d{4}-\\d{2}-\\d{2}';

/** One line of a value: line breaks become spaces, so a field never spills into the next line. */
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

/** 1200 → "1200", 12.5 → "12.5", 0.1 + 0.2 → "0.3". */
export function formatAmount(amount: number): string {
  return String(Math.round(amount * 100) / 100);
}

export function serializeMoney(entries: readonly MoneyEntry[]): string {
  const lines = [
    `---\n${stringify({ schema_version: 1, kind: 'money' }).trimEnd()}\n---\n`,
    '# Money',
    '',
    '<!-- Paroh keeps this list. "take" is money someone owes you, "give" is money you owe. Tick a line when it is settled. -->',
    '',
  ];
  for (const e of entries) {
    const head = `${e.kind} ${formatAmount(e.amount)} ${e.kind === 'take' ? 'from' : 'to'} ${oneLine(e.person)}${e.note ? `: ${oneLine(e.note)}` : ''}`;
    const fields = [`➕ ${e.date}`, e.dueDate ? `📅 ${e.dueDate}` : '', e.settled && e.settledDate ? `✅ ${e.settledDate}` : '', `🆔 ${e.id}`].filter(Boolean);
    lines.push(`- [${e.settled ? 'x' : ' '}] ${head} ${fields.join(' ')}`);
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// "take 500 from Ravi", "give ₹1,200.50 to Merel" (a sign and commas are allowed when written by hand).
const ENTRY_RE = /^[-*+] \[([ xX])\] (take|give) [₹$€£]?\s?([\d,]*\.?\d+) (?:from|to) (.+)$/i;

export function parseMoney(text: string, fallbackDate: string): MoneyEntry[] {
  const entries: MoneyEntry[] = [];
  const ids = new Set<string>();
  for (const raw of body(text).split('\n')) {
    const m = ENTRY_RE.exec(raw.trim());
    if (!m) continue;
    const amount = Number(m[3].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const entry = entryLine(m[1] !== ' ', m[2].toLowerCase() as MoneyKind, Math.round(amount * 100) / 100, m[4], fallbackDate, entries);
    if (entry) entries.push({ ...entry, id: uniqueId(entry.id, ids) });
  }
  return entries;
}

function entryLine(settled: boolean, kind: MoneyKind, amount: number, rest: string, fallbackDate: string, earlier: MoneyEntry[]): MoneyEntry | null {
  let text = rest;
  const take = (re: RegExp): string | undefined => {
    const m = re.exec(text);
    if (!m) return undefined;
    text = text.slice(0, m.index) + text.slice(m.index + m[0].length);
    return m[1];
  };
  const id = take(/\s*🆔\s*([\w-]+)/u);
  const settledDate = take(new RegExp(`\\s*✅\\s*(${DATE})`, 'u'));
  const due = take(new RegExp(`\\s*📅\\s*(${DATE})`, 'u'));
  const date = take(new RegExp(`\\s*➕\\s*(${DATE})`, 'u'));
  // The person comes first; anything after the first ": " is the note.
  const split = text.indexOf(': ');
  const person = (split >= 0 ? text.slice(0, split) : text).trim();
  const note = split >= 0 ? text.slice(split + 2).trim() : '';
  if (!person) return null;
  const entry: MoneyEntry = { id: id ?? handId(`${kind}:${amount}:${person}:${note}`, earlier), kind, person, amount, date: date ?? fallbackDate, settled };
  if (note) entry.note = note;
  if (due) entry.dueDate = due;
  if (settled) entry.settledDate = settledDate ?? fallbackDate;
  return entry;
}

/** The text after the frontmatter, if there is any; a file without one is read whole. */
function body(text: string): string {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

/** A stable id for a line typed by hand: the same line in the same place gets the same id until Paroh saves one. */
function handId(text: string, earlier: MoneyEntry[]): string {
  let h = 0;
  for (const ch of `${earlier.length}:${text}`) h = (Math.imul(h, 31) + ch.codePointAt(0)!) | 0;
  return `md-${(h >>> 0).toString(36)}`;
}

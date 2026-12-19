import { parse } from 'yaml';

/* Small pieces shared by Spending.md and Loans.md, written in the same hand as Money.md. */

export const DATE = '\\d{4}-\\d{2}-\\d{2}';

/** "₹1,250.50", "1250", ".5": an amount as written by hand, with an optional sign and commas. */
export const AMOUNT = '[₹$€£]?\\s?([\\d,]*\\.?\\d+)';

/** One line of a value: line breaks become spaces, so a field never spills into the next line. */
export const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

/** "1,250" → 1250, rounded to paise. Null when it is not a real number. */
export function readAmount(text: string): number | null {
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Splits off the frontmatter. A file without one, or with one that isn't valid YAML, is read whole with no fields. */
export function splitFrontmatter(text: string): { fields: Record<string, unknown>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { fields: {}, body: text };
  try {
    const fields = parse(m[1]) as unknown;
    return { fields: fields && typeof fields === 'object' ? (fields as Record<string, unknown>) : {}, body: text.slice(m[0].length) };
  } catch {
    return { fields: {}, body: text.slice(m[0].length) };
  }
}

/** A stable id for a line typed by hand: the same line in the same place gets the same id until Paroh saves one. */
export function handId(position: number, text: string): string {
  let h = 0;
  for (const ch of `${position}:${text}`) h = (Math.imul(h, 31) + ch.codePointAt(0)!) | 0;
  return `md-${(h >>> 0).toString(36)}`;
}

/**
 * The id itself, or the id with "-2", "-3"… when an earlier line already has it. A line copied by hand keeps its
 * 🆔, and two entries with one id would be edited and deleted together.
 */
export function uniqueId(id: string, taken: Set<string>): string {
  let next = id;
  for (let n = 2; taken.has(next); n++) next = `${id}-${n}`;
  taken.add(next);
  return next;
}

/** Takes the first match of `re` out of `text` and returns its first group. */
export function takeField(state: { text: string }, re: RegExp): string | undefined {
  const m = re.exec(state.text);
  if (!m) return undefined;
  state.text = state.text.slice(0, m.index) + state.text.slice(m.index + m[0].length);
  return m[1];
}

/*
 * Fuzzy matching for the quick switcher (Ctrl+O), like Obsidian's: the letters you type must appear in
 * the title in order, not side by side. Matches at the start of a word and runs of letters score higher,
 * so "cn" finds "Class notes" before "Picnic". Pure: no React, no I/O.
 */

/** A score for how well `query` matches `text`, or null when it doesn't. Higher is better. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = text.toLowerCase();
  // A plain substring is always the best kind of match.
  const at = t.indexOf(q);
  if (at >= 0) return 1000 - at + (at === 0 || /\W/.test(t[at - 1] ?? '') ? 200 : 0) - t.length / 100;
  let score = 0;
  let from = 0;
  let prev = -2;
  for (const ch of q) {
    if (ch === ' ') continue;
    const i = t.indexOf(ch, from);
    if (i < 0) return null;
    const wordStart = i === 0 || /[\s\-_/.,]/.test(t[i - 1]);
    score += 10 + (i === prev + 1 ? 15 : 0) + (wordStart ? 20 : 0) - Math.min(i - from, 10);
    prev = i;
    from = i + 1;
  }
  return score - t.length / 100;
}

/** The items whose label matches, best first; the rest are dropped. With no query, the list as given. */
export function fuzzyFilter<T>(query: string, items: readonly T[], label: (item: T) => string): T[] {
  if (!query.trim()) return [...items];
  return items
    .map((item, i) => ({ item, i, s: fuzzyScore(query, label(item)) }))
    .filter((x): x is { item: T; i: number; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.item);
}

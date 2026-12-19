import { describe, expect, it } from 'vitest';
import { EVERYDAY_WORDS, GENZ_WORDS, dayNumber, pickIndex, wordsFor } from '../../../src/renderer/domain/dailyWords';

describe('daily English words', () => {
  it('has a big enough list, each word once, with a meaning and two examples', () => {
    expect(EVERYDAY_WORDS.length).toBeGreaterThanOrEqual(120);
    expect(GENZ_WORDS.length).toBeGreaterThanOrEqual(80);
    for (const list of [EVERYDAY_WORDS, GENZ_WORDS]) {
      const names = list.map((w) => w.word.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
      for (const w of list) {
        expect(w.meaning.trim()).not.toBe('');
        expect(w.examples).toHaveLength(2);
        expect(w.examples.every((e) => e.trim().length > 0)).toBe(true);
      }
    }
  });

  it('picks the same words for the same date, every time', () => {
    expect(wordsFor('2026-12-19')).toEqual(wordsFor('2026-12-19'));
    expect(wordsFor('2026-12-19').everyday.word).not.toBe(wordsFor('2026-12-20').everyday.word);
    expect(dayNumber('1970-01-02')).toBe(1);
    expect(dayNumber('2026-03-30') - dayNumber('2026-03-28')).toBe(2);
  });

  it('shows every word once before any word comes back', () => {
    for (const [list, salt] of [
      [EVERYDAY_WORDS, 1],
      [GENZ_WORDS, 2],
    ] as const) {
      const n = list.length;
      // One round is n days in a row, and each of them gets a different word.
      const start = dayNumber('2026-12-19');
      const firstRoundStart = Math.floor(start / n) * n;
      const seen = new Set<number>();
      for (let d = firstRoundStart; d < firstRoundStart + n; d++) seen.add(pickIndex(n, d, salt));
      expect(seen.size).toBe(n);
      // From one round into the next, the same word never shows two days running.
      for (let d = start; d < start + 3 * n; d++) expect(pickIndex(n, d, salt)).not.toBe(pickIndex(n, d + 1, salt));
    }
  });
});

import { describe, expect, it } from 'vitest';
import { fuzzyFilter, fuzzyScore } from '../../../src/renderer/domain/fuzzy';

describe('quick switcher matching', () => {
  it('finds letters in order, not only side by side', () => {
    expect(fuzzyScore('cnp', 'Class notes, the Paroh way')).not.toBeNull();
    expect(fuzzyScore('pnc', 'Class notes')).toBeNull();
  });

  it('puts whole words and word starts first', () => {
    const titles = ['Picnic plans', 'Class notes', 'Notes on cooking'];
    expect(fuzzyFilter('clnot', titles, (t) => t)[0]).toBe('Class notes');
    expect(fuzzyFilter('notes', titles, (t) => t)).toEqual(['Notes on cooking', 'Class notes']);
  });

  it('keeps the order as given when nothing is typed', () => {
    expect(fuzzyFilter('', ['b', 'a'], (t) => t)).toEqual(['b', 'a']);
  });
});

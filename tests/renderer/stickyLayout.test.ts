import { describe, expect, it } from 'vitest';
import { STICKY_TINTS, layoutStickies } from '../../src/renderer/features/home/stickyLayout';

describe('floating notes layout', () => {
  it('gives the same notes for the same seed, so Home does not jump about', () => {
    expect(layoutStickies(26, 6, 23)).toEqual(layoutStickies(26, 6, 23));
    expect(layoutStickies(26, 6, 23)).not.toEqual(layoutStickies(26, 6, 24));
  });

  it('keeps every note on the field, with a known tint and a negative start', () => {
    const notes = layoutStickies(40, 6, 5);
    expect(notes).toHaveLength(40);
    for (const n of notes) {
      expect(n.x).toBeGreaterThanOrEqual(1);
      expect(n.x).toBeLessThanOrEqual(97);
      expect(n.y).toBeGreaterThanOrEqual(1);
      expect(n.y).toBeLessThanOrEqual(96);
      expect(STICKY_TINTS).toContain(n.tint);
      expect(n.delay).toBeLessThanOrEqual(0);
      expect(n.size).toBeGreaterThan(20);
      // Far notes are blurred, so they never get a shine.
      if (n.depth === 0) expect(n.sheen).toBe(false);
    }
  });

  it('spreads the notes over the whole field rather than bunching them', () => {
    const notes = layoutStickies(24, 6, 11);
    const top = notes.filter((n) => n.y < 50).length;
    const left = notes.filter((n) => n.x < 50).length;
    expect(top).toBeGreaterThan(6);
    expect(top).toBeLessThan(18);
    expect(left).toBeGreaterThan(6);
    expect(left).toBeLessThan(18);
  });
});

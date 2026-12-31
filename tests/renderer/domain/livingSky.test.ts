import { describe, expect, it } from 'vitest';
import { countWords, joinDraft, lineFor, pickSky, reelOffset, skyLine, skyWarmth, SKY_SCENES } from '../../../src/renderer/domain/livingSky';

describe('pickSky', () => {
  it('gives every scene for some roll', () => {
    const seen = new Set([0, 0.26, 0.51, 0.76].map((r) => pickSky(r, false).scene));
    expect(seen.size).toBe(SKY_SCENES.length);
  });

  it('never repeats the last visit’s scene or palette', () => {
    for (let i = 0; i < 50; i++) {
      const roll = i / 50;
      const first = pickSky(roll, false);
      const next = pickSky(roll, false, first);
      expect(next.scene).not.toBe(first.scene);
      expect(next.paletteIndex).not.toBe(first.paletteIndex);
    }
  });

  it('uses dawn colours on the light palettes', () => {
    expect(pickSky(0.3, true).palette).not.toEqual(pickSky(0.3, false).palette);
  });

  it('copes with rolls at the edges', () => {
    expect(() => pickSky(1, false)).not.toThrow();
    expect(() => pickSky(-1, true)).not.toThrow();
  });
});

describe('the sky and the words', () => {
  it('counts words', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  one two\nthree  ')).toBe(3);
  });

  it('warms from 0 to 1 and says what it is doing', () => {
    expect(skyWarmth(0)).toBe(0);
    expect(skyWarmth(60)).toBe(0.5);
    expect(skyWarmth(500)).toBe(1);
    expect(skyLine(0)).toMatch(/waiting/);
    expect(skyLine(10)).toMatch(/listening/);
    expect(skyLine(200)).toMatch(/lit up/);
  });
});

describe('joinDraft', () => {
  it('adds the new words after what was there, never in place of it', () => {
    expect(joinDraft('Morning walk.\n', 'Evening thoughts')).toBe('Morning walk.\n\nEvening thoughts\n');
  });
  it('starts a new page when there was nothing', () => {
    expect(joinDraft('', 'First line')).toBe('First line\n');
  });
  it('leaves the page alone when nothing was typed', () => {
    expect(joinDraft('Kept as it was  ', '   ')).toBe('Kept as it was  ');
  });
});

describe('lineFor and reelOffset', () => {
  it('keeps one line all day', () => {
    expect(lineFor('2026-12-31')).toEqual(lineFor('2026-12-31'));
  });
  it('loops the reel the short way round', () => {
    expect(reelOffset(0, 0, 9)).toBe(0);
    expect(reelOffset(1, 0, 9)).toBe(1);
    expect(reelOffset(8, 0, 9)).toBe(-1);
    expect(reelOffset(3, 7, 9)).toBe(-4);
  });
});

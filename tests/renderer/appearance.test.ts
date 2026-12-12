// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { applyAppearance, readPalette, readTypeStyle, setPalette, setTypeStyle } from '../../src/renderer/app/theme';

afterEach(() => localStorage.clear());

describe('appearance: palettes and type styles', () => {
  it('opens in Forest and Calm the first time', () => {
    expect(readPalette()).toBe('forest');
    expect(readTypeStyle()).toBe('calm');
    applyAppearance();
    expect(document.documentElement.dataset.palette).toBe('forest');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.type).toBe('calm');
  });

  it('moves Paroh 1 users over: Ivory (light) becomes Sage, Midnight (dark) becomes Forest', () => {
    localStorage.setItem('paroh.theme', 'light');
    expect(readPalette()).toBe('sage');
    localStorage.setItem('paroh.theme', 'dark');
    expect(readPalette()).toBe('forest');
  });

  it('saves a choice, applies it, and forgets the old setting', () => {
    localStorage.setItem('paroh.theme', 'light');
    setPalette('dusk');
    setTypeStyle('warm');
    expect(readPalette()).toBe('dusk');
    expect(localStorage.getItem('paroh.theme')).toBeNull();
    expect(document.documentElement.dataset.palette).toBe('dusk');
    expect(document.documentElement.dataset.type).toBe('warm');
    setPalette('sage');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('ignores a saved value it does not know', () => {
    localStorage.setItem('paroh.palette', 'neon');
    localStorage.setItem('paroh.type', 'comic');
    expect(readPalette()).toBe('forest');
    expect(readTypeStyle()).toBe('calm');
  });
});

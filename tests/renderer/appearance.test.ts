// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { applyAppearance, readPalette, readTypeStyle, setPalette, setTypeStyle } from '../../src/renderer/app/theme';

afterEach(() => localStorage.clear());

describe('appearance: palettes and type styles', () => {
  it('opens in Paper and Book, a light look, the first time', () => {
    expect(readPalette()).toBe('paper');
    expect(readTypeStyle()).toBe('book');
    applyAppearance();
    expect(document.documentElement.dataset.palette).toBe('paper');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.type).toBe('book');
  });

  it('moves an older Paroh to Paper once, then keeps what is picked', () => {
    localStorage.setItem('paroh.palette', 'forest');
    localStorage.setItem('paroh.type', 'calm');
    localStorage.setItem('paroh.theme', 'dark');
    expect(readPalette()).toBe('paper');
    expect(readTypeStyle()).toBe('book');
    expect(localStorage.getItem('paroh.theme')).toBeNull();
    setPalette('forest');
    expect(readPalette()).toBe('forest');
  });

  it('keeps every older palette, and saves and applies a choice', () => {
    setPalette('dusk');
    setTypeStyle('warm');
    expect(readPalette()).toBe('dusk');
    expect(document.documentElement.dataset.palette).toBe('dusk');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.type).toBe('warm');
    setPalette('snow');
    expect(document.documentElement.dataset.theme).toBe('light');
    setPalette('night');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('ignores a saved value it does not know', () => {
    readPalette();
    localStorage.setItem('paroh.palette', 'neon');
    localStorage.setItem('paroh.type', 'comic');
    expect(readPalette()).toBe('paper');
    expect(readTypeStyle()).toBe('book');
  });
});

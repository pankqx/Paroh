// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { currentKeymap, isShortcut, resetAllShortcuts, resetShortcut, setShortcut, shortcutFor, withKeys } from '../../src/renderer/app/keymap';
import { panelShortcut } from '../../src/renderer/app/panels';

const key = (k: Partial<KeyboardEvent>) => ({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, code: '', key: '', ...k });

describe('keymap: shortcuts the person changed', () => {
  afterEach(() => localStorage.clear());

  it('uses new keys at once, everywhere', () => {
    expect(isShortcut(key({ ctrlKey: true, code: 'KeyJ' }), 'panelBottom')).toBe(true);
    setShortcut('panelBottom', 'Ctrl+Shift+J');
    expect(isShortcut(key({ ctrlKey: true, code: 'KeyJ' }), 'panelBottom')).toBe(false);
    expect(panelShortcut(key({ ctrlKey: true, shiftKey: true, code: 'KeyJ' }))).toBe('bottom');
    expect(withKeys('Fold', 'panelBottom')).toBe('Fold (Ctrl+Shift+J)');
  });

  it('can take a shortcut away and put it back', () => {
    setShortcut('palette', null);
    expect(shortcutFor(key({ ctrlKey: true, code: 'KeyK' }))).toBeNull();
    expect(withKeys('Search', 'palette')).toBe('Search');
    resetShortcut('palette');
    expect(shortcutFor(key({ ctrlKey: true, code: 'KeyK' }))).toBe('palette');
  });

  it('stores only what differs from the defaults, and Reset all clears it', () => {
    setShortcut('focus', 'Ctrl+.');
    expect(localStorage.getItem('paroh.keymap')).toBeNull();
    setShortcut('goAudio', 'Ctrl+0');
    expect(JSON.parse(localStorage.getItem('paroh.keymap')!)).toEqual({ goAudio: 'Ctrl+0' });
    resetAllShortcuts();
    expect(currentKeymap().goAudio).toBeNull();
  });

  it('ignores a broken saved keymap', () => {
    localStorage.setItem('paroh.keymap', '{not json');
    expect(currentKeymap().palette).toBe('Ctrl+K');
  });
});

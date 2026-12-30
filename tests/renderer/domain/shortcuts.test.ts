import { describe, expect, it } from 'vitest';
import { actionForCombo, comboFromEvent, comboProblem, findConflicts, normalizeCombo, resolveKeymap, SHORTCUT_ACTIONS, shortcutAction } from '../../../src/renderer/domain/shortcuts';

const key = (k: Partial<KeyboardEvent>) => ({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, code: '', key: '', ...k });

describe('keyboard shortcuts', () => {
  it('reads a key press by position, in one order', () => {
    expect(comboFromEvent(key({ ctrlKey: true, shiftKey: true, code: 'Backslash', key: '|' }))).toBe('Ctrl+Shift+\\');
    expect(comboFromEvent(key({ metaKey: true, code: 'KeyK', key: 'k' }))).toBe('Ctrl+K');
    expect(comboFromEvent(key({ altKey: true, code: 'ArrowLeft', key: 'ArrowLeft' }))).toBe('Alt+Left');
    expect(comboFromEvent(key({ ctrlKey: true, code: 'Digit4', key: '4' }))).toBe('Ctrl+4');
    expect(comboFromEvent(key({ ctrlKey: true, code: 'Slash', key: '/' }))).toBe('Ctrl+/');
    expect(comboFromEvent(key({ code: 'F5', key: 'F5' }))).toBe('F5');
    // A lone modifier is not a combo yet.
    expect(comboFromEvent(key({ ctrlKey: true, code: 'ControlLeft', key: 'Control' }))).toBeNull();
  });

  it('tidies combos typed by hand or saved by an older Paroh', () => {
    expect(normalizeCombo('shift+ctrl+r')).toBe('Ctrl+Shift+R');
    expect(normalizeCombo('Cmd+K')).toBe('Ctrl+K');
    expect(normalizeCombo('Ctrl++')).toBe('Ctrl++');
    expect(normalizeCombo('Hyper+K')).toBeNull();
  });

  it('starts with the shortcuts Paroh always had, each used once', () => {
    const map = resolveKeymap({});
    expect(map.palette).toBe('Ctrl+K');
    expect(map.panelLeft).toBe('Ctrl+\\');
    expect(map.panelBottom).toBe('Ctrl+J');
    expect(map.focus).toBe('Ctrl+.');
    expect(map.record).toBe('Ctrl+Shift+R');
    expect(findConflicts(map).size).toBe(0);
    expect(new Set(SHORTCUT_ACTIONS.map((a) => a.id)).size).toBe(SHORTCUT_ACTIONS.length);
  });

  it('puts the person’s changes on top and finds clashes', () => {
    const map = resolveKeymap({ focus: 'Ctrl+J', goAudio: 'Ctrl+0', palette: null });
    expect(map.palette).toBeNull();
    expect(map.goAudio).toBe('Ctrl+0');
    expect(findConflicts(map).get('Ctrl+J')).toEqual(['panelBottom', 'focus']);
    expect(actionForCombo(map, 'Ctrl+J')).toBe('panelBottom');
    expect(actionForCombo(map, 'Ctrl+K')).toBeNull();
  });

  it('refuses keys that belong to typing or the editors', () => {
    expect(comboProblem(shortcutAction('palette'), 'Ctrl+C')).toMatch(/copy/);
    expect(comboProblem(shortcutAction('palette'), 'K')).toMatch(/Ctrl or Alt/);
    expect(comboProblem(shortcutAction('palette'), 'Shift+K')).toMatch(/Ctrl or Alt/);
    expect(comboProblem(shortcutAction('newTask'), 'N')).toBeNull();
    expect(comboProblem(shortcutAction('newTask'), 'Enter')).toMatch(/typing/);
    expect(comboProblem(shortcutAction('palette'), 'F2')).toBeNull();
    expect(comboProblem(shortcutAction('palette'), 'Ctrl+Shift+P')).toBeNull();
  });
});

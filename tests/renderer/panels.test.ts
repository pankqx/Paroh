// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { PANELS, panelOpen, panelShortcut, screenOf, setPanel, togglePanel } from '../../src/renderer/app/panels';

const key = (k: Partial<KeyboardEvent>) => ({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, code: '', key: '', ...k });

describe('panels: every side panel can be hidden', () => {
  afterEach(() => localStorage.clear());

  it('reads the shortcuts like a code editor, by key position', () => {
    expect(panelShortcut(key({ ctrlKey: true, code: 'Backslash', key: '\\' }))).toBe('left');
    expect(panelShortcut(key({ ctrlKey: true, shiftKey: true, code: 'Backslash', key: '|' }))).toBe('right');
    expect(panelShortcut(key({ ctrlKey: true, altKey: true, code: 'Backslash' }))).toBe('nav');
    expect(panelShortcut(key({ ctrlKey: true, code: 'KeyJ', key: 'j' }))).toBe('bottom');
    expect(panelShortcut(key({ ctrlKey: true, code: 'Period', key: '.' }))).toBe('focus');
    expect(panelShortcut(key({ metaKey: true, code: 'Period', key: '.' }))).toBe('focus');
    // Plain typing and Ctrl+B (bold) are left alone.
    expect(panelShortcut(key({ code: 'Backslash', key: '\\' }))).toBeNull();
    expect(panelShortcut(key({ ctrlKey: true, code: 'KeyB', key: 'b' }))).toBeNull();
  });

  it('knows which screens have panels', () => {
    expect(screenOf({ name: 'notepad' })).toBe('notes');
    expect(screenOf({ name: 'pages', id: 'p' })).toBe('pages');
    expect(screenOf({ name: 'planner' })).toBe('calendar');
    expect(screenOf({ name: 'canvas' })).toBeNull();
    expect(PANELS.notes.bottom?.label).toBe('dictation bar');
    expect(PANELS.calendar.bottom).toBeUndefined();
  });

  it('remembers each panel on its own, and notes and pages share the list', () => {
    expect(panelOpen('notes', 'left')).toBe(true);
    togglePanel('notes', 'left');
    expect(panelOpen('notes', 'left')).toBe(false);
    expect(panelOpen('pages', 'left')).toBe(false);
    expect(panelOpen('notes', 'right')).toBe(true);
    setPanel('calendar', 'left', false);
    expect(panelOpen('calendar', 'left')).toBe(false);
    expect(panelOpen('calendar', 'right')).toBe(true);
    // A panel a screen does not have is never open.
    expect(panelOpen('calendar', 'bottom')).toBe(false);
  });
});

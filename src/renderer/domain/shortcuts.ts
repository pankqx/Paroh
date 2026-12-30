/*
 * Keyboard shortcuts as plain data: which actions Paroh has, the keys each one starts with, and how a
 * key press turns into a combo such as "Ctrl+Shift+\". Pure: no React, no storage. The keymap the person
 * changed lives in `app/keymap.ts`; Settings → Keyboard shortcuts edits it.
 *
 * Keys are read by position (`KeyboardEvent.code`), like a code editor, so Ctrl+\ works on keyboards where
 * \ needs another key. Cmd on a Mac counts as Ctrl, as it always has in Paroh.
 */

export type ShortcutGroup = 'general' | 'go' | 'notes' | 'layout' | 'write';

export const SHORTCUT_GROUPS: readonly { id: ShortcutGroup; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'go', label: 'Go to' },
  { id: 'notes', label: 'Notes and pages' },
  { id: 'layout', label: 'Panels and layout' },
  { id: 'write', label: 'Writing and recording' },
];

export type ShortcutId =
  | 'palette'
  | 'shortcuts'
  | 'settings'
  | 'quickNote'
  | 'back'
  | 'forward'
  | 'goHome'
  | 'goToday'
  | 'goJournal'
  | 'goNotes'
  | 'goCalendar'
  | 'goTasks'
  | 'goHabits'
  | 'goMoney'
  | 'goAudio'
  | 'goLookback'
  | 'quickSwitcher'
  | 'newNote'
  | 'closeTab'
  | 'nextTab'
  | 'prevTab'
  | 'toggleSource'
  | 'notesGraph'
  | 'panelLeft'
  | 'panelRight'
  | 'panelBottom'
  | 'nav'
  | 'focus'
  | 'save'
  | 'record'
  | 'newTask';

export interface ShortcutAction {
  id: ShortcutId;
  label: string;
  group: ShortcutGroup;
  /** The keys a fresh install uses; null for none. */
  fallback: string | null;
  /** Where it works, when that is not everywhere. */
  where?: string;
  /** A single key with no Ctrl or Alt is allowed (it is ignored while you type). */
  plainKeyOk?: boolean;
}

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  { id: 'palette', label: 'Search or jump to anything', group: 'general', fallback: 'Ctrl+K' },
  { id: 'shortcuts', label: 'Show keyboard shortcuts', group: 'general', fallback: 'Ctrl+/' },
  { id: 'settings', label: 'Open Settings', group: 'general', fallback: 'Ctrl+,' },
  { id: 'quickNote', label: 'Floating quick note', group: 'general', fallback: 'Ctrl+Alt+N', where: 'Inside Paroh. The system-wide Ctrl+Alt+N stays as it is.' },
  { id: 'back', label: 'Back', group: 'general', fallback: 'Alt+Left' },
  { id: 'forward', label: 'Forward', group: 'general', fallback: 'Alt+Right' },

  { id: 'goHome', label: 'Home', group: 'go', fallback: 'Ctrl+1' },
  { id: 'goToday', label: 'Today', group: 'go', fallback: 'Ctrl+2' },
  { id: 'goJournal', label: 'Journal', group: 'go', fallback: 'Ctrl+3' },
  { id: 'goNotes', label: 'Notes', group: 'go', fallback: 'Ctrl+4' },
  { id: 'goCalendar', label: 'Calendar', group: 'go', fallback: 'Ctrl+5' },
  { id: 'goTasks', label: 'Tasks', group: 'go', fallback: 'Ctrl+6' },
  { id: 'goHabits', label: 'Habits', group: 'go', fallback: 'Ctrl+7' },
  { id: 'goMoney', label: 'Money', group: 'go', fallback: 'Ctrl+8' },
  { id: 'goAudio', label: 'Audio logs', group: 'go', fallback: null },
  { id: 'goLookback', label: 'Look back', group: 'go', fallback: 'Ctrl+9' },

  { id: 'quickSwitcher', label: 'Open a note or page by name', group: 'notes', fallback: 'Ctrl+O' },
  { id: 'newNote', label: 'New note', group: 'notes', fallback: 'Ctrl+N' },
  { id: 'closeTab', label: 'Close the tab', group: 'notes', fallback: 'Ctrl+W', where: 'Notes' },
  { id: 'nextTab', label: 'Next tab', group: 'notes', fallback: 'Ctrl+Tab', where: 'Notes' },
  { id: 'prevTab', label: 'Previous tab', group: 'notes', fallback: 'Ctrl+Shift+Tab', where: 'Notes' },
  { id: 'toggleSource', label: 'Switch between Live and Source', group: 'notes', fallback: 'Ctrl+E', where: 'Notes' },
  { id: 'notesGraph', label: 'Open the graph', group: 'notes', fallback: 'Ctrl+G', where: 'Notes' },

  { id: 'panelLeft', label: 'Show or hide the left panel', group: 'layout', fallback: 'Ctrl+\\', where: 'The menu on screens with no left panel' },
  { id: 'panelRight', label: 'Show or hide the right panel', group: 'layout', fallback: 'Ctrl+Shift+\\' },
  { id: 'panelBottom', label: 'Fold or open the dictation bar', group: 'layout', fallback: 'Ctrl+J', where: 'Notes' },
  { id: 'nav', label: 'Show or hide the menu', group: 'layout', fallback: 'Ctrl+Alt+\\' },
  { id: 'focus', label: 'Focus mode', group: 'layout', fallback: 'Ctrl+.' },

  { id: 'save', label: 'Save the entry now', group: 'write', fallback: 'Ctrl+S', where: 'Journal entry' },
  { id: 'record', label: 'Start or stop an audio log', group: 'write', fallback: 'Ctrl+Shift+R' },
  { id: 'newTask', label: 'Type a new task', group: 'write', fallback: 'N', where: 'Tasks, when you are not typing', plainKeyOk: true },
];

/** Keys that stay as they are: listed in the cheat sheet, but not changeable. */
export const FIXED_SHORTCUTS: readonly { keys: string; label: string; where: string }[] = [
  { keys: 'Ctrl+Z', label: 'Undo', where: 'Everywhere you write' },
  { keys: 'Ctrl+Shift+Z', label: 'Redo (Ctrl+Y works too)', where: 'Everywhere you write' },
  { keys: 'Ctrl+B', label: 'Bold', where: 'Journal and pages' },
  { keys: 'Ctrl+I', label: 'Italic', where: 'Journal and pages' },
  { keys: 'Ctrl+U', label: 'Underline', where: 'Journal and pages' },
  { keys: 'Ctrl+Enter', label: 'Tick or untick a to-do line', where: 'Notes' },
  { keys: 'Esc', label: 'Stop dictation, close a menu or dialog', where: 'Everywhere' },
  { keys: 'Ctrl+Alt+N', label: 'Floating quick note, from any app', where: 'Ubuntu and Windows, system-wide' },
  { keys: 'Ctrl+Enter', label: 'Save and close the quick note', where: 'Quick note window' },
  { keys: 'Middle click', label: 'Close a tab', where: 'Notes tabs' },
];

/** Combos the system or the editors already own; Paroh refuses to take them. */
const RESERVED: Record<string, string> = {
  'Ctrl+C': 'copy',
  'Ctrl+V': 'paste',
  'Ctrl+X': 'cut',
  'Ctrl+A': 'select all',
  'Ctrl+Z': 'undo',
  'Ctrl+Y': 'redo',
  'Ctrl+Shift+Z': 'redo',
  'Ctrl+B': 'bold',
  'Ctrl+I': 'italic',
  'Ctrl+U': 'underline',
  'Ctrl+Q': 'quit',
  'Ctrl+Alt+T': "Ubuntu's terminal",
  'Ctrl+Alt+Delete': 'the system',
  'Ctrl+Alt+L': "Ubuntu's lock screen",
  'Alt+Tab': 'switching windows',
  'Alt+F4': 'closing the window',
};

/** Keys that can't be a shortcut on their own: they are for moving and typing. */
const BARE_ONLY = new Set(['Escape', 'Enter', 'Tab', 'Space', 'Backspace']);

const MOD_ORDER = ['Ctrl', 'Alt', 'Shift'] as const;

const CODE_NAMES: Record<string, string> = {
  Backslash: '\\',
  IntlBackslash: '\\',
  Slash: '/',
  Period: '.',
  Comma: ',',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  NumpadAdd: '+',
  NumpadSubtract: '-',
  NumpadMultiply: '*',
  NumpadDivide: '/',
  NumpadDecimal: '.',
  NumpadEnter: 'Enter',
  Escape: 'Escape',
  Enter: 'Enter',
  Tab: 'Tab',
  Space: 'Space',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
};

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS', 'Super', 'Hyper', 'CapsLock', 'Fn']);

export type KeyLike = Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'code' | 'key'>;

/** The key itself, by position: "K", "1", "\", "Left", "F5". Null for a lone modifier. */
export function keyName(e: Pick<KeyboardEvent, 'code' | 'key'>): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  const code = e.code ?? '';
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  m = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (m) return m[1];
  if (/^F\d{1,2}$/.test(code)) return code;
  if (CODE_NAMES[code]) return CODE_NAMES[code];
  if (/^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/.test(code)) return null;
  // No position (some test events, virtual keyboards): fall back to the character.
  const k = e.key ?? '';
  if (!k || k === 'Unidentified' || k === 'Dead') return null;
  if (k === ' ') return 'Space';
  if (k === '|') return '\\';
  if (k.startsWith('Arrow')) return k.slice(5);
  return k.length === 1 ? k.toUpperCase() : k;
}

/** The combo a key press makes, such as "Ctrl+Shift+R", or null for a lone Ctrl, Shift or Alt. */
export function comboFromEvent(e: KeyLike): string | null {
  const key = keyName(e);
  if (!key) return null;
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  return [...mods, key].join('+');
}

/** Puts a combo typed by hand or saved by an older Paroh in the one order Paroh compares: Ctrl, Alt, Shift, key. */
export function normalizeCombo(combo: string): string | null {
  const parts = combo
    .split(/\+(?!$)/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const key = parts.pop()!;
  const mods = new Set<string>();
  for (const p of parts) {
    const l = p.toLowerCase();
    if (l === 'ctrl' || l === 'control' || l === 'cmd' || l === 'meta' || l === '⌘') mods.add('Ctrl');
    else if (l === 'alt' || l === 'option') mods.add('Alt');
    else if (l === 'shift') mods.add('Shift');
    else return null;
  }
  const k = key.length === 1 ? key.toUpperCase() : key;
  return [...MOD_ORDER.filter((m) => mods.has(m)), k].join('+');
}

export function hasModifier(combo: string): boolean {
  return /^(Ctrl|Alt)\+/.test(combo) || /\+?F\d{1,2}$/.test(combo.split('+').pop() ?? '');
}

/** Why a combo can't be used for this action, as a sentence, or null when it can. */
export function comboProblem(action: ShortcutAction, combo: string): string | null {
  if (RESERVED[combo]) return `${combo} is kept for ${RESERVED[combo]}.`;
  const key = combo.split('+').pop() ?? '';
  const onlyShift = !/^(Ctrl|Alt)\+/.test(combo);
  if (BARE_ONLY.has(key) && onlyShift) return `${key} on its own is for typing and moving around. Add Ctrl or Alt.`;
  if (!action.plainKeyOk && !hasModifier(combo)) return 'Add Ctrl or Alt, so the shortcut never gets in the way of typing.';
  return null;
}

export type Keymap = Record<ShortcutId, string | null>;

/** The keys each action uses: the defaults, with the person's own changes on top. */
export function resolveKeymap(overrides: Partial<Record<string, string | null>>): Keymap {
  const map = {} as Keymap;
  for (const a of SHORTCUT_ACTIONS) {
    const o = overrides[a.id];
    if (o === null) map[a.id] = null;
    else if (typeof o === 'string') map[a.id] = normalizeCombo(o) ?? a.fallback;
    else map[a.id] = a.fallback;
  }
  return map;
}

/** Actions that share keys, combo by combo. Only combos used more than once are listed. */
export function findConflicts(map: Keymap): Map<string, ShortcutId[]> {
  const by = new Map<string, ShortcutId[]>();
  for (const a of SHORTCUT_ACTIONS) {
    const c = map[a.id];
    if (!c) continue;
    by.set(c, [...(by.get(c) ?? []), a.id]);
  }
  for (const [c, ids] of by) if (ids.length < 2) by.delete(c);
  return by;
}

/** Which action a key press starts, if any. When two share a combo, the first in the list wins. */
export function actionForCombo(map: Keymap, combo: string | null): ShortcutId | null {
  if (!combo) return null;
  for (const a of SHORTCUT_ACTIONS) if (map[a.id] === combo) return a.id;
  return null;
}

export function shortcutAction(id: ShortcutId): ShortcutAction {
  return SHORTCUT_ACTIONS.find((a) => a.id === id)!;
}

/** A combo for showing: "Ctrl+Shift+\" stays, but on a Mac Ctrl reads ⌘. */
export function displayCombo(combo: string | null, mac = false): string {
  if (!combo) return 'None';
  return mac ? combo.replace(/^Ctrl(?=\+)/, '⌘') : combo;
}

/** The parts of a combo, one per key cap: ["Ctrl", "Shift", "\"]. */
export function comboKeys(combo: string): string[] {
  return combo.split(/\+(?!$)/);
}

import type { View } from './App';

/**
 * Where everything lives. The sidebar and the floating menu list the tools in three groups:
 * Write (the journal, notes and pages), Plan (the calendar, tasks, habits) and Remember (voice, look back).
 * Home and Settings belong to none. `side` is the older Mind / Make split, kept for Home's tiles.
 */
export type Side = 'mind' | 'make';
export type Group = 'write' | 'plan' | 'remember';

export const GROUPS: readonly { id: Group; label: string }[] = [
  { id: 'write', label: 'Write' },
  { id: 'plan', label: 'Plan' },
  { id: 'remember', label: 'Remember' },
];
export type ToolId = 'home' | 'today' | 'journal' | 'habits' | 'audio' | 'lookback' | 'notepad' | 'pages' | 'boards' | 'planner' | 'tasks' | 'library' | 'settings';

export interface Tool {
  id: ToolId;
  label: string;
  side: Side | null;
  group: Group | null;
  /** The view the tool opens. */
  open: (today: string) => View;
}

/** A tab inside a tool that groups more than one page (Today, Journal, Look back). */
export interface Section {
  label: string;
  open: (today: string) => View;
  matches: (view: View, today: string) => boolean;
}

export const TOOLS: Tool[] = [
  { id: 'home', label: 'Home', side: null, group: null, open: () => ({ name: 'canvas' }) },
  { id: 'today', label: 'Today', side: 'mind', group: 'write', open: (today) => ({ name: 'editor', date: today }) },
  { id: 'journal', label: 'Journal', side: 'mind', group: 'write', open: () => ({ name: 'timeline' }) },
  { id: 'habits', label: 'Habits', side: 'mind', group: 'plan', open: () => ({ name: 'habits' }) },
  { id: 'audio', label: 'Audio logs', side: 'mind', group: 'remember', open: () => ({ name: 'audio' }) },
  { id: 'lookback', label: 'Look back', side: 'mind', group: 'remember', open: () => ({ name: 'chapters' }) },
  { id: 'notepad', label: 'Notes', side: 'make', group: 'write', open: () => ({ name: 'notepad' }) },
  // Pages live inside Notes now; this stays so Ctrl+K and links can still open them directly.
  { id: 'pages', label: 'Pages', side: 'make', group: null, open: () => ({ name: 'pages' }) },
  { id: 'boards', label: 'Boards', side: 'make', group: 'write', open: () => ({ name: 'boards' }) },
  { id: 'planner', label: 'Calendar', side: 'make', group: 'plan', open: () => ({ name: 'planner' }) },
  { id: 'tasks', label: 'Tasks', side: 'make', group: 'plan', open: () => ({ name: 'todo' }) },
  { id: 'library', label: 'Library', side: 'make', group: 'remember', open: () => ({ name: 'library' }) },
  { id: 'settings', label: 'Settings', side: null, group: null, open: () => ({ name: 'settings' }) },
];

export const SECTIONS: Partial<Record<ToolId, Section[]>> = {
  today: [
    { label: 'Write', open: (today) => ({ name: 'editor', date: today }), matches: (v, today) => v.name === 'editor' && v.date === today },
    { label: 'Healing prompt', open: () => ({ name: 'prompts' }), matches: (v) => v.name === 'prompts' },
  ],
  journal: [
    { label: 'Timeline', open: () => ({ name: 'timeline' }), matches: (v) => v.name === 'timeline' },
    { label: 'Calendar', open: () => ({ name: 'calendar' }), matches: (v) => v.name === 'calendar' },
    { label: 'All entries', open: () => ({ name: 'entries', query: '' }), matches: (v) => v.name === 'entries' },
  ],
  lookback: [
    { label: 'Chapters', open: () => ({ name: 'chapters' }), matches: (v) => v.name === 'chapters' },
    { label: 'Horizons', open: () => ({ name: 'horizons' }), matches: (v) => v.name === 'horizons' },
  ],
};

export function tool(id: ToolId): Tool {
  return TOOLS.find((t) => t.id === id)!;
}

/** Tools still in Labs: hidden from the rail, Home, the dock and Ctrl+K until Labs is switched on in Settings. */
export const LAB_TOOLS: readonly ToolId[] = ['boards', 'library'];
export const isLab = (id: ToolId) => LAB_TOOLS.includes(id);

/** The tools in one group, in the order the sidebar shows them. */
export function toolsIn(group: Group, labs = true): Tool[] {
  const order: ToolId[] = ['today', 'journal', 'notepad', 'pages', 'boards', 'planner', 'tasks', 'habits', 'audio', 'lookback', 'library'];
  return TOOLS.filter((t) => t.group === group && (labs || !isLab(t.id))).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export function toolsOn(side: Side, labs = true): Tool[] {
  return TOOLS.filter((t) => t.side === side && (labs || !isLab(t.id)));
}

/** Which tool a view belongs to, so the rail and the breadcrumb know what is open. */
export function toolOf(view: View, today: string): ToolId {
  switch (view.name) {
    case 'canvas':
      return 'home';
    case 'editor':
      // Today's page belongs to Today; any other day is read from the Journal.
      return view.date === today ? 'today' : 'journal';
    case 'prompts':
      return 'today';
    case 'timeline':
    case 'calendar':
    case 'entries':
      return 'journal';
    case 'habits':
      return 'habits';
    case 'audio':
      return 'audio';
    case 'chapters':
    case 'horizons':
      return 'lookback';
    case 'notepad':
    case 'pages':
      return 'notepad';
    case 'boards':
      return 'boards';
    case 'planner':
      return 'planner';
    case 'library':
      return 'library';
    case 'todo':
      return 'tasks';
    case 'settings':
      return 'settings';
  }
}

export function sideOf(view: View, today: string): Side | null {
  return tool(toolOf(view, today)).side;
}

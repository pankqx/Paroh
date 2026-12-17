import type { View } from './App';

/**
 * Where everything lives. Paroh has two sides: Mind (healing, reflection) and Make (notes, plans, boards).
 * The rail shows one side at a time; Home and Settings belong to neither.
 */
export type Side = 'mind' | 'make';
export type ToolId = 'home' | 'today' | 'journal' | 'habits' | 'audio' | 'lookback' | 'notepad' | 'pages' | 'boards' | 'planner' | 'tasks' | 'library' | 'settings';

export interface Tool {
  id: ToolId;
  label: string;
  side: Side | null;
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
  { id: 'home', label: 'Home', side: null, open: () => ({ name: 'canvas' }) },
  { id: 'today', label: 'Today', side: 'mind', open: (today) => ({ name: 'editor', date: today }) },
  { id: 'journal', label: 'Journal', side: 'mind', open: () => ({ name: 'calendar' }) },
  { id: 'habits', label: 'Habits', side: 'mind', open: () => ({ name: 'habits' }) },
  { id: 'audio', label: 'Audio logs', side: 'mind', open: () => ({ name: 'audio' }) },
  { id: 'lookback', label: 'Look back', side: 'mind', open: () => ({ name: 'chapters' }) },
  { id: 'notepad', label: 'Notepad', side: 'make', open: () => ({ name: 'notepad' }) },
  { id: 'pages', label: 'Pages', side: 'make', open: () => ({ name: 'pages' }) },
  { id: 'boards', label: 'Boards', side: 'make', open: () => ({ name: 'boards' }) },
  { id: 'planner', label: 'Planner', side: 'make', open: () => ({ name: 'planner' }) },
  { id: 'tasks', label: 'Tasks', side: 'make', open: () => ({ name: 'todo' }) },
  { id: 'library', label: 'Library', side: 'make', open: () => ({ name: 'library' }) },
  { id: 'settings', label: 'Settings', side: null, open: () => ({ name: 'settings' }) },
];

export const SECTIONS: Partial<Record<ToolId, Section[]>> = {
  today: [
    { label: 'Write', open: (today) => ({ name: 'editor', date: today }), matches: (v, today) => v.name === 'editor' && v.date === today },
    { label: 'Healing prompt', open: () => ({ name: 'prompts' }), matches: (v) => v.name === 'prompts' },
  ],
  journal: [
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
export const LAB_TOOLS: readonly ToolId[] = ['boards', 'planner', 'library'];
export const isLab = (id: ToolId) => LAB_TOOLS.includes(id);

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
      return 'notepad';
    case 'pages':
      return 'pages';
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

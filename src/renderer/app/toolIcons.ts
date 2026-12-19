import { AudioLines, BookOpen, CalendarRange, FileText, Flame, History, House, LayoutDashboard, Library, ListChecks, NotebookPen, Wallet, Settings2, Sun, type LucideIcon } from 'lucide-react';
import type { ToolId } from './navigation';

/** One icon per tool, shared by the rail, the dock, the command palette and the Home tiles. */
export const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  home: House,
  today: Sun,
  journal: BookOpen,
  habits: Flame,
  audio: AudioLines,
  lookback: History,
  notepad: NotebookPen,
  pages: FileText,
  library: Library,
  boards: LayoutDashboard,
  planner: CalendarRange,
  tasks: ListChecks,
  money: Wallet,
  settings: Settings2,
};

/** The CSS custom property holding a tool's soft tint (tokens.css). */
export function tintVar(id: ToolId): string {
  return `var(--tint-${id === 'settings' ? 'home' : id})`;
}

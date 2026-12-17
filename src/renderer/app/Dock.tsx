import { CalendarRange, LayoutDashboard, ListChecks, Mic, NotebookPen, PenLine, Sparkles, Square, type LucideIcon } from 'lucide-react';
import { openNewNote } from '../features/notepad/newNote';
import type { CSSProperties } from 'react';
import type { Navigate } from './App';
import { useOpenAsk } from '../features/ask/askContext';
import { useRecorder } from './RecorderContext';
import { useLabs } from './devicePrefs';

interface Props {
  today: string;
  onNavigate: Navigate;
}

interface DockAction {
  label: string;
  Icon: LucideIcon;
  tint: string;
  run: () => void;
  primary?: boolean;
}

/** The dock: only ways to start something new. Search and navigation live in the top bar and the rail. */
export function Dock({ today, onNavigate }: Props) {
  const recorder = useRecorder();
  const openAsk = useOpenAsk();
  const labs = useLabs();
  const actions: (DockAction | false)[] = [
    { label: 'Write', Icon: PenLine, tint: 'var(--tint-today)', run: () => onNavigate({ name: 'editor', date: today }) },
    { label: 'Note', Icon: NotebookPen, tint: 'var(--tint-notepad)', run: () => void openNewNote(onNavigate) },
    { label: recorder.recording ? 'Stop' : 'Voice', Icon: recorder.recording ? Square : Mic, tint: 'var(--on-accent)', run: recorder.toggle, primary: true },
    { label: 'Ask AI', Icon: Sparkles, tint: 'var(--tint-lookback)', run: () => openAsk() },
    { label: 'Task', Icon: ListChecks, tint: 'var(--tint-tasks)', run: () => onNavigate({ name: 'todo' }) },
    labs && { label: 'Board', Icon: LayoutDashboard, tint: 'var(--tint-boards)', run: () => onNavigate({ name: 'boards' }) },
    labs && { label: 'Plan', Icon: CalendarRange, tint: 'var(--tint-planner)', run: () => onNavigate({ name: 'planner' }) },
  ];
  return (
    <nav className="dock" aria-label="Create">
      {actions.filter((a): a is DockAction => !!a).map(({ label, Icon, tint, run, primary }) => (
        <button key={label} className={`dock-btn ${primary ? 'primary' : ''}`} style={{ '--tint': tint } as CSSProperties} onClick={run} aria-pressed={primary ? recorder.recording : undefined}>
          <Icon className="dock-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
          <span className="dock-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

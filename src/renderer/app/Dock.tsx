import { CalendarRange, LayoutDashboard, ListChecks, Mic, NotebookPen, PenLine, Sparkles, Square, type LucideIcon } from 'lucide-react';
import { openNewNote } from '../features/notepad/newNote';
import { useEffect, useState, type CSSProperties } from 'react';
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
  const typing = useTyping();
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
    <nav className={`dock ${typing ? 'resting' : ''}`} aria-label="Create">
      {actions.filter((a): a is DockAction => !!a).map(({ label, Icon, tint, run, primary }) => (
        <button key={label} className={`dock-btn ${primary ? 'primary' : ''}`} style={{ '--tint': tint } as CSSProperties} onClick={run} aria-pressed={primary ? recorder.recording : undefined}>
          <Icon className="dock-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
          <span className="dock-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

/**
 * True while you type in a note, an entry or a page: the dock steps aside so it never sits on the words,
 * and comes back as soon as the mouse moves.
 */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    let moved = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text'))) {
        moved = 0;
        setTyping(true);
      }
    };
    const onMove = (e: MouseEvent) => {
      // A few pixels of drift from a resting hand is not a reach for the dock.
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (moved > 24) setTyping(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);
  return typing;
}

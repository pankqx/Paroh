import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { withKeys } from './keymap';
import { Mic, Search, Settings2 } from 'lucide-react';
import type { Navigate, View } from './App';
import { GROUPS, isLab, tool, toolOf, toolsIn, type ToolId } from './navigation';
import { useLabs } from './devicePrefs';
import { TOOL_ICONS, tintVar } from './toolIcons';
import { requestVoiceTyping } from './voiceTyping';
import { hasVoiceTyping } from './shell';
import { useOptionalRecorder } from './RecorderContext';

interface Props {
  today: string;
  onNavigate: Navigate;
  /** Where you are, so the dock can mark it. */
  view?: View;
  /** Opens Ctrl+K. */
  onOpenPalette?: () => void;
}

/**
 * The floating menu, for people who would rather have the whole window for writing: every tool as an
 * icon in one bar at the bottom, then Speak, Search and Settings. Chosen in Settings → Layout in place
 * of the sidebar. It steps aside while you type and comes back when the mouse moves.
 */
export function Dock({ today, onNavigate, view, onOpenPalette }: Props) {
  const labs = useLabs();
  const typing = useTyping();
  const open = view ? toolOf(view, today) : null;
  const go = (id: ToolId) => onNavigate(tool(id).open(today));
  const recorder = useOptionalRecorder();
  // Voice typing is desktop-only; on the phone and the web, Speak records a voice note into Audio logs instead.
  const voiceTyping = hasVoiceTyping() || !recorder;
  const speak = () => {
    if (!voiceTyping) return recorder?.toggle();
    onNavigate({ name: 'editor', date: today });
    requestVoiceTyping();
  };
  const speakTitle = voiceTyping ? 'Speak, and it is written into today’s page' : recorder?.recording ? 'Stop and save the voice note' : 'Record a voice note, saved in Audio logs';
  return (
    <nav className={`dock ${typing ? 'resting' : ''}`} aria-label="Main">
      <DockTool id="home" active={open === 'home'} onClick={() => go('home')} />
      {GROUPS.map((g) => (
        <Fragment key={g.id}>
          <span className="dock-sep" aria-hidden="true" />
          {toolsIn(g.id)
            .filter((t) => labs || !isLab(t.id) || t.id === open)
            .map((t) => (
              <DockTool key={t.id} id={t.id} active={open === t.id} onClick={() => go(t.id)} />
            ))}
        </Fragment>
      ))}
      <span className="dock-sep" aria-hidden="true" />
      <button className="dock-btn primary" onClick={speak} title={speakTitle} aria-pressed={voiceTyping ? undefined : !!recorder?.recording}>
        <Mic className="dock-icon" size={18} strokeWidth={1.9} aria-hidden="true" />
        <span className="dock-label">{!voiceTyping && recorder?.recording ? 'Stop' : 'Speak'}</span>
      </button>
      {onOpenPalette && (
        <button className="dock-btn" onClick={onOpenPalette} aria-label="Search or jump to anything" title={withKeys('Search', 'palette')}>
          <Search className="dock-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      )}
      <button className={`dock-btn ${open === 'settings' ? 'active' : ''}`} onClick={() => go('settings')} aria-label="Settings" aria-current={open === 'settings' ? 'page' : undefined} title="Settings">
        <Settings2 className="dock-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </nav>
  );
}

function DockTool({ id, active, onClick }: { id: ToolId; active: boolean; onClick: () => void }) {
  const Icon = TOOL_ICONS[id];
  const { label } = tool(id);
  return (
    <button className={`dock-btn ${active ? 'active' : ''}`} style={{ '--tint': tintVar(id) } as CSSProperties} onClick={onClick} aria-label={label} aria-current={active ? 'page' : undefined} title={label}>
      <Icon className="dock-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="dock-tip" aria-hidden="true">
        {label}
      </span>
    </button>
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

import { UpdatePill } from './UpdatePill';
import { LocalAiPill } from '../features/ask/LocalAiPill';
import { Menu, NotebookPen, Search, Settings as Gear } from 'lucide-react';
import { motion } from 'motion/react';
import type { Ref } from 'react';
import { BrandMark } from '../components/BrandMark';
import type { Side } from './navigation';

interface Props {
  side: Side;
  crumb: string;
  navOpen: boolean;
  onMenu: () => void;
  onSide: (side: Side) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  /** Opens the Notepad from anywhere. */
  onOpenNotepad: () => void;
  notepadOpen: boolean;
  /** The gear: this room's own settings. Left out on the Settings page itself. */
  onRoomSettings?: () => void;
  roomSettingsOpen: boolean;
  roomLabel: string;
  gearRef: Ref<HTMLButtonElement>;
}

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/** The top bar: the Mind / Make switch, where you are, Search (Ctrl K), the Notepad, and this room's settings. */
export function TopBar({ side, crumb, navOpen, onMenu, onSide, onOpenPalette, onOpenSettings, onOpenNotepad, notepadOpen, onRoomSettings, roomSettingsOpen, roomLabel, gearRef }: Props) {
  return (
    <header className="topbar">
      {/* Only shown on narrow screens, where the rail becomes a drawer. */}
      <button className="menu-btn icon-btn" aria-label="Menu" aria-expanded={navOpen} onClick={onMenu}>
        <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <div className="brand">
        <BrandMark size={28} />
      </div>
      <div className="side-switch" role="radiogroup" aria-label="Side">
        {(['mind', 'make'] as Side[]).map((s) => (
          <button key={s} role="radio" aria-checked={side === s} className={`side-opt ${side === s ? 'on' : ''}`} onClick={() => onSide(s)}>
            {side === s && <motion.span layoutId="side-knob" className="side-knob" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="side-label">{s === 'mind' ? 'Mind' : 'Make'}</span>
          </button>
        ))}
      </div>
      <div className="crumb" aria-live="polite">
        {crumb}
      </div>
      <div className="topbar-actions">
        <UpdatePill onOpen={onOpenSettings} />
        <LocalAiPill />
        <button className="search-box" onClick={onOpenPalette} aria-label="Search or jump to anything" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}>
          <Search size={16} strokeWidth={1.8} aria-hidden="true" />
          <span className="search-placeholder">Search or jump to…</span>
          <kbd className="kbd" aria-hidden="true">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>
        <button className={`top-btn top-notepad ${notepadOpen ? 'on' : ''}`} onClick={onOpenNotepad} aria-label="Notepad" aria-current={notepadOpen ? 'page' : undefined} title="Notepad">
          <NotebookPen size={17} strokeWidth={1.8} aria-hidden="true" />
          <span className="top-btn-label">Notepad</span>
        </button>
        {onRoomSettings && (
          <button ref={gearRef} className={`top-btn top-gear ${roomSettingsOpen ? 'on' : ''}`} onClick={onRoomSettings} aria-label={`${roomLabel} settings`} aria-expanded={roomSettingsOpen} aria-haspopup="dialog" title={`${roomLabel} settings`}>
            <Gear size={19} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}

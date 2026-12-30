import { UpdatePill } from './UpdatePill';
import { ariaKeys, shortcutLabel, useKeymap } from './keymap';
import { LocalAiPill } from '../features/ask/LocalAiPill';
import { Menu, Search, Settings as Gear } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { BrandMark } from '../components/BrandMark';
import { WindowControls } from './WindowControls';

interface Props {
  crumb: string;
  navOpen: boolean;
  onMenu: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  /** Show the search box here. The sidebar has its own, so this is for the floating menu and small screens. */
  showSearch?: boolean;
  /** The gear: this room's own settings. Left out on the Settings page itself. */
  onRoomSettings?: () => void;
  roomSettingsOpen: boolean;
  roomLabel: string;
  gearRef: Ref<HTMLButtonElement>;
  /** The layout buttons: hide the menu, this screen's panels, focus mode. */
  layout?: ReactNode;
}


/** The top bar, kept quiet: where you are, the update and local AI notes, and this room's settings. */
export function TopBar({ crumb, navOpen, onMenu, onOpenPalette, onOpenSettings, showSearch, onRoomSettings, roomSettingsOpen, roomLabel, gearRef, layout }: Props) {
  const keymap = useKeymap();
  return (
    <header className={`topbar ${showSearch ? 'with-search' : ''}`}>
      <WindowControls />
      {/* Only shown on narrow screens, where the sidebar becomes a drawer. */}
      <button className="menu-btn icon-btn" aria-label="Menu" aria-expanded={navOpen} onClick={onMenu}>
        <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <div className="brand">
        <BrandMark size={24} />
      </div>
      <div className="crumb" aria-live="polite">
        {crumb}
      </div>
      <div className="topbar-actions">
        <UpdatePill onOpen={onOpenSettings} />
        <LocalAiPill />
        <button className="search-box" onClick={onOpenPalette} aria-label="Search or jump to anything" aria-keyshortcuts={ariaKeys('palette', keymap)}>
          <Search size={16} strokeWidth={1.8} aria-hidden="true" />
          <span className="search-placeholder">Search or jump to…</span>
          {shortcutLabel('palette', keymap) && (
            <kbd className="kbd" aria-hidden="true">
              {shortcutLabel('palette', keymap).replace(/\+/g, ' ')}
            </kbd>
          )}
        </button>
        {layout}
        {onRoomSettings && (
          <button ref={gearRef} className={`top-btn top-gear ${roomSettingsOpen ? 'on' : ''}`} onClick={onRoomSettings} aria-label={`${roomLabel} settings`} aria-expanded={roomSettingsOpen} aria-haspopup="dialog" title={`${roomLabel} settings`}>
            <Gear size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}

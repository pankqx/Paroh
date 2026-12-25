import { Focus, PanelBottom, PanelBottomDashed, PanelLeft, PanelLeftDashed, PanelRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PANELS, panelKeys, setFocusMode, toggleNav, usePanel, type PanelScreen, type PanelSide } from './panels';
import type { NavStyle } from './devicePrefs';
import { useKeymap } from './keymap';

interface Props {
  /** The screen showing, if it has panels of its own. */
  screen: PanelScreen | null;
  navStyle: NavStyle;
  navHidden: boolean;
}

/**
 * The layout buttons at the right of the top bar, like a code editor's: hide or show the menu, this
 * screen's left panel, its bottom bar and its right panel, or go into focus mode with just the words.
 */
export function LayoutToggles({ screen, navStyle, navHidden }: Props) {
  const NavIcon = navStyle === 'dock' ? PanelBottomDashed : PanelLeftDashed;
  const navName = navStyle === 'dock' ? 'floating menu' : 'sidebar';
  const keys = panelKeys(useKeymap());
  return (
    <div className="layout-toggles" role="group" aria-label="Layout">
      <Toggle icon={NavIcon} on={!navHidden} label={`the ${navName}`} keys={keys.nav} onClick={toggleNav} />
      {screen && (['left', 'bottom', 'right'] as const).map((side) => (PANELS[screen][side] ? <PanelToggle key={side} screen={screen} side={side} /> : null))}
      <button className="top-btn layout-btn" onClick={() => setFocusMode(true)} aria-label="Focus mode: hide everything but the page" title={keys.focus ? `Focus mode (${keys.focus})` : 'Focus mode'}>
        <Focus size={17} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}

const SIDE_ICON: Record<PanelSide, LucideIcon> = { left: PanelLeft, bottom: PanelBottom, right: PanelRight };

function PanelToggle({ screen, side }: { screen: PanelScreen; side: PanelSide }) {
  const [open, setOpen] = usePanel(screen, side);
  const label = PANELS[screen][side]?.label ?? side;
  const keys = panelKeys(useKeymap());
  return <Toggle icon={SIDE_ICON[side]} on={open} label={`the ${label}`} keys={keys[side]} onClick={() => setOpen(!open)} />;
}

function Toggle({ icon: Icon, on, label, keys, onClick }: { icon: LucideIcon; on: boolean; label: string; keys: string; onClick: () => void }) {
  const what = `${on ? 'Hide' : 'Show'} ${label}`;
  return (
    <button className={`top-btn layout-btn ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on} aria-label={label[0].toUpperCase() + label.slice(1)} title={keys ? `${what} (${keys})` : what}>
      <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}

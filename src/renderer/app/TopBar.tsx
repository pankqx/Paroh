import { UpdatePill } from './UpdatePill';
import { LocalAiPill } from '../features/ask/LocalAiPill';
import { Menu, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark } from '../components/BrandMark';
import type { Side } from './navigation';
import { PALETTES, TYPE_STYLES, useAppearance } from './theme';

interface Props {
  side: Side;
  crumb: string;
  navOpen: boolean;
  onMenu: () => void;
  onSide: (side: Side) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/** The top bar: the Mind / Make switch, where you are, Search (Ctrl K), and the look of the app. */
export function TopBar({ side, crumb, navOpen, onMenu, onSide, onOpenPalette, onOpenSettings }: Props) {
  const { palette, type, setPalette, setTypeStyle } = useAppearance();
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
        <div className="look-picker" role="radiogroup" aria-label="Colour theme">
          {PALETTES.map((p) => (
            <button
              key={p.id}
              role="radio"
              aria-checked={palette === p.id}
              aria-label={p.label}
              title={p.label}
              className={`palette-dot ${palette === p.id ? 'on' : ''}`}
              style={{ background: `linear-gradient(135deg, ${p.swatch[0]} 0 50%, ${p.swatch[2]} 50% 100%)` }}
              onClick={() => setPalette(p.id)}
            />
          ))}
        </div>
        <div className="look-picker type-picker" role="radiogroup" aria-label="Type style">
          {TYPE_STYLES.map((t) => (
            <button key={t.id} role="radio" aria-checked={type === t.id} aria-label={`${t.label} type`} title={`${t.label}: ${t.description}`} className={`type-opt ${type === t.id ? 'on' : ''}`} style={{ fontFamily: t.sample }} onClick={() => setTypeStyle(t.id)}>
              Aa
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

import { motion } from 'motion/react';
import type { CSSProperties } from 'react';
import { BrandMark } from '../components/BrandMark';
import type { Navigate, View } from './App';
import { isLab, sideOf, tool, toolOf, toolsOn, type Side, type Tool, type ToolId } from './navigation';
import { useLabs } from './devicePrefs';
import { TOOL_ICONS, tintVar } from './toolIcons';

interface Props {
  view: View;
  today: string;
  vaultPath: string;
  onNavigate: Navigate;
  onChooseVault: () => void;
  /** The side the rail shows. Defaults to the open view's side, or Mind on Home. */
  side?: Side;
}

/**
 * The rail: Home, then the tools of one side (Mind or Make), then Settings.
 * On a wide window it is a slim column of tinted icons with names on hover; on a phone or narrow
 * window it becomes the drawer behind the menu button and lists both sides with their names.
 */
export function Sidebar({ view, today, vaultPath, onNavigate, onChooseVault, side }: Props) {
  const open = toolOf(view, today);
  const shown: Side = side ?? sideOf(view, today) ?? 'mind';
  const labs = useLabs();
  return (
    <nav className="rail" aria-label="Main" data-side={shown}>
      <button className="rail-brand" onClick={() => onNavigate({ name: 'canvas' })} aria-label="Paroh, home">
        <BrandMark size={40} />
        <span className="rail-brand-name">Paroh</span>
      </button>
      <ul className="rail-list">
        <li>
          <RailButton tool={tool('home')} active={open === 'home'} today={today} onNavigate={onNavigate} />
        </li>
      </ul>
      {(['mind', 'make'] as Side[]).map((s) => (
        <div key={s} className={`rail-group rail-group-${s}`}>
          <h2 className="rail-group-title" id={`rail-${s}`}>
            {s === 'mind' ? 'Mind' : 'Make'}
          </h2>
          <ul className="rail-list" aria-labelledby={`rail-${s}`}>
            {/* A Labs tool opened from a link still shows while it is open, so the rail never hides where you are. */}
            {toolsOn(s).filter((t) => labs || !isLab(t.id) || t.id === open).map((t) => (
              <li key={t.id}>
                <RailButton tool={t} active={open === t.id} today={today} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="rail-foot">
        <ul className="rail-list">
          <li>
            <RailButton tool={tool('settings')} active={open === 'settings'} today={today} onNavigate={onNavigate} />
          </li>
        </ul>
        <div className="rail-vault">
          <span className="rail-vault-label">Vault</span>
          <span className="rail-vault-path" title={vaultPath}>
            {vaultPath || '…'}
          </span>
          {window.paroh.platform === 'desktop' && (
            <button className="link-btn" onClick={onChooseVault}>
              Change
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}

function RailButton({ tool: t, active, today, onNavigate }: { tool: Tool; active: boolean; today: string; onNavigate: Navigate }) {
  const Icon = TOOL_ICONS[t.id as ToolId];
  return (
    <button className={`rail-item ${active ? 'active' : ''}`} style={{ '--tint': tintVar(t.id) } as CSSProperties} aria-current={active ? 'page' : undefined} onClick={() => onNavigate(t.open(today))}>
      {active && <motion.span layoutId="rail-pill" className="rail-pill" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
      <Icon className="rail-icon" size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className="rail-tip">{t.label}</span>
    </button>
  );
}

import { WindowControls } from './WindowControls';
import { ariaKeys, shortcutLabel, useKeymap } from './keymap';
import { motion } from 'motion/react';
import { Mic, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import type { CSSProperties } from 'react';
import { BrandMark } from '../components/BrandMark';
import type { Navigate, View } from './App';
import { GROUPS, isLab, tool, toolOf, toolsIn, type Side, type Tool, type ToolId } from './navigation';
import { SIDEBAR_SLIM_KEY, setFlag, useLabs, useSidebarSlim } from './devicePrefs';
import { TOOL_ICONS, tintVar } from './toolIcons';
import { requestVoiceTyping } from './voiceTyping';
import { hasVoiceTyping, vaultLabel } from './shell';
import { useOptionalRecorder } from './RecorderContext';

interface Props {
  view: View;
  today: string;
  vaultPath: string;
  onNavigate: Navigate;
  onChooseVault: () => void;
  /** Opens Ctrl+K. Left out where there is no search to open (tests). */
  onOpenPalette?: () => void;
  /** Kept for older callers; the sidebar now lists every group at once. */
  side?: Side;
}


/**
 * The sidebar: Search and Speak on top, then every tool by group (Write, Plan, Remember) with its name,
 * then Settings and the vault. It can fold down to icons only. On a phone or narrow window it is the
 * drawer behind the menu button.
 */
export function Sidebar({ view, today, vaultPath, onNavigate, onChooseVault, onOpenPalette }: Props) {
  const keymap = useKeymap();
  const open = toolOf(view, today);
  const labs = useLabs();
  const slim = useSidebarSlim();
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
    <nav className={`side ${slim ? 'slim' : ''}`} aria-label="Main">
      <div className="side-head">
        <WindowControls side="left" />
        <button className="side-brand" onClick={() => onNavigate({ name: 'canvas' })} aria-label="Paroh, home">
          <BrandMark size={26} />
          <span className="side-brand-name">Paroh</span>
        </button>
        <button className="side-fold icon-btn small" onClick={() => setFlag(SIDEBAR_SLIM_KEY, !slim)} aria-label={slim ? 'Show the sidebar names' : 'Fold the sidebar to icons'} title={slim ? 'Show names' : 'Fold to icons'}>
          {slim ? <PanelLeftOpen size={16} aria-hidden="true" /> : <PanelLeftClose size={16} aria-hidden="true" />}
        </button>
      </div>
      <div className="side-actions">
        {onOpenPalette && (
          <button className="side-search" onClick={onOpenPalette} aria-label="Search or jump to anything" aria-keyshortcuts={ariaKeys('palette', keymap)}>
            <Search size={15} strokeWidth={1.8} aria-hidden="true" />
            <span className="side-label">Search</span>
            {shortcutLabel('palette', keymap) && (
              <kbd className="kbd side-kbd" aria-hidden="true">
                {shortcutLabel('palette', keymap).replace(/\+/g, ' ')}
              </kbd>
            )}
          </button>
        )}
        <button className="side-speak" onClick={speak} title={speakTitle} aria-pressed={voiceTyping ? undefined : !!recorder?.recording}>
          <Mic size={16} strokeWidth={1.9} aria-hidden="true" />
          <span className="side-label">{!voiceTyping && recorder?.recording ? 'Stop' : 'Speak'}</span>
        </button>
      </div>
      <div className="side-scroll">
        <ul className="side-list">
          <li>
            <SideItem tool={tool('home')} active={open === 'home'} today={today} onNavigate={onNavigate} />
          </li>
        </ul>
        {GROUPS.map((g) => {
          // A Labs tool opened from a link still shows while it is open, so the sidebar never hides where you are.
          const tools = toolsIn(g.id).filter((t) => labs || !isLab(t.id) || t.id === open);
          return (
            <div key={g.id} className="side-group">
              <h2 className="side-group-title" id={`side-${g.id}`}>
                {g.label}
              </h2>
              <ul className="side-list" aria-labelledby={`side-${g.id}`}>
                {tools.map((t) => (
                  <li key={t.id}>
                    <SideItem tool={t} active={open === t.id} today={today} onNavigate={onNavigate} lab={isLab(t.id)} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="side-foot">
        <ul className="side-list">
          <li>
            <SideItem tool={tool('settings')} active={open === 'settings'} today={today} onNavigate={onNavigate} />
          </li>
        </ul>
        <div className="side-vault">
          <span className="side-vault-path" title={vaultLabel(vaultPath)}>
            {vaultPath ? vaultLabel(vaultPath) : '…'}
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

function SideItem({ tool: t, active, today, onNavigate, lab }: { tool: Tool; active: boolean; today: string; onNavigate: Navigate; lab?: boolean }) {
  const Icon = TOOL_ICONS[t.id as ToolId];
  return (
    <button className={`side-item ${active ? 'active' : ''}`} style={{ '--tint': tintVar(t.id) } as CSSProperties} aria-current={active ? 'page' : undefined} onClick={() => onNavigate(t.open(today))} title={t.label}>
      {active && <motion.span layoutId="side-pill" className="side-pill" transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
      <Icon className="side-icon" size={17} strokeWidth={1.8} aria-hidden="true" />
      <span className="side-label">{t.label}</span>
      {lab && <span className="side-lab">Labs</span>}
    </button>
  );
}

import type { CSSProperties } from 'react';
import { BrandMark } from '../components/BrandMark';
import type { Navigate } from './App';
import { tool, toolsOn, type ToolId } from './navigation';
import { tintVar } from './toolIcons';
import { useLabs } from './devicePrefs';
import { appShell, vaultLabel } from './shell';

/** The footer at the end of Home and Settings: where everything is, the vault, and who made Paroh. */
export function AppFooter({ today, vaultPath, onNavigate }: { today: string; vaultPath: string; onNavigate: Navigate }) {
  // Labs tools (Boards, Library) stay out of the footer too until Labs is on, as in the sidebar and Ctrl+K.
  const labs = useLabs();
  const shell = appShell();
  const column = (title: string, ids: ToolId[]) => (
    <div className="footer-col">
      <h2 className="footer-col-title">{title}</h2>
      <ul>
        {ids.map((id) => (
          <li key={id}>
            <button className="footer-link" style={{ '--tint': tintVar(id) } as CSSProperties} onClick={() => onNavigate(tool(id).open(today))}>
              <span className="footer-dot" aria-hidden="true" />
              {tool(id).label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <footer className="app-footer">
      <div className="footer-top">
        <div className="footer-intro">
          <BrandMark size={52} />
          <p className="footer-tagline">One quiet system for your mind and your making.</p>
          <p className="footer-credit">
            Built by <b>K S Pankaj</b>
          </p>
        </div>
        {column(
          'Mind',
          toolsOn('mind', labs).map((t) => t.id),
        )}
        {column(
          'Make',
          toolsOn('make', labs).map((t) => t.id),
        )}
        {column('Paroh', ['home', 'settings'])}
      </div>
      <div className="footer-meta">
        <span>Offline · private · yours</span>
        <span title={vaultLabel(vaultPath)}>Vault {vaultPath ? vaultLabel(vaultPath) : '…'}</span>
        <span>{shell === 'desktop' ? 'Ubuntu 22.04 · 24.04 · 26.04' : shell === 'web' ? 'Web app' : shell === 'android' ? 'Android' : 'iPhone'}</span>
      </div>
      <div className="footer-word" aria-hidden="true">
        Paroh
      </div>
    </footer>
  );
}

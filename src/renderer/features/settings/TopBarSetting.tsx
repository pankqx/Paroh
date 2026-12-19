import { useEffect, useState } from 'react';
import type { SettingsView, UbuntuCalendarStatus } from '../../../shared/ipc-contract';

export const isLinux = () => typeof navigator !== 'undefined' && /Linux/i.test(`${navigator.platform} ${navigator.userAgent}`) && !/Android/i.test(navigator.userAgent);

interface Props {
  settings: SettingsView | null;
  onChanged: () => void;
}

/** The Paroh icon in Ubuntu's top bar, the Today panel's shortcut, and plans in Ubuntu's own calendar. */
export function TopBarSetting({ settings, onChanged }: Props) {
  const [cal, setCal] = useState<UbuntuCalendarStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const tray = settings?.trayIcon !== false;

  useEffect(() => {
    let live = true;
    void window.paroh.topBar.calendarStatus().then((s) => live && setCal(s));
    return () => {
      live = false;
    };
  }, []);

  async function setTray(on: boolean) {
    await window.paroh.topBar.setTray(on);
    onChanged();
  }

  async function connect(on: boolean) {
    setBusy(true);
    try {
      setCal(await (on ? window.paroh.topBar.connectCalendar() : window.paroh.topBar.disconnectCalendar()));
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="card settings-section" aria-labelledby="set-topbar">
      <h2 className="card-title" id="set-topbar">
        Ubuntu top bar
      </h2>
      <label className="switch-label">
        <input type="checkbox" role="switch" checked={tray} onChange={(e) => void setTray(e.target.checked)} />
        <span className="ai-name">Paroh icon in the top bar</span>
      </label>
      <p className="small muted">Click it for today&rsquo;s calendar and tasks on the right of your screen, a quick note, or Paroh itself.</p>
      <p className="small muted">
        For a key of your own, open Ubuntu&rsquo;s Settings, then Keyboard, then Custom Shortcuts, and add the command <code>paroh --today</code> on Super+Alt+P or any key you like.
      </p>

      <h3 className="ai-name" id="set-topbar-cal">
        Plans in Ubuntu&rsquo;s clock menu
      </h3>
      <p className="small muted">Paroh keeps a calendar file of your plans and dated tasks. Ubuntu&rsquo;s calendar can read it, so they show under the clock. It may need you to log out and back in the first time.</p>
      {cal && cal.connected === null && cal.command && (
        <>
          <p className="small muted">The Snap version can&rsquo;t change Ubuntu&rsquo;s settings by itself. Run this once in a terminal to connect it:</p>
          <pre className="settings-command">
            <code>{cal.command}</code>
          </pre>
          <div className="settings-actions">
            <button className="btn" onClick={() => void copy(cal.command ?? '')}>
              {copied ? 'Copied' : 'Copy command'}
            </button>
          </div>
        </>
      )}
      {cal && cal.connected !== null && (
        <div className="settings-actions">
          {cal.connected ? (
            <>
              <span className="small">Connected to Ubuntu&rsquo;s calendar.</span>
              <button className="btn" disabled={busy} onClick={() => void connect(false)}>
                Disconnect
              </button>
            </>
          ) : (
            <button className="btn btn-primary" disabled={busy} onClick={() => void connect(true)}>
              Show my plans in Ubuntu&rsquo;s calendar
            </button>
          )}
        </div>
      )}
    </section>
  );
}

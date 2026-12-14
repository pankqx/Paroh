import { useEffect, useState } from 'react';
import { Download, RefreshCw, RotateCw } from 'lucide-react';
import { RELEASES_URL, type UpdateStatus } from '../../../shared/updates';

/** The update state, kept live while a check or download runs. `null` until the first answer. */
export function useUpdates(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    let live = true;
    void window.paroh.updates.status().then((s) => live && setStatus(s));
    const off = window.paroh.updates.onChanged(setStatus);
    return () => {
      live = false;
      off();
    };
  }, []);
  return status;
}

const INSTALL_NOTE: Record<NonNullable<UpdateStatus['installer']>, string> = {
  deb: 'Ubuntu asks for your password once, then Paroh restarts on the new version.',
  appimage: 'Paroh replaces its AppImage file and restarts on the new version.',
  windows: 'The installer runs, then Paroh restarts on the new version.',
};

/** Settings → Updates: off until switched on; then check, download and install, each with a click. */
export function UpdatesPanel() {
  const status = useUpdates();
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<UpdateStatus>) => {
    setBusy(true);
    void fn().finally(() => setBusy(false));
  };
  if (!status) return <p className="small muted">Paroh …</p>;
  const on = status.phase !== 'off' && status.phase !== 'unsupported';
  return (
    <div className="updates" aria-live="polite">
      <p className="small">You have Paroh {status.current}.</p>
      {status.phase === 'unsupported' ? (
        <p className="small muted">{status.reason}</p>
      ) : (
        <>
          <label className="switch-label">
            <input type="checkbox" role="switch" checked={on} onChange={(e) => run(() => window.paroh.updates.setEnabled(e.target.checked))} aria-describedby="updates-desc" />
            <span className="ai-name">Check for new versions</span>
          </label>
          <p className="small muted" id="updates-desc">
            Paroh asks GitHub for the newest release of <a href={RELEASES_URL} target="_blank" rel="noreferrer">pankqx/Paroh</a> when it starts and every six hours. Nothing about you or your notes is sent. Downloading and installing wait for you.
          </p>
          {on && <UpdateState status={status} busy={busy} run={run} />}
        </>
      )}
    </div>
  );
}

function UpdateState({ status, busy, run }: { status: UpdateStatus; busy: boolean; run: (fn: () => Promise<UpdateStatus>) => void }) {
  const api = window.paroh.updates;
  const checkButton = (
    <button className="btn" onClick={() => run(api.check)} disabled={busy || status.phase === 'checking'}>
      <RefreshCw size={14} aria-hidden="true" /> Check now
    </button>
  );
  switch (status.phase) {
    case 'idle':
      return <div className="settings-actions">{checkButton}</div>;
    case 'checking':
      return (
        <p className="small" role="status">
          Looking for a new version…
        </p>
      );
    case 'current':
      return (
        <div className="settings-actions">
          <span className="small">Paroh is up to date. Checked {new Date(status.checkedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.</span>
          {checkButton}
        </div>
      );
    case 'available':
      return (
        <div className="update-card">
          <p className="small">
            <b>Paroh {status.version}</b> is out{status.megabytes ? ` (${status.megabytes} MB)` : ''}.
          </p>
          {status.notes && <pre className="update-notes">{status.notes}</pre>}
          <div className="settings-actions">
            <button className="btn btn-primary" onClick={() => run(api.download)} disabled={busy}>
              <Download size={14} aria-hidden="true" /> Download
            </button>
          </div>
        </div>
      );
    case 'downloading':
      return (
        <div className="model-progress">
          <span className="small">
            Downloading Paroh {status.version}… {status.percent}%
          </span>
          <progress max={100} value={status.percent} aria-label="Update download" />
        </div>
      );
    case 'ready':
      return (
        <div className="update-card">
          <p className="small">
            <b>Paroh {status.version}</b> is downloaded. {status.installer ? INSTALL_NOTE[status.installer] : ''}
          </p>
          <div className="settings-actions">
            <button className="btn btn-primary" onClick={() => run(api.install)} disabled={busy}>
              <RotateCw size={14} aria-hidden="true" /> Install and restart
            </button>
            <span className="micro muted">Your notes are saved as you write, so nothing is lost.</span>
          </div>
        </div>
      );
    case 'error':
      return (
        <div className="settings-actions">
          <p className="error-text small" role="alert">
            {status.message}
          </p>
          {checkButton}
        </div>
      );
    default:
      return null;
  }
}

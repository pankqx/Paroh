import { useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { useUpdates } from '../features/settings/UpdatesPanel';

/** Versions the person said "Later" to in this run of Paroh, so the card doesn't come back until the next start. */
const LATER_KEY = 'paroh.update.later';

function laterFor(): string | null {
  try {
    return sessionStorage.getItem(LATER_KEY);
  } catch {
    return null;
  }
}

/**
 * A small, quiet card in the corner once a downloaded version is ready: restart now, or later. It never covers the
 * page or steals focus, and "Later" hides it until Paroh next starts (the top bar pill stays as a reminder).
 */
export function UpdateReadyCard() {
  const status = useUpdates();
  const [later, setLater] = useState<string | null>(laterFor);
  const [busy, setBusy] = useState(false);
  if (!status || status.phase !== 'ready' || later === status.version) return null;
  const version = status.version;
  const onClose = status.auto && (status.installer === 'windows' || status.installer === 'appimage');
  const dismiss = () => {
    try {
      sessionStorage.setItem(LATER_KEY, version);
    } catch {
      // Private storage can be unavailable; hiding it for now is enough.
    }
    setLater(version);
  };
  return (
    <div className="update-ready" role="status" aria-label="Update ready">
      <div className="update-ready-text">
        <b>Paroh {version} is ready</b>
        <span className="small muted">
          {onClose ? 'It installs when you close Paroh, or restart now.' : status.installer === 'deb' ? 'Restart to finish. Ubuntu asks for your password once.' : 'Restart to finish.'} Your notes are already saved.
        </span>
      </div>
      <div className="update-ready-actions">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void window.paroh.updates.install().finally(() => setBusy(false));
          }}
        >
          <RotateCw size={14} aria-hidden="true" /> Restart now
        </button>
        <button className="btn" onClick={dismiss}>
          Later
        </button>
      </div>
      <button className="icon-btn update-ready-close" onClick={dismiss} aria-label="Hide until next start">
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

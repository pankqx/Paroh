import { ArrowUpCircle } from 'lucide-react';
import { useUpdates } from '../features/settings/UpdatesPanel';

/** Shown in the top bar only while a new version waits: out, downloading or ready to install. Opens Settings. */
export function UpdatePill({ onOpen }: { onOpen: () => void }) {
  const status = useUpdates();
  if (!status || (status.phase !== 'available' && status.phase !== 'downloading' && status.phase !== 'ready')) return null;
  const text = status.phase === 'ready' ? `Restart for ${status.version}` : status.phase === 'downloading' ? `Downloading ${status.percent}%` : `Paroh ${status.version} is out`;
  return (
    <button className="ai-pill on update-pill" onClick={onOpen} title="Open Settings → Updates">
      <ArrowUpCircle size={14} aria-hidden="true" />
      <span className="ai-pill-text">{text}</span>
    </button>
  );
}

import { useEffect, useState } from 'react';
import type { WindowState } from '../../shared/ipc-contract';
import { useWindowButtonsSide, type WindowButtonsSide } from './devicePrefs';

/**
 * The window's own buttons, only on desktop Linux and Windows. On the right (the default, like Ubuntu and
 * Windows): minimise, maximise and close as quiet icons. On the left (Settings → Layout): close, minimise
 * and maximise as three coloured lights, like a Mac. Each place asks for its side and draws nothing on the other.
 */
export function WindowControls({ className = '', side }: { className?: string; side: WindowButtonsSide }) {
  const chosen = useWindowButtonsSide();
  const [state, setState] = useState<WindowState | null>(null);
  const win = typeof window !== 'undefined' ? window.paroh?.window : undefined;

  useEffect(() => {
    if (!win) return;
    let live = true;
    void win.state().then((s) => live && setState(s));
    const stop = win.onChanged(setState);
    return () => {
      live = false;
      stop();
    };
  }, [win]);

  if (!win || !state?.ownButtons || chosen !== side) return null;
  const big = state.maximized || state.fullScreen;
  if (side === 'right')
    return (
      <div className={`win-controls right ${state.focused ? '' : 'blurred'} ${className}`} role="group" aria-label="Window">
        <button type="button" className="win-btn" onClick={() => void win.minimize()} aria-label="Minimise window" title="Minimise">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 8.5h8" />
          </svg>
        </button>
        <button type="button" className="win-btn" onClick={() => void win.toggleMaximize()} aria-label={big ? 'Restore window size' : 'Maximise window'} title={big ? 'Restore' : 'Maximise'}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {big ? <path d="M5.5 6.5h5v5h-5zM7 4.5h4.5V9" /> : <rect x="4.5" y="4.5" width="7" height="7" rx="1" />}
          </svg>
        </button>
        <button type="button" className="win-btn close" onClick={() => void win.close()} aria-label="Close window" title="Close">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5 5l6 6M11 5l-6 6" />
          </svg>
        </button>
      </div>
    );
  return (
    <div className={`win-controls left ${state.focused ? '' : 'blurred'} ${className}`} role="group" aria-label="Window">
      <button type="button" className="win-light close" onClick={() => void win.close()} aria-label="Close window" title="Close">
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2.6 2.6l4.8 4.8M7.4 2.6L2.6 7.4" />
        </svg>
      </button>
      <button type="button" className="win-light min" onClick={() => void win.minimize()} aria-label="Minimise window" title="Minimise">
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2.2 5h5.6" />
        </svg>
      </button>
      <button type="button" className="win-light max" onClick={() => void win.toggleMaximize()} aria-label={big ? 'Restore window size' : 'Maximise window'} title={big ? 'Restore' : 'Maximise'}>
        <svg viewBox="0 0 10 10" aria-hidden="true">
          {big ? <path className="fill" d="M5.4 1.8v2.8h2.8zM4.6 8.2V5.4H1.8z" /> : <path className="fill" d="M2.4 6.6V2.4h4.2zM7.6 3.4v4.2H3.4z" />}
        </svg>
      </button>
    </div>
  );
}

/** True when Paroh draws its own window buttons, so the frame can make room for them and be dragged. */
export function useOwnWindowFrame(): boolean {
  const [own, setOwn] = useState(false);
  useEffect(() => {
    const win = window.paroh?.window;
    if (!win) return;
    let live = true;
    void win.state().then((s) => live && setOwn(Boolean(s?.ownButtons)));
    return () => {
      live = false;
    };
  }, []);
  return own;
}

import { Keyboard, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { comboKeys, displayCombo, FIXED_SHORTCUTS, SHORTCUT_ACTIONS, SHORTCUT_GROUPS } from '../domain/shortcuts';
import { isMac, useKeymap } from './keymap';

/** Key caps for one combo: Ctrl + Shift + \. */
export function KeyCaps({ combo }: { combo: string | null }) {
  if (!combo) return <span className="keys-none">None</span>;
  return (
    <span className="keys">
      <span className="visually-hidden">{displayCombo(combo, isMac)}</span>
      {comboKeys(displayCombo(combo, isMac)).map((k, i) => (
        <kbd key={i} className="kbd" aria-hidden="true">
          {k}
        </kbd>
      ))}
    </span>
  );
}

/** The cheat sheet: every shortcut as it is set now, grouped, over the page. Ctrl+/ by default. */
export function ShortcutSheet({ onClose, onEdit }: { onClose: () => void; onEdit: () => void }) {
  const map = useKeymap();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="palette-scrim sheet-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="key-sheet" role="dialog" aria-modal="true" aria-labelledby="key-sheet-title" tabIndex={-1} ref={box}>
        <header className="key-sheet-head">
          <Keyboard size={18} strokeWidth={1.8} aria-hidden="true" />
          <h2 id="key-sheet-title">Keyboard shortcuts</h2>
          <button className="btn btn-small" onClick={onEdit}>
            Change shortcuts
          </button>
          <button className="icon-btn small" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="key-sheet-body">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.id} className="key-sheet-group" aria-label={g.label}>
              <h3>{g.label}</h3>
              <dl>
                {SHORTCUT_ACTIONS.filter((a) => a.group === g.id && map[a.id]).map((a) => (
                  <div key={a.id} className="key-sheet-row">
                    <dt>
                      {a.label}
                      {a.where && <small>{a.where}</small>}
                    </dt>
                    <dd>
                      <KeyCaps combo={map[a.id]} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section className="key-sheet-group" aria-label="Built in">
            <h3>Built in</h3>
            <dl>
              {FIXED_SHORTCUTS.map((f) => (
                <div key={f.keys + f.label} className="key-sheet-row">
                  <dt>
                    {f.label}
                    <small>{f.where}</small>
                  </dt>
                  <dd>{f.keys.includes('click') ? <span className="kbd">{f.keys}</span> : <KeyCaps combo={f.keys} />}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

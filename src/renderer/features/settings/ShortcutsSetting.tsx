import { useEffect, useMemo, useState } from 'react';
import { comboFromEvent, comboProblem, findConflicts, SHORTCUT_ACTIONS, SHORTCUT_GROUPS, shortcutAction, type ShortcutId } from '../../domain/shortcuts';
import { openShortcutSheet, resetAllShortcuts, resetShortcut, setShortcut, useKeymap, withKeys } from '../../app/keymap';
import { KeyCaps } from '../../app/ShortcutSheet';
import { askConfirm } from '../../app/confirmQueue';

type Pending = { id: ShortcutId; combo: string; takenBy: ShortcutId };

/**
 * Settings → Keyboard shortcuts: every shortcut Paroh has, each one changeable. Press Change, then the new
 * keys. A combo another action already uses asks first; Reset puts one (or all) back. Saved on this device.
 */
export function ShortcutsSetting() {
  const map = useKeymap();
  const [recording, setRecording] = useState<ShortcutId | null>(null);
  const [problem, setProblem] = useState<{ id: ShortcutId; text: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [query, setQuery] = useState('');
  const conflicts = useMemo(() => findConflicts(map), [map]);
  const changed = SHORTCUT_ACTIONS.some((a) => map[a.id] !== a.fallback);

  // While recording, every key press belongs to the recorder: nothing else in Paroh sees it.
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) return setRecording(null);
      const combo = comboFromEvent(e);
      if (!combo) return; // only Ctrl, Shift or Alt so far: wait for the key
      const action = shortcutAction(recording);
      const why = comboProblem(action, combo);
      if (why) return setProblem({ id: recording, text: why });
      setProblem(null);
      setRecording(null);
      if (map[recording] === combo) return;
      const takenBy = SHORTCUT_ACTIONS.find((a) => a.id !== recording && map[a.id] === combo)?.id;
      if (takenBy) return setPending({ id: recording, combo, takenBy });
      setShortcut(recording, combo);
    };
    const stop = () => setRecording(null);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', stop);
    };
  }, [recording, map]);

  function takeOver(p: Pending) {
    setShortcut(p.takenBy, null);
    setShortcut(p.id, p.combo);
    setPending(null);
  }

  async function resetAll() {
    const yes = await askConfirm({ title: 'Put every shortcut back?', message: 'Every shortcut goes back to how Paroh came. Your notes and settings stay as they are.', confirmLabel: 'Reset all' });
    if (yes) {
      resetAllShortcuts();
      setPending(null);
      setProblem(null);
    }
  }

  const q = query.trim().toLowerCase();
  const shown = (id: ShortcutId) => {
    if (!q) return true;
    const a = shortcutAction(id);
    return a.label.toLowerCase().includes(q) || (map[id] ?? '').toLowerCase().includes(q) || (a.where ?? '').toLowerCase().includes(q);
  };

  return (
    <section className="card settings-section" aria-labelledby="set-keys">
      <h2 className="card-title" id="set-keys">
        Keyboard shortcuts
      </h2>
      <p className="small muted">Press Change, then the keys you want. Esc stops without changing anything. Saved on this device only.</p>
      <div className="keys-tools">
        <input className="filter-input" type="search" placeholder="Find a shortcut" aria-label="Find a shortcut" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn" onClick={openShortcutSheet}>
          {withKeys('Cheat sheet', 'shortcuts', map)}
        </button>
        <button className="btn" onClick={() => void resetAll()} disabled={!changed}>
          Reset all
        </button>
      </div>
      {conflicts.size > 0 && (
        <p className="banner-error small" role="alert">
          {[...conflicts].map(([c, ids]) => `${c} is set for ${ids.map((id) => shortcutAction(id).label.toLowerCase()).join(' and ')}`).join('. ')}. Only the first one works until you change one.
        </p>
      )}
      {SHORTCUT_GROUPS.map((g) => {
        const actions = SHORTCUT_ACTIONS.filter((a) => a.group === g.id && shown(a.id));
        if (!actions.length) return null;
        return (
          <div key={g.id} className="keys-group">
            <h3 className="keys-group-title">{g.label}</h3>
            <ul className="keys-list">
              {actions.map((a) => {
                const combo = map[a.id];
                const isRec = recording === a.id;
                const clash = combo ? (conflicts.get(combo)?.length ?? 0) > 1 : false;
                return (
                  <li key={a.id} className={`keys-row ${clash ? 'clash' : ''}`}>
                    <div className="keys-what">
                      <span className="keys-label">{a.label}</span>
                      {a.where && <span className="micro muted">{a.where}</span>}
                    </div>
                    <div className="keys-now" aria-live="polite">
                      {isRec ? <span className="keys-rec">Press the new keys…</span> : <KeyCaps combo={combo} />}
                    </div>
                    <div className="keys-acts">
                      <button className={`btn btn-small ${isRec ? 'btn-primary' : ''}`} onClick={() => (setProblem(null), setPending(null), setRecording(isRec ? null : a.id))} aria-label={isRec ? `Stop changing ${a.label}` : `Change the shortcut for ${a.label}`}>
                        {isRec ? 'Cancel' : 'Change'}
                      </button>
                      {combo && !isRec && (
                        <button className="btn btn-small btn-ghost" onClick={() => setShortcut(a.id, null)} aria-label={`Remove the shortcut for ${a.label}`}>
                          Remove
                        </button>
                      )}
                      {combo !== a.fallback && !isRec && (
                        <button className="btn btn-small btn-ghost" onClick={() => resetShortcut(a.id)} aria-label={`Put back ${a.fallback ?? 'no shortcut'} for ${a.label}`} title={`Back to ${a.fallback ?? 'none'}`}>
                          Reset
                        </button>
                      )}
                    </div>
                    {problem?.id === a.id && (
                      <p className="keys-note small" role="alert">
                        {problem.text}
                      </p>
                    )}
                    {pending?.id === a.id && (
                      <div className="keys-note small" role="alert">
                        <span>
                          {pending.combo} is already set for {shortcutAction(pending.takenBy).label.toLowerCase()}. Use it here and take it off there?
                        </span>
                        <button className="btn btn-small btn-primary" onClick={() => takeOver(pending)}>
                          Use it here
                        </button>
                        <button className="btn btn-small btn-ghost" onClick={() => setPending(null)}>
                          Keep as it was
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="micro muted">Some keys stay as they are: copy, paste, undo, bold, italic and underline, and the system-wide Ctrl+Alt+N. Ubuntu keeps a few for itself too, such as Ctrl+Alt+T.</p>
    </section>
  );
}

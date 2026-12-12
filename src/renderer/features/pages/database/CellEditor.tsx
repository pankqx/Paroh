import { ExternalLink, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Database, DbProperty, DbRow, DbValue } from '../../../../shared/types/Database';
import { ensureOption, optionOf, parseCell } from '../../../domain/database';

interface Props {
  db: Database;
  prop: DbProperty;
  row: DbRow;
  /** Gets the database change, so a new option and the cell change land together. */
  onChange: (change: (db: Database) => Database) => void;
  /** For the row sheet: bigger, with labels. */
  roomy?: boolean;
}

/** One cell, edited where it is: text, number, date, a tick, one choice or several. */
export function CellEditor({ prop, row, onChange, roomy = false }: Props) {
  const value = row.values[prop.id] ?? null;
  const set = (v: DbValue) => onChange((d) => setValue(d, row.id, prop.id, v));
  const label = `${prop.name} for ${row.title || 'untitled row'}`;
  const [adding, setAdding] = useState(false);

  switch (prop.type) {
    case 'checkbox':
      return <input type="checkbox" className="db-check" aria-label={label} checked={value === true} onChange={(e) => set(e.target.checked)} />;
    case 'date':
      return <input type="date" className="db-input" aria-label={label} value={typeof value === 'string' ? value : ''} onChange={(e) => set(parseCell('date', e.target.value))} />;
    case 'number':
      return <TextCell label={label} type="number" value={typeof value === 'number' ? String(value) : ''} onCommit={(t) => set(parseCell('number', t))} />;
    case 'url': {
      const url = typeof value === 'string' ? value : '';
      return (
        <span className="db-url">
          <TextCell label={label} value={url} placeholder={roomy ? 'https://…' : ''} onCommit={(t) => set(t.trim())} />
          {/^https?:\/\//.test(url) && (
            <a className="icon-btn small" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${url}`}>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </span>
      );
    }
    case 'select': {
      const current = optionOf(prop, value);
      if (adding)
        return (
          <NewOption
            label={`New choice for ${prop.name}`}
            onDone={(name) => {
              setAdding(false);
              if (!name) return;
              onChange((d) => {
                const { db: next, optionId } = ensureOption(d, prop.id, name);
                return setValue(next, row.id, prop.id, optionId);
              });
            }}
          />
        );
      return (
        <select
          className={`db-select ${current ? `has tint-${current.tint}` : ''}`}
          aria-label={label}
          value={current?.id ?? ''}
          onChange={(e) => (e.target.value === '__new' ? setAdding(true) : set(e.target.value || null))}
          style={current ? { background: `var(--tint-${current.tint})`, color: 'var(--tint-on)' } : undefined}
        >
          <option value="">{roomy ? 'Choose…' : '—'}</option>
          {(prop.options ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
          <option value="__new">New choice…</option>
        </select>
      );
    }
    case 'multi': {
      const ids = Array.isArray(value) ? value : [];
      return (
        <span className="db-chips">
          {ids.map((id) => {
            const o = optionOf(prop, id);
            if (!o) return null;
            return (
              <span key={id} className="db-chip" style={{ background: `var(--tint-${o.tint})`, color: 'var(--tint-on)' }}>
                {o.name}
                <button className="db-chip-x" aria-label={`Remove ${o.name}`} onClick={() => set(ids.filter((x) => x !== id))}>
                  <X size={10} aria-hidden="true" />
                </button>
              </span>
            );
          })}
          <NewOption
            label={`Add to ${prop.name}`}
            compact
            options={(prop.options ?? []).filter((o) => !ids.includes(o.id)).map((o) => o.name)}
            onDone={(name) => {
              if (!name) return;
              onChange((d) => {
                const { db: next, optionId } = ensureOption(d, prop.id, name);
                const now = next.rows.find((r) => r.id === row.id)?.values[prop.id];
                const list = Array.isArray(now) ? now : [];
                return list.includes(optionId) ? next : setValue(next, row.id, prop.id, [...list, optionId]);
              });
            }}
          />
        </span>
      );
    }
    default:
      return <TextCell label={label} value={typeof value === 'string' ? value : ''} onCommit={(t) => set(parseCell('text', t))} multiline={roomy} />;
  }
}

function setValue(db: Database, rowId: string, propId: string, value: DbValue): Database {
  const at = new Date().toISOString();
  return { ...db, rows: db.rows.map((r) => (r.id === rowId ? { ...r, values: { ...r.values, [propId]: value }, updatedAt: at } : r)) };
}

/** A plain text field that saves when you leave it or press Enter, so typing never fights a re-render. */
export function TextCell({ label, value, onCommit, type = 'text', placeholder = '', multiline = false, className = 'db-input', focus = false }: { label: string; value: string; onCommit: (text: string) => void; type?: string; placeholder?: string; multiline?: boolean; className?: string; focus?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  if (multiline)
    return <textarea className={`${className} multi`} aria-label={label} value={shown} placeholder={placeholder} rows={2} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />;
  return (
    <input
      ref={ref}
      className={className}
      type={type}
      aria-label={label}
      value={shown}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function NewOption({ label, onDone, options = [], compact = false }: { label: string; onDone: (name: string) => void; options?: string[]; compact?: boolean }) {
  const [text, setText] = useState('');
  const listId = `opts-${label.replace(/\W+/g, '-')}`;
  return (
    <>
      <input
        className={`db-input ${compact ? 'db-add' : ''}`}
        aria-label={label}
        placeholder={compact ? '+ add' : 'New choice'}
        value={text}
        list={options.length ? listId : undefined}
        autoFocus={!compact}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (!compact || text.trim()) onDone(text.trim());
          setText('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onDone(text.trim());
            setText('');
          }
          if (e.key === 'Escape') {
            setText('');
            if (!compact) onDone('');
          }
        }}
      />
      {options.length > 0 && (
        <datalist id={listId}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </>
  );
}

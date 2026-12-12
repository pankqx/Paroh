import { ExternalLink, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { PROPERTY_TYPES, type PageProperty, type PropertyType } from '../../../shared/types/Page';
import { TextCell } from './database/CellEditor';

const TYPE_LABEL: Record<PropertyType, string> = { text: 'Text', number: 'Number', select: 'Select', tags: 'Tags', date: 'Date', checkbox: 'Checkbox', url: 'Link' };

/** The facts at the top of a page (Status, Due, Tags…), each edited where it is. */
export function PageProperties({ properties, onChange }: { properties: PageProperty[]; onChange: (next: PageProperty[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<PropertyType>('text');
  const set = (i: number, patch: Partial<PageProperty>) => onChange(properties.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <div className="pg-props">
      {properties.map((p, i) => (
        <div key={p.name} className="pg-prop">
          <span className="pg-prop-name">{p.name}</span>
          <span className="pg-prop-value">
            <PropertyValue prop={p} onChange={(patch) => set(i, patch)} />
          </span>
          <button className="icon-btn small pg-prop-x" aria-label={`Remove ${p.name}`} onClick={() => onChange(properties.filter((_, j) => j !== i))}>
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      ))}
      {adding ? (
        <form
          className="pg-prop-new"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = name.trim();
            if (!clean || properties.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return;
            onChange([...properties, { name: clean, type, value: type === 'tags' ? [] : type === 'checkbox' ? 'false' : '', ...(type === 'select' ? { options: [] } : {}) }]);
            setName('');
            setAdding(false);
          }}
        >
          <input aria-label="Property name" placeholder="Name" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setAdding(false)} />
          <select aria-label="Property type" value={type} onChange={(e) => setType(e.target.value as PropertyType)}>
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          <button className="btn btn-small" type="submit">
            Add
          </button>
          <button className="btn btn-small btn-ghost" type="button" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button className="pg-prop-add" onClick={() => setAdding(true)}>
          <Plus size={13} aria-hidden="true" /> Add a property
        </button>
      )}
    </div>
  );
}

function PropertyValue({ prop, onChange }: { prop: PageProperty; onChange: (patch: Partial<PageProperty>) => void }) {
  const [draft, setDraft] = useState('');
  const value = prop.value;
  const label = prop.name;
  switch (prop.type) {
    case 'checkbox':
      return <input type="checkbox" aria-label={label} checked={value === 'true'} onChange={(e) => onChange({ value: String(e.target.checked) })} />;
    case 'date':
      return <input type="date" className="db-input" aria-label={label} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange({ value: e.target.value })} />;
    case 'number':
      return <TextCell label={label} type="number" value={String(value)} onCommit={(t) => onChange({ value: t })} />;
    case 'url': {
      const url = String(value);
      return (
        <span className="db-url">
          <TextCell label={label} value={url} placeholder="https://…" onCommit={(t) => onChange({ value: t.trim() })} />
          {/^https:\/\//.test(url) && (
            <a className="icon-btn small" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${url}`}>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </span>
      );
    }
    case 'select': {
      const options = prop.options ?? [];
      const listId = `pg-opt-${prop.name.replace(/\W+/g, '-')}`;
      return (
        <>
          <input
            className="db-input"
            aria-label={label}
            list={listId}
            placeholder="Choose or type…"
            value={draft || String(value)}
            onFocus={() => setDraft(String(value))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              const v = draft.trim();
              setDraft('');
              if (v === String(value)) return;
              onChange({ value: v, options: v && !options.includes(v) ? [...options, v] : options });
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <datalist id={listId}>
            {options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </>
      );
    }
    case 'tags': {
      const tags = Array.isArray(value) ? value : [];
      return (
        <span className="db-chips">
          {tags.map((t) => (
            <span key={t} className="db-chip pg-tag">
              #{t}
              <button className="db-chip-x" aria-label={`Remove ${t}`} onClick={() => onChange({ value: tags.filter((x) => x !== t) })}>
                <X size={10} aria-hidden="true" />
              </button>
            </span>
          ))}
          <input
            className="db-input db-add"
            aria-label={`Add to ${label}`}
            placeholder="+ add"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                const t = draft.trim().replace(/^#/, '');
                if (t && !tags.includes(t)) onChange({ value: [...tags, t] });
                setDraft('');
              }
            }}
            onBlur={() => {
              const t = draft.trim().replace(/^#/, '');
              if (t && !tags.includes(t)) onChange({ value: [...tags, t] });
              setDraft('');
            }}
          />
        </span>
      );
    }
    default:
      return <TextCell label={label} value={String(value)} placeholder="Empty" onCommit={(t) => onChange({ value: t })} />;
  }
}

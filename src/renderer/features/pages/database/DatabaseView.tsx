import { ArrowDownUp, ChevronLeft, ChevronRight, Columns3, Filter, Plus, Search, Settings2, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DB_PROPERTY_TYPES, type Database, type DbFilterOp, type DbPropertyType, type DbRow, type DbView } from '../../../../shared/types/Database';
import { addProperty, addRow, boardColumns, calendarMonth, cellText, isoDay, moveToColumn, moveToDay, optionOf, property, removeProperty, removeRow, renameProperty, updateRow, updateView, visibleRows } from '../../../domain/database';
import { CellEditor, TextCell } from './CellEditor';
import { useDatabase } from './dbCache';

interface Props {
  id: string;
  /** The view to show; the database's first view when missing. */
  viewId?: string | null;
  onViewChange?: (viewId: string) => void;
  /** Opened as its own tab rather than inside a page. */
  full?: boolean;
}

const VIEW_LABEL: Record<DbView['type'], string> = { board: 'Board', table: 'Table', calendar: 'Calendar', gallery: 'Gallery' };
const TYPE_LABEL: Record<DbPropertyType, string> = { text: 'Text', number: 'Number', select: 'Select', multi: 'Tags', date: 'Date', checkbox: 'Checkbox', url: 'Link' };

/** A database inside a page (or full width in its own tab): four views over the same rows. */
export function DatabaseView({ id, viewId, onViewChange, full = false }: Props) {
  const { db, error, update } = useDatabase(id);
  const [localView, setLocalView] = useState<string | null>(viewId ?? null);
  const [search, setSearch] = useState('');
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [panel, setPanel] = useState<'filter' | 'sort' | 'props' | null>(null);

  if (error && !db)
    return (
      <div className="db db-missing" role="note">
        <b>This database can’t be opened.</b> <span className="muted small">{error}</span>
      </div>
    );
  if (!db) return <div className="db db-loading muted small">Opening the database…</div>;

  const view = db.views.find((v) => v.id === (viewId ?? localView)) ?? db.views[0];
  const pick = (v: string) => {
    setLocalView(v);
    onViewChange?.(v);
  };
  const rows = visibleRows(db, view, search);
  const row = openRow ? db.rows.find((r) => r.id === openRow) : undefined;
  const newRow = (values: DbRow['values'] = {}) => {
    let created = '';
    update((d) => {
      const r = addRow(d, { values });
      created = r.row.id;
      return r.db;
    });
    return created;
  };

  return (
    <section className={`db ${full ? 'full' : ''}`} aria-label={`Database: ${db.title || 'Untitled'}`}>
      <div className="db-head">
        <TextCell className="db-title" label="Database name" value={db.title} placeholder="Untitled database" onCommit={(t) => update((d) => ({ ...d, title: t.trim().slice(0, 200) }))} />
        <div className="db-views" role="tablist" aria-label="Database view">
          {db.views.map((v) => (
            <button key={v.id} role="tab" aria-selected={v.id === view.id} className={`db-view-tab ${v.id === view.id ? 'on' : ''}`} onClick={() => pick(v.id)}>
              {v.name || VIEW_LABEL[v.type]}
            </button>
          ))}
        </div>
        <div className="db-tools">
          <label className="db-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" aria-label="Search this database" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <ToolButton icon={<Filter size={14} />} label={view.filter ? 'Filter · on' : 'Filter'} on={!!view.filter} open={panel === 'filter'} onClick={() => setPanel((p) => (p === 'filter' ? null : 'filter'))} />
          <ToolButton icon={<ArrowDownUp size={14} />} label={view.sort ? 'Sort · on' : 'Sort'} on={!!view.sort} open={panel === 'sort'} onClick={() => setPanel((p) => (p === 'sort' ? null : 'sort'))} />
          <ToolButton icon={<Settings2 size={14} />} label="Properties" open={panel === 'props'} onClick={() => setPanel((p) => (p === 'props' ? null : 'props'))} />
          <button className="btn btn-small btn-primary" onClick={() => setOpenRow(newRow(view.type === 'calendar' && view.dateProp ? { [view.dateProp]: isoDay(new Date()) } : {}))}>
            <Plus size={14} aria-hidden="true" /> New
          </button>
        </div>
      </div>
      {panel && (
        <Popover onClose={() => setPanel(null)}>
          {panel === 'filter' && <FilterPanel db={db} view={view} onChange={(patch) => update((d) => updateView(d, view.id, patch))} />}
          {panel === 'sort' && <SortPanel db={db} view={view} onChange={(patch) => update((d) => updateView(d, view.id, patch))} />}
          {panel === 'props' && <PropertiesPanel db={db} view={view} update={update} />}
        </Popover>
      )}
      {error && (
        <p className="error-text small" role="alert">
          Not saved: {error}
        </p>
      )}
      {view.type === 'board' && <BoardView db={db} view={view} rows={rows} update={update} onOpen={setOpenRow} onNew={(v) => setOpenRow(newRow(v))} />}
      {view.type === 'table' && <TableView db={db} view={view} rows={rows} update={update} onOpen={setOpenRow} onNew={() => newRow()} />}
      {view.type === 'calendar' && <CalendarView db={db} view={view} rows={rows} update={update} onOpen={setOpenRow} onNew={(v) => setOpenRow(newRow(v))} />}
      {view.type === 'gallery' && <GalleryView db={db} view={view} rows={rows} onOpen={setOpenRow} onNew={() => setOpenRow(newRow())} />}
      {row && <RowSheet db={db} row={row} update={update} onClose={() => setOpenRow(null)} />}
    </section>
  );
}

type Update = (change: (db: Database) => Database) => void;

function ToolButton({ icon, label, on = false, open, onClick }: { icon: ReactNode; label: string; on?: boolean; open: boolean; onClick: () => void }) {
  return (
    <button className={`db-tool ${on ? 'on' : ''}`} aria-expanded={open} onClick={onClick}>
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  );
}

function Popover({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest('.db-tool')) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  return (
    <div ref={ref} className="db-popover" role="dialog" aria-label="Database settings">
      {children}
    </div>
  );
}

const OPS: { id: DbFilterOp; label: string; needs: boolean }[] = [
  { id: 'is', label: 'is', needs: true },
  { id: 'contains', label: 'contains', needs: true },
  { id: 'filled', label: 'is not empty', needs: false },
  { id: 'empty', label: 'is empty', needs: false },
  { id: 'checked', label: 'is ticked', needs: false },
  { id: 'unchecked', label: 'is not ticked', needs: false },
];

function FilterPanel({ db, view, onChange }: { db: Database; view: DbView; onChange: (patch: Partial<DbView>) => void }) {
  const f = view.filter ?? { prop: 'title', op: 'contains' as DbFilterOp, value: '' };
  const prop = property(db, f.prop);
  const ops = OPS.filter((o) => (prop?.type === 'checkbox' ? o.id === 'checked' || o.id === 'unchecked' : o.id !== 'checked' && o.id !== 'unchecked'));
  const set = (patch: Partial<typeof f>) => onChange({ filter: { ...f, ...patch } });
  return (
    <div className="db-panel">
      <p className="db-panel-title">Show only rows where</p>
      <div className="db-panel-row">
        <select aria-label="Property to filter by" value={f.prop} onChange={(e) => set({ prop: e.target.value, op: property(db, e.target.value)?.type === 'checkbox' ? 'checked' : 'is', value: '' })}>
          <option value="title">Name</option>
          {db.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label="Condition" value={f.op} onChange={(e) => set({ op: e.target.value as DbFilterOp })}>
          {ops.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {OPS.find((o) => o.id === f.op)?.needs &&
        (prop?.type === 'select' || prop?.type === 'multi' ? (
          <select aria-label="Value" value={f.value ?? ''} onChange={(e) => set({ value: e.target.value })}>
            <option value="">Any</option>
            {(prop.options ?? []).map((o) => (
              <option key={o.id} value={o.name}>
                {o.name}
              </option>
            ))}
          </select>
        ) : (
          <input aria-label="Value" placeholder="Value" value={f.value ?? ''} onChange={(e) => set({ value: e.target.value })} />
        ))}
      <div className="db-panel-actions">
        {view.filter && (
          <button className="btn btn-small btn-ghost" onClick={() => onChange({ filter: null })}>
            Clear filter
          </button>
        )}
      </div>
    </div>
  );
}

function SortPanel({ db, view, onChange }: { db: Database; view: DbView; onChange: (patch: Partial<DbView>) => void }) {
  const s = view.sort ?? { prop: 'title', dir: 'asc' as const };
  return (
    <div className="db-panel">
      <p className="db-panel-title">Sort rows by</p>
      <div className="db-panel-row">
        <select aria-label="Property to sort by" value={s.prop} onChange={(e) => onChange({ sort: { ...s, prop: e.target.value } })}>
          <option value="title">Name</option>
          {db.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label="Direction" value={s.dir} onChange={(e) => onChange({ sort: { ...s, dir: e.target.value as 'asc' | 'desc' } })}>
          <option value="asc">First to last</option>
          <option value="desc">Last to first</option>
        </select>
      </div>
      {view.type === 'board' && (
        <label className="db-panel-row">
          <span className="small">Group by</span>
          <select aria-label="Group the board by" value={view.groupBy ?? ''} onChange={(e) => onChange({ groupBy: e.target.value || undefined })}>
            {db.properties
              .filter((p) => p.type === 'select')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {view.type === 'calendar' && (
        <label className="db-panel-row">
          <span className="small">Place rows by</span>
          <select aria-label="Date for the calendar" value={view.dateProp ?? ''} onChange={(e) => onChange({ dateProp: e.target.value || undefined })}>
            {db.properties
              .filter((p) => p.type === 'date')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="db-panel-actions">
        {view.sort && (
          <button className="btn btn-small btn-ghost" onClick={() => onChange({ sort: null })}>
            Clear sort
          </button>
        )}
      </div>
    </div>
  );
}

function PropertiesPanel({ db, view, update }: { db: Database; view: DbView; update: Update }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<DbPropertyType>('text');
  const [confirm, setConfirm] = useState<string | null>(null);
  const hidden = new Set(view.hidden ?? []);
  return (
    <div className="db-panel">
      <p className="db-panel-title">Properties</p>
      <ul className="db-props">
        {db.properties.map((p) => (
          <li key={p.id} className="db-prop">
            <input type="checkbox" aria-label={`Show ${p.name} in this view`} checked={!hidden.has(p.id)} onChange={(e) => update((d) => updateView(d, view.id, { hidden: e.target.checked ? [...hidden].filter((h) => h !== p.id) : [...hidden, p.id] }))} />
            <TextCell label="Property name" value={p.name} onCommit={(t) => update((d) => renameProperty(d, p.id, t.trim() || p.name))} />
            <span className="db-prop-type">{TYPE_LABEL[p.type]}</span>
            {confirm === p.id ? (
              <button
                className="btn btn-small btn-danger"
                onClick={() => {
                  setConfirm(null);
                  update((d) => removeProperty(d, p.id));
                }}
              >
                Delete
              </button>
            ) : (
              <button className="icon-btn small" aria-label={`Delete ${p.name}`} onClick={() => setConfirm(p.id)}>
                <Trash2 size={13} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="db-panel-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          update((d) => addProperty(d, name, type).db);
          setName('');
        }}
      >
        <input aria-label="New property name" placeholder="New property" value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="New property type" value={type} onChange={(e) => setType(e.target.value as DbPropertyType)}>
          {DB_PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <button className="btn btn-small" type="submit">
          Add
        </button>
      </form>
    </div>
  );
}

interface ViewProps {
  db: Database;
  view: DbView;
  rows: DbRow[];
  update: Update;
  onOpen: (id: string) => void;
}

/** The small facts on a card: dates, choices, ticks. */
function CardMeta({ db, view, row, skip }: { db: Database; view: DbView; row: DbRow; skip?: string }) {
  const hidden = new Set(view.hidden ?? []);
  const bits = db.properties.filter((p) => p.id !== skip && !hidden.has(p.id) && row.values[p.id] !== null && row.values[p.id] !== undefined && row.values[p.id] !== '' && !(Array.isArray(row.values[p.id]) && !(row.values[p.id] as string[]).length));
  if (!bits.length) return null;
  return (
    <span className="db-card-meta">
      {bits.slice(0, 4).map((p) => {
        const v = row.values[p.id];
        if (p.type === 'select') {
          const o = optionOf(p, v);
          return o ? (
            <span key={p.id} className="db-chip" style={{ background: `var(--tint-${o.tint})`, color: 'var(--tint-on)' }}>
              {o.name}
            </span>
          ) : null;
        }
        if (p.type === 'checkbox') return v === true ? <span key={p.id} className="db-meta-text">✓ {p.name}</span> : null;
        return (
          <span key={p.id} className="db-meta-text">
            {p.type === 'date' ? shortDate(String(v)) : cellText(db, row, p.id)}
          </span>
        );
      })}
    </span>
  );
}

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function BoardView({ db, view, rows, update, onOpen, onNew }: ViewProps & { onNew: (values: DbRow['values']) => void }) {
  const cols = boardColumns(db, view, rows);
  const group = view.groupBy ?? db.properties.find((p) => p.type === 'select')?.id;
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="db-board">
      {cols.map((c) => (
        <div
          key={c.id || 'none'}
          className={`db-col ${over === c.id ? 'over' : ''}`}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('application/x-paroh-row')) return;
            e.preventDefault();
            setOver(c.id);
          }}
          onDragLeave={() => setOver((o) => (o === c.id ? null : o))}
          onDrop={(e) => {
            const rowId = e.dataTransfer.getData('application/x-paroh-row');
            setOver(null);
            if (rowId) update((d) => moveToColumn(d, view, rowId, c.id));
          }}
        >
          <p className="db-col-head">
            <span className="db-dot" style={{ background: `var(--tint-${c.tint})` }} aria-hidden="true" />
            {c.name} <span className="muted">· {c.rows.length}</span>
          </p>
          {c.rows.map((r) => (
            <button
              key={r.id}
              className="db-card"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-paroh-row', r.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => onOpen(r.id)}
            >
              <span className="db-card-title">{r.title || 'Untitled'}</span>
              <CardMeta db={db} view={view} row={r} skip={group} />
            </button>
          ))}
          <button className="db-add-card" onClick={() => onNew(group && c.id ? { [group]: c.id } : {})}>
            <Plus size={13} aria-hidden="true" /> New
          </button>
        </div>
      ))}
    </div>
  );
}

function TableView({ db, view, rows, update, onOpen, onNew }: ViewProps & { onNew: () => string }) {
  // A new row's name takes the caret, so you can type it straight away.
  const [fresh, setFresh] = useState<string | null>(null);
  const hidden = new Set(view.hidden ?? []);
  const props = db.properties.filter((p) => !hidden.has(p.id));
  return (
    <div className="db-table-wrap">
      <table className="db-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            {props.map((p) => (
              <th key={p.id} scope="col">
                {p.name}
              </th>
            ))}
            <th scope="col">
              <span className="visually-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <TextCell label="Name" value={r.title} placeholder="Untitled" focus={r.id === fresh} onCommit={(t) => update((d) => updateRow(d, r.id, { title: t }))} />
              </td>
              {props.map((p) => (
                <td key={p.id}>
                  <CellEditor db={db} prop={p} row={r} onChange={update} />
                </td>
              ))}
              <td className="db-open-cell">
                <button className="btn btn-small btn-ghost" onClick={() => onOpen(r.id)} aria-label={`Open ${r.title || 'untitled row'}`}>
                  Open
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="db-add-row" onClick={() => setFresh(onNew())}>
        <Plus size={13} aria-hidden="true" /> New row
      </button>
      {!rows.length && <p className="small muted db-empty">{db.rows.length ? 'No rows match this view.' : 'No rows yet.'}</p>}
    </div>
  );
}

function CalendarView({ db, view, rows, update, onOpen, onNew }: ViewProps & { onNew: (values: DbRow['values']) => void }) {
  const firstDated = useMemo(() => {
    const prop = view.dateProp;
    const dates = prop ? rows.map((r) => r.values[prop]).filter((v): v is string => typeof v === 'string' && !!v) : [];
    return dates.sort()[0];
  }, [rows, view.dateProp]);
  const start = firstDated && !rows.some((r) => view.dateProp && String(r.values[view.dateProp] ?? '').startsWith(isoDay(new Date()).slice(0, 7))) ? new Date(`${firstDated}T00:00:00`) : new Date();
  const [month, setMonth] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const weeks = calendarMonth(db, view, rows, month.y, month.m);
  const dateProp = view.dateProp ?? db.properties.find((p) => p.type === 'date')?.id;
  const step = (n: number) => setMonth(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));
  if (!dateProp) return <p className="small muted">Add a date property to see this database on a calendar.</p>;
  return (
    <div className="db-cal">
      <div className="db-cal-head">
        <button className="icon-btn small" aria-label="Previous month" onClick={() => step(-1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <b>{new Date(month.y, month.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
        <button className="icon-btn small" aria-label="Next month" onClick={() => step(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button className="btn btn-small btn-ghost" onClick={() => setMonth({ y: new Date().getFullYear(), m: new Date().getMonth() })}>
          Today
        </button>
      </div>
      <div className="db-cal-grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <span key={d} className="db-cal-dow" aria-hidden="true">
            {d}
          </span>
        ))}
        {weeks.flat().map((d, i) => (
          <div
            key={d.date || `pad-${i}`}
            className={`db-day ${d.date ? '' : 'pad'} ${d.today ? 'today' : ''}`}
            onDragOver={(e) => d.date && e.dataTransfer.types.includes('application/x-paroh-row') && e.preventDefault()}
            onDrop={(e) => {
              const rowId = e.dataTransfer.getData('application/x-paroh-row');
              if (rowId && d.date) update((x) => moveToDay(x, view, rowId, d.date));
            }}
          >
            {d.date && (
              <>
                <span className="db-day-head">
                  <span className="db-day-n">{d.day}</span>
                  <button className="db-day-add" aria-label={`New row on ${d.date}`} onClick={() => onNew({ [dateProp]: d.date })}>
                    <Plus size={12} aria-hidden="true" />
                  </button>
                </span>
                {d.rows.map((r) => (
                  <button
                    key={r.id}
                    className="db-event"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-paroh-row', r.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={() => onOpen(r.id)}
                  >
                    {r.title || 'Untitled'}
                  </button>
                ))}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function GalleryView({ db, view, rows, onOpen, onNew }: Omit<ViewProps, 'update'> & { onNew: () => void }) {
  const tintProp = db.properties.find((p) => p.type === 'select');
  return (
    <div className="db-gallery">
      {rows.map((r) => {
        const o = optionOf(tintProp, tintProp ? r.values[tintProp.id] : null);
        return (
          <button key={r.id} className="db-gcard" onClick={() => onOpen(r.id)}>
            <span className="db-gcard-cover" style={{ ['--g' as string]: `var(--tint-${o?.tint ?? 'pages'})` }} aria-hidden="true" />
            <span className="db-gcard-body">
              <span className="db-card-title">{r.title || 'Untitled'}</span>
              <CardMeta db={db} view={view} row={r} />
            </span>
          </button>
        );
      })}
      <button className="db-gcard add" onClick={onNew}>
        <Plus size={18} aria-hidden="true" /> New
      </button>
    </div>
  );
}

/** A row opened on its own: name, every property, and notes. */
function RowSheet({ db, row, update, onClose }: { db: Database; row: DbRow; update: Update; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    if (!row.title) first.current?.querySelector('input')?.focus();
    return () => document.removeEventListener('keydown', esc);
  }, [onClose, row.title]);
  return (
    <div className="db-sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="db-sheet" role="dialog" aria-modal="true" aria-label={row.title || 'Untitled row'}>
        <div className="db-sheet-head" ref={first}>
          <TextCell className="db-sheet-title" label="Name" value={row.title} placeholder="Untitled" onCommit={(t) => update((d) => updateRow(d, row.id, { title: t }))} />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <dl className="db-sheet-props">
          {db.properties.map((p) => (
            <div key={p.id} className="db-sheet-prop">
              <dt>{p.name}</dt>
              <dd>
                <CellEditor db={db} prop={p} row={row} onChange={update} roomy />
              </dd>
            </div>
          ))}
        </dl>
        <label className="db-sheet-notes">
          <span className="small muted">Notes</span>
          <TextCell label="Notes" value={row.notes} multiline placeholder="Anything else about this…" onCommit={(t) => update((d) => updateRow(d, row.id, { notes: t.slice(0, 20000) }))} />
        </label>
        <div className="db-sheet-foot">
          {confirm ? (
            <>
              <span className="small">Delete this row for good?</span>
              <button
                className="btn btn-small btn-danger"
                onClick={() => {
                  update((d) => removeRow(d, row.id));
                  onClose();
                }}
              >
                Delete
              </button>
              <button className="btn btn-small" onClick={() => setConfirm(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button className="btn btn-small btn-ghost" onClick={() => setConfirm(true)}>
              <Trash2 size={14} aria-hidden="true" /> Delete row
            </button>
          )}
          <span className="db-sheet-saved small muted">
            <Columns3 size={13} aria-hidden="true" /> Saved with the database
          </span>
        </div>
      </div>
    </div>
  );
}

import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState, type FocusEvent, type KeyboardEvent } from 'react';
import type { BoardItem, ChartKind } from '../../../shared/types/Board';
import { strokeOf, type Palette } from './boardModel';

type ChartItem = Extract<BoardItem, { type: 'chart' }>;
type TableItem = Extract<BoardItem, { type: 'table' }>;
type TimerItem = Extract<BoardItem, { type: 'timer' }>;
type CommentItem = Extract<BoardItem, { type: 'comment' }>;

interface EditProps<T> {
  item: T;
  editing: boolean;
  onChange: (next: BoardItem) => void;
  onStopEdit: () => void;
}

/** Stops editing when focus leaves the whole editor, not when it moves between its own fields. */
const leaveWith = (stop: () => void) => (e: FocusEvent<HTMLElement>) => {
  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) stop();
};
const keepKeys = (stop: () => void) => (e: KeyboardEvent) => {
  e.stopPropagation();
  if (e.key === 'Escape') stop();
};

const numbers = (text: string) =>
  text
    .split(/[,\s]+/)
    .map(Number)
    .filter(Number.isFinite)
    .slice(0, 50);

// ----- Charts -----

export function ChartView({ item, pal, editing, live, onChange, onStopEdit }: EditProps<ChartItem> & { pal: Palette; live?: { values: number[]; labels: string[] } | null }) {
  const fromNotes = item.source === 'notes';
  const values = fromNotes && live ? live.values : item.values;
  const labels = fromNotes && live ? live.labels : item.labels;
  const strong = strokeOf(item.color, pal);
  const W = Math.max(60, item.w - 28);
  const H = Math.max(40, item.h - (item.kind === 'progress' ? 48 : 70));
  return (
    <div className="chart-box">
      <div className="chart-title">{item.title || 'Chart'}</div>
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${item.title || 'Chart'}: ${values.join(', ')}`}>
        <ChartMarks kind={item.kind} values={values} labels={labels} W={W} H={H} strong={strong} ink={pal.ink} />
      </svg>
      {fromNotes && <div className="chart-source">Notes made each day, this week</div>}
      {editing && (
        <form className="widget-edit" onSubmit={(e) => (e.preventDefault(), onStopEdit())} onBlur={leaveWith(onStopEdit)} onKeyDown={keepKeys(onStopEdit)} onPointerDown={(e) => e.stopPropagation()}>
          <label>
            Title
            <input autoFocus value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} />
          </label>
          <label>
            Kind
            <select value={item.kind} onChange={(e) => onChange({ ...item, kind: e.target.value as ChartKind })}>
              <option value="bar">Bars</option>
              <option value="line">Line</option>
              <option value="donut">Donut</option>
              <option value="progress">Progress</option>
            </select>
          </label>
          <label>
            Numbers from
            <select value={item.source ?? 'manual'} onChange={(e) => onChange({ ...item, source: e.target.value === 'notes' ? 'notes' : undefined })}>
              <option value="manual">What I type</option>
              <option value="notes">Notes a day (this week)</option>
            </select>
          </label>
          {!fromNotes && (
            <>
              <label>
                {item.kind === 'progress' ? 'Done, out of' : 'Values'}
                <input defaultValue={item.values.join(', ')} onChange={(e) => onChange({ ...item, values: numbers(e.target.value) })} />
              </label>
              {item.kind !== 'progress' && (
                <label>
                  Labels
                  <input
                    defaultValue={item.labels.join(', ')}
                    onChange={(e) =>
                      onChange({
                        ...item,
                        labels: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .slice(0, 50),
                      })
                    }
                  />
                </label>
              )}
            </>
          )}
          <button className="btn btn-small btn-primary" type="submit">
            Done
          </button>
        </form>
      )}
    </div>
  );
}

/** The marks of a chart in a W×H box. Exported for the board's SVG export, which draws the same thing. */
export function ChartMarks({ kind, values, labels, W, H, strong, ink }: { kind: ChartKind; values: number[]; labels: string[]; W: number; H: number; strong: string; ink: string }) {
  if (!values.length) return <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="13" fill={ink} opacity=".6">No numbers yet</text>;
  if (kind === 'progress') {
    const [done = 0, total = 100] = values;
    const k = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
    const y = H / 2 - 9;
    return (
      <g>
        <rect x="0" y={y} width={W} height="18" rx="9" fill={ink} opacity=".14" />
        <rect x="0" y={y} width={Math.max(18, W * k)} height="18" rx="9" fill={strong} />
        <text x={W} y={y - 8} textAnchor="end" fontSize="14" fontWeight="600" fill={ink}>
          {Math.round(k * 100)}%
        </text>
      </g>
    );
  }
  if (kind === 'donut') {
    const total = values.reduce((n, v) => n + Math.max(0, v), 0) || 1;
    const r = Math.min(W * 0.32, H / 2) - 4;
    const cx = r + 6;
    const cy = H / 2;
    const shades = [1, 0.75, 0.5, 0.32, 0.2];
    const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    // Each slice starts where the one before it ended.
    const arcs: string[] = [];
    let start = -Math.PI / 2;
    for (const v of values) {
      const sweep = (Math.max(0, v) / total) * Math.PI * 2;
      const end = start + sweep;
      arcs.push(sweep >= Math.PI * 2 - 1e-6 ? `M${cx - r},${cy} a${r},${r} 0 1 1 ${r * 2},0 a${r},${r} 0 1 1 ${-r * 2},0` : `M${p(start)} A${r},${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${p(end)}`);
      start = end;
    }
    return (
      <g>
        {arcs.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={i === 0 ? strong : ink} strokeOpacity={i === 0 ? 1 : shades[i % shades.length]} strokeWidth={r * 0.42} />
        ))}
        {labels.slice(0, 6).map((l, i) => (
          <text key={i} x={cx + r + 22} y={cy - ((Math.min(labels.length, 6) - 1) * 18) / 2 + i * 18 + 4} fontSize="12.5" fill={ink}>
            {l} · {values[i] ?? 0}
          </text>
        ))}
      </g>
    );
  }
  const max = Math.max(1, ...values);
  const base = H - 18;
  const step = W / values.length;
  const label = (i: number) => (
    <text key={`l${i}`} x={step * i + step / 2} y={H - 3} textAnchor="middle" fontSize="11" fill={ink} opacity=".7">
      {labels[i] ?? ''}
    </text>
  );
  if (kind === 'line') {
    const pts = values.map((v, i) => [step * i + step / 2, base - (v / max) * (base - 6)] as const);
    return (
      <g>
        <line x1="0" x2={W} y1={base} y2={base} stroke={ink} strokeOpacity=".2" />
        <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={strong} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="3.4" fill={i === pts.length - 1 ? strong : ink} />
        ))}
        {values.map((_, i) => label(i))}
      </g>
    );
  }
  return (
    <g>
      {values.map((v, i) => {
        const h = Math.max(2, (v / max) * (base - 4));
        return <rect key={i} x={step * i + step * 0.19} y={base - h} width={step * 0.62} height={h} rx="3" fill={i === values.length - 1 ? strong : ink} fillOpacity={i === values.length - 1 ? 1 : 0.85} />;
      })}
      {values.map((_, i) => label(i))}
    </g>
  );
}

// ----- Tables -----

export function TableView({ item, editing, onChange, onStopEdit }: EditProps<TableItem>) {
  const cols = Math.max(1, ...item.cells.map((r) => r.length));
  const rows = item.cells.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? ''));
  const set = (r: number, c: number, v: string) => onChange({ ...item, cells: rows.map((row, i) => (i === r ? row.map((x, k) => (k === c ? v : x)) : row)) });
  if (!editing)
    return (
      <table className="bt-table">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, k) => (r === 0 ? <th key={k}>{c}</th> : <td key={k}>{c}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  return (
    <div className="bt-edit" onBlur={leaveWith(onStopEdit)} onKeyDown={keepKeys(onStopEdit)} onPointerDown={(e) => e.stopPropagation()}>
      <table className="bt-table">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, k) => (
                <td key={k}>
                  <input autoFocus={r === 0 && k === 0} aria-label={`Row ${r + 1}, column ${k + 1}`} value={c} onChange={(e) => set(r, k, e.target.value)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bt-actions">
        <button className="btn btn-small" disabled={rows.length >= 40} onClick={() => onChange({ ...item, cells: [...rows, Array(cols).fill('')] })}>
          + Row
        </button>
        <button className="btn btn-small" disabled={cols >= 12} onClick={() => onChange({ ...item, cells: rows.map((r) => [...r, '']), w: item.w + 110 })}>
          + Column
        </button>
        <button className="btn btn-small" disabled={rows.length <= 1} onClick={() => onChange({ ...item, cells: rows.slice(0, -1) })}>
          − Row
        </button>
        <button className="btn btn-small" disabled={cols <= 1} onClick={() => onChange({ ...item, cells: rows.map((r) => r.slice(0, -1)), w: Math.max(120, item.w - 110) })}>
          − Column
        </button>
        <button className="btn btn-small btn-primary" onClick={onStopEdit}>
          Done
        </button>
      </div>
    </div>
  );
}

// ----- Timer -----

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** A countdown for timeboxing. Only its length is saved; a running count lives as long as the board is open. */
export function TimerView({ item, editing, onChange, onStopEdit }: EditProps<TimerItem>) {
  const [left, setLeft] = useState(item.seconds);
  const [running, setRunning] = useState(false);
  const [length, setLength] = useState(item.seconds);
  // A new length from the editor starts the clock again.
  if (length !== item.seconds) {
    setLength(item.seconds);
    setLeft(item.seconds);
    setRunning(false);
  }
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running]);
  return (
    <div className={`timer-box ${left === 0 ? 'done' : ''}`}>
      {editing ? (
        <label className="timer-edit" onPointerDown={(e) => e.stopPropagation()}>
          <input
            autoFocus
            type="number"
            min={1}
            max={1440}
            aria-label="Minutes"
            defaultValue={Math.round(item.seconds / 60)}
            onBlur={onStopEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') onStopEdit();
              if (e.key === 'Enter') {
                const m = Math.min(1440, Math.max(1, Math.round(Number(e.currentTarget.value) || 5)));
                onChange({ ...item, seconds: m * 60 });
                onStopEdit();
              }
            }}
          />
          min
        </label>
      ) : (
        <span className="timer-face" role="timer" aria-live={left === 0 ? 'assertive' : 'off'}>
          {left === 0 ? 'Time' : clock(left)}
        </span>
      )}
      <span className="timer-buttons" onPointerDown={(e) => e.stopPropagation()}>
        <button className="timer-btn" aria-label={running ? 'Pause the timer' : 'Start the timer'} onClick={() => (left === 0 ? (setLeft(item.seconds), setRunning(true)) : setRunning((r) => !r))}>
          {running ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        </button>
        <button
          className="timer-btn"
          aria-label="Reset the timer"
          onClick={() => {
            setRunning(false);
            setLeft(item.seconds);
          }}
        >
          <RotateCcw size={13} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

// ----- Comments -----

/** A numbered pin with a note to yourself; resolving it keeps it, faded, until you delete it. */
export function CommentPin({ item, number, editing, onChange, onStopEdit }: EditProps<CommentItem> & { number: number }) {
  return (
    <>
      <span className={`comment-pin ${item.done ? 'done' : ''}`} title={item.text || 'Double-click to write'}>
        {item.done ? <Check size={13} aria-hidden="true" /> : number}
      </span>
      {editing && (
        <div className="comment-pop" onBlur={leaveWith(onStopEdit)} onKeyDown={keepKeys(onStopEdit)} onPointerDown={(e) => e.stopPropagation()}>
          <textarea autoFocus aria-label={`Comment ${number}`} placeholder="A note for later…" value={item.text} onChange={(e) => onChange({ ...item, text: e.target.value })} />
          <div className="comment-actions">
            <button className="btn btn-small" onClick={() => onChange({ ...item, done: !item.done || undefined })}>
              {item.done ? 'Reopen' : 'Resolve'}
            </button>
            <button className="btn btn-small btn-primary" onClick={onStopEdit}>
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}

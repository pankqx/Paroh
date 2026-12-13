import { Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { MeaningHit } from '../../../shared/localAi';
import type { AudioLog } from '../../../shared/types/AudioLog';
import type { BoardSummary } from '../../../shared/types/Board';
import type { EntrySummary } from '../../../shared/types/Entry';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import type { Task } from '../../../shared/types/Task';
import type { Navigate } from '../../app/App';
import { formatLongDate } from '../../domain/dates';
import { AI_CHANGED, useAiFeature } from '../../hooks/useAiStatus';

type Kind = 'Notes' | 'Voice' | 'Pages' | 'Boards' | 'Journal' | 'Tasks';
const FILTERS = ['All', 'Notes', 'Voice', 'Pages', 'Boards', 'Journal', 'Tasks', 'Starred'] as const;
type Filter = (typeof FILTERS)[number];
const TINT: Record<Kind, string> = { Notes: 'var(--tint-notepad)', Voice: 'var(--tint-audio)', Pages: 'var(--tint-pages)', Boards: 'var(--tint-boards)', Journal: 'var(--tint-journal)', Tasks: 'var(--tint-tasks)' };

type Preview =
  | { type: 'lines'; lines: string[] }
  | { type: 'quote'; text: string }
  | { type: 'wave'; seed: number; seconds?: number; text?: string }
  | { type: 'board'; board: BoardSummary }
  | { type: 'tasks'; items: { text: string; done: boolean }[] };

interface Item {
  key: string;
  kind: Kind;
  title: string;
  /** For sorting, newest first. */
  at: string;
  when: string;
  /** Everything searchable, in lower case. */
  haystack: string;
  starred: boolean;
  preview: Preview;
  go: () => void;
}

interface Data {
  entries: EntrySummary[];
  notes: NoteListItem[];
  pages: PageSummary[];
  boards: BoardSummary[];
  audio: AudioLog[];
  tasks: Task[];
}

function relative(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  if (days === 0) return iso.length === 10 ? 'Today' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

/** Builds one list of everything, newest first. */
export function libraryItems(d: Data, onNavigate: Navigate): Item[] {
  const items: Item[] = [];
  for (const e of d.entries)
    items.push({ key: `entry:${e.date}`, kind: 'Journal', title: e.title || formatLongDate(e.date), at: `${e.date}T23:59:59`, when: relative(e.date), haystack: `${e.title} ${e.excerpt} ${e.tags.join(' ')}`.toLowerCase(), starred: false, preview: { type: 'quote', text: e.excerpt }, go: () => onNavigate({ name: 'editor', date: e.date }) });
  for (const n of d.notes) {
    if (n.archived) continue;
    items.push({ key: `note:${n.id}`, kind: 'Notes', title: n.title || 'Untitled note', at: n.updatedAt, when: relative(n.updatedAt), haystack: `${n.title} ${n.text} ${n.tags.join(' ')}`.toLowerCase(), starred: n.pinned, preview: { type: 'lines', lines: n.text.split('\n').filter((l) => l.trim()).slice(0, 4) }, go: () => onNavigate({ name: 'notepad', id: n.id }) });
  }
  for (const p of d.pages) {
    if (p.trashedAt || p.template) continue;
    items.push({ key: `page:${p.id}`, kind: 'Pages', title: p.title || 'Untitled page', at: p.updatedAt, when: relative(p.updatedAt), haystack: `${p.title} ${p.text}`.toLowerCase(), starred: p.favourite, preview: { type: 'lines', lines: p.text.split(/(?<=[.!?])\s+|\n/).filter((l) => l.trim()).slice(0, 3) }, go: () => onNavigate({ name: 'pages', id: p.id }) });
  }
  for (const b of d.boards) items.push({ key: `board:${b.id}`, kind: 'Boards', title: b.title, at: b.updatedAt, when: relative(b.updatedAt), haystack: b.title.toLowerCase(), starred: false, preview: { type: 'board', board: b }, go: () => onNavigate({ name: 'boards', id: b.id }) });
  for (const a of d.audio)
    items.push({ key: `audio:${a.id}`, kind: 'Voice', title: a.title || 'Voice note', at: a.createdAt, when: relative(a.createdAt), haystack: `${a.title} ${a.transcript ?? ''}`.toLowerCase(), starred: false, preview: { type: 'wave', seed: [...a.id].reduce((n, c) => n + c.charCodeAt(0), 0), seconds: a.durationSeconds, text: a.transcript?.slice(0, 140) }, go: () => onNavigate({ name: 'audio' }) });
  // Tasks come as two cards, open and recently done, rather than one card each.
  const open = d.tasks.filter((t) => !t.done);
  const done = d.tasks.filter((t) => t.done).sort((a, b) => ((a.doneDate ?? '') < (b.doneDate ?? '') ? 1 : -1));
  if (open.length) {
    const latest = open.map((t) => t.createdDate).sort().at(-1)!;
    items.push({ key: 'tasks:open', kind: 'Tasks', title: `${open.length} open ${open.length === 1 ? 'task' : 'tasks'}`, at: `${latest}T12:00:00`, when: relative(latest), haystack: open.map((t) => t.text).join(' ').toLowerCase(), starred: false, preview: { type: 'tasks', items: open.slice(0, 5).map((t) => ({ text: t.text, done: false })) }, go: () => onNavigate({ name: 'todo' }) });
  }
  if (done.length) {
    const latest = done[0].doneDate ?? done[0].createdDate;
    items.push({ key: 'tasks:done', kind: 'Tasks', title: 'Done lately', at: `${latest}T12:00:00`, when: relative(latest), haystack: done.map((t) => t.text).join(' ').toLowerCase(), starred: false, preview: { type: 'tasks', items: done.slice(0, 5).map((t) => ({ text: t.text, done: true })) }, go: () => onNavigate({ name: 'todo' }) });
  }
  return items.sort((a, b) => (a.at < b.at ? 1 : -1));
}

/**
 * Library: everything written, said, planned and drawn, in one place. Search by words, or by meaning
 * (Ollama on this computer, when Ask Paroh is turned on).
 */
export function LibraryPage({ onNavigate }: { onNavigate: Navigate }) {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const [meaning, setMeaning] = useState(false);
  const [hits, setHits] = useState<{ query: string; hits: MeaningHit[] } | { query: string; error: string } | null>(null);
  const askOn = useAiFeature('ask-notes');

  useEffect(() => {
    let live = true;
    const list = <T,>(r: { ok: true; value: T[] } | { ok: false; error: string }) => (r.ok ? r.value : []);
    void Promise.all([window.paroh.entries.list(), window.paroh.notes.list(), window.paroh.pages.list(), window.paroh.boards.list(), window.paroh.audio.list(), window.paroh.tasks.list()]).then(([entries, notes, pages, boards, audio, tasks]) => {
      if (live) setData({ entries: list(entries), notes: list(notes), pages: list(pages), boards: list(boards), audio: list(audio), tasks: list(tasks) });
    });
    return () => {
      live = false;
    };
  }, []);

  // Search by meaning waits for a pause in typing, then asks the local embedding model.
  const q = query.trim();
  useEffect(() => {
    if (!meaning || !q) return;
    let live = true;
    const t = window.setTimeout(() => {
      void window.paroh.localAi.search(q, 24).then((r) => live && setHits(r.ok ? { query: q, hits: r.value } : { query: q, error: r.error }));
    }, 450);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [meaning, q]);

  const items = useMemo(() => (data ? libraryItems(data, onNavigate) : []), [data, onNavigate]);
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const searching = meaning && q;
  const current = searching && hits && hits.query === q ? hits : null;
  const shown = useMemo(() => {
    if (searching) {
      if (!current || 'error' in current) return [];
      return current.hits.map((h) => ({ item: byKey.get(`${h.kind}:${h.id}`), hit: h })).filter((x): x is { item: Item; hit: MeaningHit } => !!x.item && (filter === 'All' || (filter === 'Starred' ? x.item.starred : x.item.kind === filter)));
    }
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => (filter === 'All' || (filter === 'Starred' ? i.starred : i.kind === filter)) && words.every((w) => i.haystack.includes(w) || i.title.toLowerCase().includes(w))).map((item) => ({ item, hit: null as MeaningHit | null }));
  }, [searching, current, byKey, items, filter, q]);

  const counters = data
    ? [
        ['Notes', data.notes.filter((n) => !n.archived).length, TINT.Notes],
        ['Voice minutes', Math.round(data.audio.reduce((n, a) => n + (a.durationSeconds ?? 0), 0) / 60), TINT.Voice],
        ['Pages', data.pages.filter((p) => !p.trashedAt && !p.template).length, TINT.Pages],
        ['Boards', data.boards.length, TINT.Boards],
        ['Journal days', data.entries.length, TINT.Journal],
      ]
    : [];

  async function turnOnMeaning() {
    const r = await window.paroh.settings.setAiFeature('ask-notes', true);
    if (r.ok) {
      window.dispatchEvent(new Event(AI_CHANGED));
      setMeaning(true);
    }
  }

  return (
    <div className="library">
      <header className="lib-header">
        <div>
          <h1 className="lib-title">Library</h1>
          <p className="lib-sub">Everything you’ve written, said, planned and drawn. One search.</p>
        </div>
        <div className="lib-counters">
          {counters.map(([k, v, t]) => (
            <div key={k as string} className="lib-counter" style={{ '--t': t } as CSSProperties}>
              <span className="lib-counter-v">{(v as number).toLocaleString()}</span>
              <span className="lib-counter-k">{k}</span>
            </div>
          ))}
        </div>
      </header>

      <div className="lib-searchrow">
        <label className={`lib-searchbox ${meaning ? 'meaning' : ''}`}>
          {meaning ? <Sparkles size={17} aria-hidden="true" /> : <Search size={17} aria-hidden="true" />}
          <input type="search" placeholder={meaning ? 'Describe what you’re looking for…' : 'Search everything…'} aria-label={meaning ? 'Search by meaning' : 'Search by words'} value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && (
            <button className="icon-btn small" aria-label="Clear the search" onClick={() => setQuery('')}>
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
        <button className={`lib-meaning ${meaning ? 'on' : ''}`} aria-pressed={meaning} onClick={() => (askOn === false && !meaning ? void turnOnMeaning() : setMeaning((m) => !m))} title={askOn === false ? 'Turns on Ask Paroh and search by meaning (Ollama on this computer)' : 'Find things that mean the same, not just the same words'}>
          <Sparkles size={15} aria-hidden="true" />
          By meaning
        </button>
      </div>

      <div className="lib-filters" role="tablist" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={`lib-filter ${filter === f ? 'on' : ''}`} style={{ '--t': f === 'All' || f === 'Starred' ? 'var(--accent)' : TINT[f] } as CSSProperties} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      {searching && !current && <p className="lib-note">Looking by meaning…</p>}
      {current && 'error' in current && <p className="lib-note error-text">{current.error}</p>}
      {data && !shown.length && !(searching && !current) && !(current && 'error' in current) && <p className="lib-note">{q ? 'Nothing matches that yet.' : 'Nothing here yet.'}</p>}
      {searching && current && !('error' in current) && <p className="lib-note">Search by meaning covers your journal, notes and pages.</p>}

      <div className="lib-grid">
        {shown.map(({ item, hit }) => (
          <button key={item.key} className="lib-card" style={{ '--t': TINT[item.kind] } as CSSProperties} onClick={item.go}>
            <span className="lib-card-top">
              <span className="lib-kind">
                <span className="lib-kind-dot" aria-hidden="true" />
                {item.kind}
              </span>
              <span className="lib-when">{hit ? `${Math.round(hit.score * 100)}% match` : item.when}</span>
            </span>
            <span className="lib-card-title">{item.title}</span>
            {hit ? <span className="lib-quote">{hit.snippet.slice(0, 220)}</span> : <PreviewView preview={item.preview} />}
          </button>
        ))}
      </div>
    </div>
  );
}

function PreviewView({ preview }: { preview: Preview }) {
  switch (preview.type) {
    case 'lines':
      return preview.lines.length ? (
        <span className="lib-lines">
          {preview.lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </span>
      ) : null;
    case 'quote':
      return preview.text ? <span className="lib-quote">“{preview.text}”</span> : null;
    case 'wave':
      return (
        <span className="lib-wave-wrap">
          <span className="lib-wave" aria-hidden="true">
            {Array.from({ length: 28 }, (_, i) => (
              <span key={i} style={{ height: `${18 + Math.abs(Math.sin((i + preview.seed) * 0.7)) * 70}%` }} />
            ))}
          </span>
          {preview.seconds ? <span className="lib-dur">{`${Math.floor(preview.seconds / 60)}:${String(Math.round(preview.seconds % 60)).padStart(2, '0')}`}</span> : null}
          {preview.text && <span className="lib-quote small">{preview.text}</span>}
        </span>
      );
    case 'board': {
      const b = preview.board;
      if (!b.preview.length) return <span className="lib-board empty" />;
      const minX = Math.min(...b.preview.map((p) => p.x));
      const minY = Math.min(...b.preview.map((p) => p.y));
      const maxX = Math.max(...b.preview.map((p) => p.x + p.w));
      const maxY = Math.max(...b.preview.map((p) => p.y + p.h));
      const pad = Math.max(maxX - minX, maxY - minY) * 0.06;
      return (
        <svg className="lib-board" viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {b.preview.map((p, i) => (
            <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={Math.min(p.w, p.h) * 0.08} style={p.color && /^#/.test(p.color) ? { fill: p.color } : undefined} />
          ))}
        </svg>
      );
    }
    case 'tasks':
      return (
        <span className="lib-tasks">
          {preview.items.map((t, i) => (
            <span key={i} className={t.done ? 'done' : ''}>
              <span className="lib-check" aria-hidden="true" />
              {t.text}
            </span>
          ))}
        </span>
      );
  }
}

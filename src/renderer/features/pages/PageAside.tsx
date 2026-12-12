import { BookOpen, FileText, NotebookPen, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PageBacklink, PageSummary } from '../../../shared/types/Page';
import { normalizeLinkTarget } from '../../../shared/wikilinks';
import type { PageMeta } from './PageView';
import { usePagesEnv } from './pagesContext';

interface GraphNode {
  key: string;
  label: string;
  kind: 'page' | 'note' | 'entry';
  id: string;
  /** Linked from this page (out) or linking here (in). */
  dir: 'out' | 'in';
}

/** The right column: what's on this page, what links here, a small map of both, and earlier versions. */
export function PageAside({ meta, pages }: { meta: PageMeta | null; pages: PageSummary[] }) {
  const env = usePagesEnv();
  const [links, setLinks] = useState<PageBacklink[]>([]);
  const [confirm, setConfirm] = useState<string | null>(null);
  const pageId = meta?.page.id;
  const updated = meta?.page.updatedAt;

  useEffect(() => {
    if (!pageId) return;
    let live = true;
    void window.paroh.pages.backlinks(pageId).then((r) => live && r.ok && setLinks(r.value));
    return () => {
      live = false;
    };
  }, [pageId, updated]);

  if (!meta) return <aside className="pg-aside" aria-label="About this page" />;
  const summary = pages.find((p) => p.id === meta.page.id);
  const open = (b: { kind: string; id: string }) => (b.kind === 'page' ? env.openPage(b.id, 'here') : b.kind === 'note' ? env.openNote(b.id) : env.openEntry(b.id));

  // The map: pages this one links to, and everything that links here.
  const outgoing: GraphNode[] = (summary?.links ?? [])
    .map((key) => pages.find((p) => !p.trashedAt && (normalizeLinkTarget(p.title) === key || p.id === key)))
    .filter((p): p is PageSummary => !!p && p.id !== meta.page.id)
    .map((p) => ({ key: `out-${p.id}`, label: p.title || 'Untitled', kind: 'page', id: p.id, dir: 'out' }));
  const incoming: GraphNode[] = links.filter((b) => !outgoing.some((o) => o.kind === b.kind && o.id === b.id)).map((b) => ({ key: `in-${b.kind}-${b.id}`, label: b.title, kind: b.kind, id: b.id, dir: 'in' }));
  const nodes = [...outgoing, ...incoming].slice(0, 10);

  return (
    <aside className="pg-aside" aria-label="About this page">
      <section>
        <h2 className="pg-aside-head">On this page</h2>
        {meta.outline.length ? (
          <ul className="pg-outline">
            {meta.outline.map((o) => (
              <li key={`${o.pos}-${o.label}`} style={{ paddingLeft: o.kind === 'heading' ? (o.level - 1) * 12 : 12 }}>
                <button onClick={() => meta.scrollTo(o.pos)} title={o.label}>
                  <span className="pg-outline-label">{o.label}</span>
                  {o.kind !== 'heading' && <span className="pg-outline-kind">{o.kind}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">Headings, callouts, toggles and databases show up here.</p>
        )}
      </section>

      <section>
        <h2 className="pg-aside-head">Backlinks · {links.length}</h2>
        {links.length ? (
          <ul className="pg-backlinks">
            {links.map((b) => (
              <li key={`${b.kind}-${b.id}`}>
                <button onClick={() => open(b)}>
                  {b.kind === 'page' ? <FileText size={13} aria-hidden="true" /> : b.kind === 'note' ? <NotebookPen size={13} aria-hidden="true" /> : <BookOpen size={13} aria-hidden="true" />}
                  <span>
                    {b.kind === 'entry' ? 'Journal · ' : b.kind === 'note' ? 'Note · ' : ''}
                    {b.title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">
            Nothing links here yet. Write <code>[[{meta.page.title || 'this page'}]]</code> in a page, a note or your journal.
          </p>
        )}
      </section>

      <section>
        <h2 className="pg-aside-head">Graph</h2>
        <svg viewBox="0 0 200 140" width="100%" className="pg-graph" role="img" aria-label={`Map of ${nodes.length} linked items`}>
          {nodes.map((n, i) => {
            const a = (i / Math.max(nodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
            const x = 100 + Math.cos(a) * 66;
            const y = 70 + Math.sin(a) * 50;
            return (
              <g key={n.key} className={`pg-graph-node ${n.kind} ${n.dir}`} onClick={() => open(n)} role="button" tabIndex={0} aria-label={`Open ${n.label}`} onKeyDown={(e) => e.key === 'Enter' && open(n)}>
                <line x1="100" y1="70" x2={x} y2={y} />
                <circle cx={x} cy={y} r={n.dir === 'out' ? 6 : 5} />
                <text x={x} y={y + (y > 70 ? 15 : -9)} textAnchor="middle">
                  {n.label.length > 14 ? `${n.label.slice(0, 13)}…` : n.label}
                </text>
              </g>
            );
          })}
          <circle cx="100" cy="70" r="10" className="pg-graph-center" />
        </svg>
        {!nodes.length && <p className="small muted">Link pages with [[ and they appear here.</p>}
      </section>

      <section>
        <h2 className="pg-aside-head">History</h2>
        {meta.page.history.length ? (
          <ul className="pg-history">
            {meta.page.history.map((v) => (
              <li key={v.at}>
                <span>
                  {when(v.at)}
                  <span className="muted"> · {v.body.split(/\s+/).filter(Boolean).length} words</span>
                </span>
                {confirm === v.at ? (
                  <button
                    className="btn btn-small btn-primary"
                    onClick={() => {
                      setConfirm(null);
                      void meta.restore(v.at);
                    }}
                  >
                    Restore
                  </button>
                ) : (
                  <button className="icon-btn small" aria-label={`Restore the version from ${when(v.at)}`} onClick={() => setConfirm(v.at)}>
                    <RotateCcw size={13} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">Earlier versions are kept every ten minutes or so while you write.</p>
        )}
      </section>
      <p className="pg-aside-foot small muted">Saved as Markdown in your Paroh folder, under pages/.</p>
    </aside>
  );
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const y = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`;
}

import { ChevronRight, Copy, Database as DbIcon, Ellipsis, FilePlus2, Plus, Star, StarOff, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DatabaseSummary } from '../../../shared/types/Database';
import type { PageSummary } from '../../../shared/types/Page';
import { BUILT_IN_TEMPLATES, type BuiltInTemplate } from './templates';

interface Props {
  pages: PageSummary[];
  databases: DatabaseSummary[];
  activeId: string | null;
  onOpen: (id: string, where?: 'here' | 'tab' | 'split') => void;
  onNewPage: (parent: string | null) => void;
  onNewFromTemplate: (t: BuiltInTemplate | PageSummary) => void;
  onNewDatabase: () => void;
  onMove: (id: string, parent: string | null, index: number) => void;
  onFavourite: (id: string, on: boolean) => void;
  onDuplicate: (id: string, asTemplate: boolean) => void;
  onTrash: (id: string) => void;
}

const OPEN_KEY = 'paroh.pages.open';
function readOpen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

const titleOf = (p: PageSummary) => p.title.trim() || 'Untitled';

/** The left column: favourites, the page tree, databases, templates and the trash. */
export function PageTree({ pages, databases, activeId, onOpen, onNewPage, onNewFromTemplate, onNewDatabase, onMove, onFavourite, onDuplicate, onTrash }: Props) {
  const [open, setOpen] = useState<Set<string>>(readOpen);
  const [menu, setMenu] = useState<string | null>(null);
  const [newMenu, setNewMenu] = useState(false);
  const [drop, setDrop] = useState<{ id: string; where: 'before' | 'inside' } | null>(null);

  const live = pages.filter((p) => !p.trashedAt && !p.template);
  const children = (parent: string | null) => live.filter((p) => p.parent === parent).sort((a, b) => a.order - b.order);
  const favourites = live.filter((p) => p.favourite);
  const templates = pages.filter((p) => p.template && !p.trashedAt);
  const trashed = pages.filter((p) => p.trashedAt).length;

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
      } catch {
        // Remembered for this session only.
      }
      return next;
    });

  // The page you are on is always visible: its parents stay open.
  const ancestors = new Set<string>();
  for (let at = pages.find((p) => p.id === activeId)?.parent ?? null; at && !ancestors.has(at); at = pages.find((p) => p.id === at)?.parent ?? null) ancestors.add(at);

  const row = (p: PageSummary, depth: number, inFavourites = false) => {
    const kids = inFavourites ? [] : children(p.id);
    const isOpen = open.has(p.id) || ancestors.has(p.id);
    const key = `${inFavourites ? 'fav' : 'tree'}-${p.id}`;
    return (
      <li key={key}>
        <div
          className={`pg-node ${activeId === p.id ? 'on' : ''} ${drop?.id === p.id ? `drop-${drop.where}` : ''}`}
          style={{ paddingLeft: 6 + depth * 14 }}
          draggable={!inFavourites}
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-paroh-page', p.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('application/x-paroh-page') || inFavourites) return;
            e.preventDefault();
            const box = e.currentTarget.getBoundingClientRect();
            setDrop({ id: p.id, where: e.clientY - box.top < box.height * 0.3 ? 'before' : 'inside' });
          }}
          onDragLeave={() => setDrop((d) => (d?.id === p.id ? null : d))}
          onDrop={(e) => {
            const id = e.dataTransfer.getData('application/x-paroh-page');
            const where = drop?.where ?? 'inside';
            setDrop(null);
            if (!id || id === p.id) return;
            if (where === 'inside') {
              onMove(id, p.id, children(p.id).length);
              if (!open.has(p.id)) toggle(p.id);
            } else onMove(id, p.parent, children(p.parent).filter((x) => x.id !== id).findIndex((x) => x.id === p.id));
          }}
        >
          <button className={`pg-caret ${isOpen ? 'open' : ''}`} aria-label={isOpen ? 'Close' : 'Open'} onClick={() => toggle(p.id)} tabIndex={kids.length ? 0 : -1} style={{ visibility: kids.length ? 'visible' : 'hidden' }}>
            <ChevronRight size={13} aria-hidden="true" />
          </button>
          <button className="pg-node-main" aria-current={activeId === p.id ? 'page' : undefined} onClick={(e) => onOpen(p.id, e.ctrlKey || e.metaKey ? 'tab' : e.altKey ? 'split' : 'here')} title={titleOf(p)}>
            <span className="pg-dot" style={{ background: `var(--tint-${p.tint})` }} aria-hidden="true" />
            <span className="pg-node-title">{titleOf(p)}</span>
          </button>
          <span className="pg-node-tools">
            {!inFavourites && (
              <button className="icon-btn small" aria-label={`New page inside ${titleOf(p)}`} title="New page inside" onClick={() => onNewPage(p.id)}>
                <Plus size={13} aria-hidden="true" />
              </button>
            )}
            <button className="icon-btn small" aria-label={`More for ${titleOf(p)}`} aria-expanded={menu === key} onClick={() => setMenu((m) => (m === key ? null : key))}>
              <Ellipsis size={13} aria-hidden="true" />
            </button>
          </span>
        </div>
        {menu === key && (
          <Menu onClose={() => setMenu(null)}>
            <button onClick={() => onOpen(p.id, 'tab')}>Open in a new tab</button>
            <button onClick={() => onOpen(p.id, 'split')}>Open beside this one</button>
            <button onClick={() => onFavourite(p.id, !p.favourite)}>
              {p.favourite ? <StarOff size={13} aria-hidden="true" /> : <Star size={13} aria-hidden="true" />} {p.favourite ? 'Remove from favourites' : 'Add to favourites'}
            </button>
            <button onClick={() => onDuplicate(p.id, false)}>
              <Copy size={13} aria-hidden="true" /> Duplicate
            </button>
            <button onClick={() => onDuplicate(p.id, true)}>
              <FilePlus2 size={13} aria-hidden="true" /> Save as a template
            </button>
            {p.parent && <button onClick={() => onMove(p.id, null, children(null).length)}>Move to the top</button>}
            <button className="danger" onClick={() => onTrash(p.id)}>
              <Trash2 size={13} aria-hidden="true" /> Move to the trash
            </button>
          </Menu>
        )}
        {kids.length > 0 && isOpen && (
          <ul className="pg-nodes">
            {kids.map((k) => row(k, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <aside className="pg-tree" aria-label="Pages">
      <h1 className="pg-tree-title">Pages</h1>
      {favourites.length > 0 && (
        <>
          <p className="pg-tree-head">Favourites</p>
          <ul className="pg-nodes" aria-label="Favourites">
            {favourites.map((p) => row(p, 0, true))}
          </ul>
        </>
      )}
      <p className="pg-tree-head">Workspace</p>
      <ul
        className="pg-nodes"
        aria-label="Workspace"
        onDragOver={(e) => e.dataTransfer.types.includes('application/x-paroh-page') && e.preventDefault()}
        onDrop={(e) => {
          // Dropped on empty space: to the end of the top level.
          if ((e.target as HTMLElement).closest('.pg-node')) return;
          const id = e.dataTransfer.getData('application/x-paroh-page');
          if (id) onMove(id, null, children(null).filter((x) => x.id !== id).length);
        }}
      >
        {children(null).map((p) => row(p, 0))}
        {!children(null).length && <li className="pg-tree-empty small muted">No pages yet.</li>}
      </ul>
      <p className="pg-tree-head">
        Databases
        <button className="icon-btn small" aria-label="New database" title="New database" onClick={onNewDatabase}>
          <Plus size={13} aria-hidden="true" />
        </button>
      </p>
      <ul className="pg-nodes" aria-label="Databases">
        {databases.map((d) => (
          <li key={d.id}>
            <button className={`pg-node pg-node-main solo ${activeId === `db:${d.id}` ? 'on' : ''}`} onClick={(e) => onOpen(`db:${d.id}`, e.ctrlKey || e.metaKey ? 'tab' : 'here')}>
              <DbIcon size={13} aria-hidden="true" />
              <span className="pg-node-title">{d.title || 'Untitled database'}</span>
              <span className="pg-count">{d.rows}</span>
            </button>
          </li>
        ))}
        {!databases.length && <li className="pg-tree-empty small muted">Type “/database” on a page.</li>}
      </ul>
      <p className="pg-tree-head">More</p>
      <ul className="pg-nodes" aria-label="Templates and trash">
        {templates.map((t) => (
          <li key={t.id}>
            <button className={`pg-node pg-node-main solo ${activeId === t.id ? 'on' : ''}`} onClick={() => onOpen(t.id)}>
              <FilePlus2 size={13} aria-hidden="true" />
              <span className="pg-node-title">{titleOf(t)}</span>
              <span className="pg-count">template</span>
            </button>
          </li>
        ))}
        <li>
          <button className={`pg-node pg-node-main solo ${activeId === 'trash' ? 'on' : ''}`} onClick={() => onOpen('trash')}>
            <Trash2 size={13} aria-hidden="true" />
            <span className="pg-node-title">Trash</span>
            {trashed > 0 && <span className="pg-count">{trashed}</span>}
          </button>
        </li>
      </ul>
      <div className="pg-new-wrap">
        <button className="pg-new" onClick={() => onNewPage(null)}>
          <Plus size={15} aria-hidden="true" /> New page
        </button>
        <button className="pg-new more" aria-label="New page from a template" aria-expanded={newMenu} onClick={() => setNewMenu((o) => !o)}>
          <ChevronRight size={14} aria-hidden="true" className={newMenu ? 'up' : ''} />
        </button>
        {newMenu && (
          <Menu onClose={() => setNewMenu(false)} up>
            <p className="pg-menu-head">Start from</p>
            {BUILT_IN_TEMPLATES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setNewMenu(false);
                  onNewFromTemplate(t);
                }}
              >
                <span className="pg-dot" style={{ background: `var(--tint-${t.tint})` }} aria-hidden="true" />
                <span>
                  {t.name} <span className="muted small">· {t.hint}</span>
                </span>
              </button>
            ))}
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setNewMenu(false);
                  onNewFromTemplate(t);
                }}
              >
                <FilePlus2 size={13} aria-hidden="true" /> {titleOf(t)} <span className="muted small">· yours</span>
              </button>
            ))}
          </Menu>
        )}
      </div>
    </aside>
  );
}

function Menu({ children, onClose, up = false }: { children: React.ReactNode; onClose: () => void; up?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    // Next tick, so the click that opened the menu doesn't close it.
    const t = window.setTimeout(() => document.addEventListener('mousedown', away));
    document.addEventListener('keydown', esc);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  return (
    <div ref={ref} className={`pg-menu ${up ? 'up' : ''}`} onClick={(e) => (e.target as HTMLElement).closest('button') && onClose()}>
      {children}
    </div>
  );
}

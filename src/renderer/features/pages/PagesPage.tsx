import { Columns2, Database as DbIcon, FileText, PanelLeft, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DatabaseSummary } from '../../../shared/types/Database';
import type { Page, PageSummary } from '../../../shared/types/Page';
import type { Navigate } from '../../app/App';
import { DatabaseView } from './database/DatabaseView';
import { flushDatabases, onDatabaseSaved } from './database/dbCache';
import { PageAside } from './PageAside';
import { PageTree } from './PageTree';
import { PageView, type PageMeta } from './PageView';
import { PagesContext, type PagesEnv } from './pagesContext';
import { BUILT_IN_TEMPLATES, fillProperties, type BuiltInTemplate } from './templates';

interface Props {
  openId?: string;
  onNavigate: Navigate;
  /** Shown inside Notes: the page tree folds into a drawer, since the Notes list sits on the left. */
  embedded?: boolean;
  /** In Notes the tab row above holds notes and pages together, so this page's own tabs hide. */
  sharedTabs?: boolean;
  /** Told whenever the list of pages changes, so the Notes list keeps titles in step. */
  onPagesChange?: (pages: PageSummary[]) => void;
  /** Drawn at the end of the tab bar for the page in front (Notes puts its folder picker here). */
  tabsExtra?: (pageId: string | null) => ReactNode;
  /** The page details on the right (outline, backlinks, history). Hidden from the top bar or Ctrl+Shift+\. */
  aside?: boolean;
}

/** A tab holds a page id, `db:<id>` for a database on its own, or `trash`. */
type TabId = string;
const TABS_KEY = 'paroh.pages.tabs';
const MAX_TABS = 8;

function readTabs(): { tabs: TabId[]; active: TabId | null } {
  try {
    const v = JSON.parse(localStorage.getItem(TABS_KEY) ?? '{}') as { tabs?: unknown; active?: unknown };
    const tabs = Array.isArray(v.tabs) ? v.tabs.filter((t): t is string => typeof t === 'string').slice(0, MAX_TABS) : [];
    return { tabs, active: typeof v.active === 'string' && tabs.includes(v.active) ? v.active : (tabs[0] ?? null) };
  } catch {
    return { tabs: [], active: null };
  }
}

/**
 * Pages (Make side): a Notion-like workspace. The tree on the left, tabs and an optional second page
 * beside the first, and the page's outline, backlinks, graph and history on the right.
 */
export function PagesPage({ openId, onNavigate, embedded = false, sharedTabs = false, onPagesChange, tabsExtra, aside = true }: Props) {
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [databases, setDatabases] = useState<DatabaseSummary[]>([]);
  const [boards, setBoards] = useState<{ id: string; title: string }[]>([]);
  const [notes, setNotes] = useState<{ id: string; title: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [{ tabs, active }, setTabState] = useState(readTabs);
  const [split, setSplit] = useState<TabId | null>(null);
  const [pane, setPane] = useState<'main' | 'split'>('main');
  const [meta, setMeta] = useState<PageMeta | null>(null);
  // In a narrow window the tree is a drawer.
  const [treeOpen, setTreeOpen] = useState(false);
  // A stable list, so a page's effects don't run again on every render here.
  const dbNames = useMemo(() => databases.map((d) => ({ id: d.id, title: d.title })), [databases]);
  const handledOpen = useRef<string | undefined>(undefined);
  // The page made a moment ago, so its title gets the caret instead of the button that made it.
  const [fresh, setFresh] = useState<string | null>(null);
  const tellPages = useRef(onPagesChange);
  useEffect(() => {
    tellPages.current = onPagesChange;
  }, [onPagesChange]);
  useEffect(() => {
    if (pages) tellPages.current?.(pages);
  }, [pages]);

  const reload = useCallback(async () => {
    const [p, d] = await Promise.all([window.paroh.pages.list(), window.paroh.databases.list()]);
    if (p.ok) setPages(p.value);
    else setError(p.error);
    if (d.ok) setDatabases(d.value);
  }, []);

  useEffect(() => {
    let live = true;
    void Promise.all([window.paroh.pages.list(), window.paroh.databases.list(), window.paroh.boards.list(), window.paroh.notes.list()]).then(([p, d, b, n]) => {
      if (!live) return;
      if (p.ok) setPages(p.value);
      else setError(p.error);
      if (d.ok) setDatabases(d.value);
      if (b.ok) setBoards(b.value.map((x) => ({ id: x.id, title: x.title })));
      if (n.ok) setNotes(n.value.filter((x) => !x.archived).map((x) => ({ id: x.id, title: x.title || x.text.split('\n')[0].slice(0, 60) })));
    });
    // Names and row counts in the tree and tabs follow edits made in any database view.
    const stop = onDatabaseSaved((db) =>
      setDatabases((list) => list.map((d) => (d.id === db.id ? { ...d, title: db.title, rows: db.rows.length, updatedAt: db.updatedAt } : d))),
    );
    return () => {
      live = false;
      stop();
      flushDatabases();
    };
  }, []);

  const setTabs = useCallback((next: { tabs: TabId[]; active: TabId | null }) => {
    setTabState(next);
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(next));
    } catch {
      // Remembered for this session only.
    }
  }, []);

  /** Opens a page here (in the pane you are in), in a new tab, or beside this one. */
  const openPage = useCallback(
    (id: TabId, where: 'here' | 'tab' | 'split' = 'here') => {
      if (where === 'split' || (where === 'here' && pane === 'split' && split)) {
        setSplit(id === active ? null : id);
        setPane('split');
        return;
      }
      let list = tabs;
      let on = active;
      if (list.includes(id)) on = id;
      else if (where === 'tab' || !on) {
        list = [...list, id].slice(-MAX_TABS);
        on = id;
      } else {
        list = list.map((t) => (t === on ? id : t));
        on = id;
      }
      setTabs({ tabs: list, active: on });
      setPane('main');
      if (split === id) setSplit(null);
    },
    [tabs, active, pane, split, setTabs],
  );

  // Opened from somewhere else in Paroh (Ctrl K, Home, a link).
  useEffect(() => {
    if (!openId || handledOpen.current === openId) return;
    handledOpen.current = openId;
    openPage(openId, 'here');
    // A page made elsewhere just now (Ctrl K → New page) isn't in the list yet, so read the list again.
    void reload();
  }, [openId, openPage, reload]);

  const closeTab = (id: TabId) => {
    const at = tabs.indexOf(id);
    const list = tabs.filter((t) => t !== id);
    setTabs({ tabs: list, active: active === id ? (list[Math.max(0, at - 1)] ?? null) : active });
  };

  const env: PagesEnv = useMemo(
    () => ({
      pages: pages ?? [],
      boards,
      notes,
      openPage,
      openBoard: (id) => onNavigate({ name: 'boards', id }),
      openNote: (id) => onNavigate({ name: 'notepad', id }),
      openEntry: (date) => onNavigate({ name: 'editor', date }),
      createSubPage: async (parent, title = '') => {
        const r = await window.paroh.pages.create({ parent, title });
        if (!r.ok) {
          setError(r.error);
          return null;
        }
        await reload();
        return { id: r.value.id, title };
      },
      openFresh: (id) => {
        setFresh(id);
        openPage(id, 'here');
      },
    }),
    [pages, boards, notes, openPage, onNavigate, reload],
  );

  const patchSummary = useCallback((page: Page) => {
    setPages((list) =>
      (list ?? []).map((p) =>
        p.id === page.id
          ? {
              ...p,
              title: page.title,
              tint: page.tint,
              updatedAt: page.updatedAt,
              links: [...new Set([...page.body.matchAll(/\[\[([^[\]|\n]+)(?:\|[^[\]\n]+)?\]\]/g)].map((m) => m[1].trim().toLowerCase()))],
              databases: [...new Set([...page.body.matchAll(/data-database="([a-z0-9-]+)"/g)].map((m) => m[1]))],
            }
          : p,
      ),
    );
  }, []);

  async function newPage(parent: string | null, title = '') {
    const r = await window.paroh.pages.create({ parent, title });
    if (!r.ok) return setError(r.error);
    await reload();
    setFresh(r.value.id);
    openPage(r.value.id, 'here');
  }

  async function fromTemplate(t: BuiltInTemplate | PageSummary) {
    let input: Parameters<typeof window.paroh.pages.create>[0];
    if ('hint' in t) {
      let body = t.body;
      if (body.includes('{{database}}')) {
        const db = await window.paroh.databases.create(t.database ?? 'Tasks');
        body = body.replace('{{database}}', db.ok ? `<div data-database="${db.value.id}" data-view="board"></div>` : '');
      }
      input = { title: t.title, body, tint: t.tint, properties: fillProperties(t.properties), coverLabel: t.coverLabel ?? '' };
    } else {
      const full = await window.paroh.pages.load(t.id);
      if (!full.ok) return setError(full.error);
      input = { title: full.value.title, body: full.value.body, tint: full.value.tint, properties: fillProperties(full.value.properties), coverLabel: full.value.coverLabel };
    }
    const r = await window.paroh.pages.create(input);
    if (!r.ok) return setError(r.error);
    await reload();
    openPage(r.value.id, 'here');
  }

  async function newDatabase() {
    const r = await window.paroh.databases.create('Untitled database');
    if (!r.ok) return setError(r.error);
    await reload();
    openPage(`db:${r.value.id}`, 'here');
  }

  async function act(p: Promise<{ ok: true } | { ok: false; error: string }>) {
    const r = await p;
    if (!r.ok) setError(r.error);
    await reload();
  }

  async function duplicate(id: string, asTemplate: boolean) {
    const r = await window.paroh.pages.duplicate(id, asTemplate);
    if (!r.ok) return setError(r.error);
    await reload();
    openPage(r.value.id, 'here');
  }

  const createLinked = useCallback(
    async (title: string) => {
      const r = await window.paroh.pages.create({ title });
      if (!r.ok) return setError(r.error);
      await reload();
      setFresh(r.value.id);
      openPage(r.value.id, 'here');
    },
    [openPage, reload],
  );

  const titleOf = (id: TabId) => {
    if (id === 'trash') return 'Trash';
    if (id.startsWith('db:')) return databases.find((d) => `db:${d.id}` === id)?.title || 'Database';
    return pages?.find((p) => p.id === id)?.title || 'Untitled';
  };

  const renderPane = (id: TabId | null, which: 'main' | 'split') => {
    if (!id)
      return (
        <div className="pg-blank">
          {pages && pages.filter((p) => !p.trashedAt).length === 0 ? (
            <>
              <p className="pg-blank-title">Your first page.</p>
              <p className="muted">Notes, plans and projects with toggles, callouts, tables, maths and databases. Start blank or from a template.</p>
              <div className="pg-blank-actions">
                <button className="btn btn-primary btn-large" onClick={() => void newPage(null)}>
                  <Plus size={18} aria-hidden="true" /> New page
                </button>
                {BUILT_IN_TEMPLATES.slice(0, 3).map((t) => (
                  <button key={t.id} className="btn btn-large" onClick={() => void fromTemplate(t)}>
                    {t.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="muted">{which === 'split' ? 'Pick a page on the left to open it here.' : 'Pick a page on the left, or start a new one.'}</p>
          )}
        </div>
      );
    if (id === 'trash') return <TrashView pages={pages ?? []} onRestore={(pid) => void act(window.paroh.pages.restore(pid))} onRemove={(pid) => void act(window.paroh.pages.remove(pid))} onOpen={(pid) => openPage(pid, 'here')} />;
    if (id.startsWith('db:'))
      return (
        <div className="pg-dbpage" onMouseDown={() => setPane(which)}>
          <DatabaseView id={id.slice(3)} full />
          <DbFoot
            id={id.slice(3)}
            onRemoved={() => {
              closeTab(id);
              void reload();
            }}
          />
        </div>
      );
    if (pages && !pages.some((p) => p.id === id)) return <div className="pg-blank muted">This page is no longer here.</div>;
    return (
      <PageView
        key={id}
        id={id}
        focused={pane === which}
        databases={dbNames}
        onSaved={patchSummary}
        onMeta={setMeta}
        onFocus={() => setPane(which)}
        onCreateLinked={(t) => void createLinked(t)}
        fresh={id === fresh}
        onFreshUsed={() => setFresh(null)}
      />
    );
  };

  const focusedId = pane === 'split' && split ? split : active;
  // Two pages side by side need the room, so the right column folds away in split view.
  const showAside = aside && !split && !!focusedId && !focusedId.startsWith('db:') && focusedId !== 'trash';

  return (
    <PagesContext.Provider value={env}>
      <div className={`pages ${embedded ? 'embedded' : ''} ${sharedTabs ? 'shared-tabs' : ''} ${showAside ? '' : 'no-aside'} ${treeOpen ? 'tree-open' : ''}`} onKeyDown={(e) => e.key === 'Escape' && treeOpen && setTreeOpen(false)}>
        {treeOpen && <button className="pg-tree-scrim" aria-label="Close the page list" onClick={() => setTreeOpen(false)} />}
        <PageTree
          pages={pages ?? []}
          databases={databases}
          activeId={focusedId}
          onOpen={(id, where) => {
            setTreeOpen(false);
            openPage(id, where);
          }}
          onNewPage={(parent) => {
            setTreeOpen(false);
            void newPage(parent);
          }}
          onNewFromTemplate={(t) => {
            setTreeOpen(false);
            void fromTemplate(t);
          }}
          onNewDatabase={() => {
            setTreeOpen(false);
            void newDatabase();
          }}
          onMove={(id, parent, index) => void act(window.paroh.pages.move(id, parent, index))}
          onFavourite={(id, on) => void act(window.paroh.pages.setFavourite(id, on))}
          onDuplicate={(id, asTemplate) => void duplicate(id, asTemplate)}
          onTrash={(id) => {
            void act(window.paroh.pages.trash(id));
            if (tabs.includes(id)) closeTab(id);
            if (split === id) setSplit(null);
          }}
        />
        <section className="pg-main" aria-label="Open pages">
          <nav className="pg-tabs" aria-label="Open pages">
            <button className="pg-tree-btn" aria-label={embedded ? 'Show the page tree, databases and templates' : 'Show the page list'} title={embedded ? 'Page tree, databases, templates and trash' : undefined} aria-expanded={treeOpen} onClick={() => setTreeOpen((o) => !o)}>
              <PanelLeft size={16} aria-hidden="true" />
            </button>
            {tabs.map((t) => (
              <div key={t} className={`pg-tab ${t === active ? 'on' : ''}`}>
                <button aria-current={t === active ? 'page' : undefined} className="pg-tab-btn" onClick={() => openPage(t, 'here')}>
                  {t.startsWith('db:') ? <DbIcon size={13} aria-hidden="true" /> : t === 'trash' ? <Trash2 size={13} aria-hidden="true" /> : <FileText size={13} aria-hidden="true" />}
                  <span className="pg-tab-title">{titleOf(t)}</span>
                </button>
                <button className="pg-tab-x" aria-label={`Close ${titleOf(t)}`} onClick={() => closeTab(t)}>
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            ))}
            <button className="pg-tab-new" aria-label="New page in a new tab" title="New page" onClick={() => void newPage(null)}>
              <Plus size={15} aria-hidden="true" />
            </button>
            <button
              className={`pg-split-btn ${split ? 'on' : ''}`}
              aria-pressed={!!split}
              onClick={() => {
                if (split) {
                  setSplit(null);
                  setPane('main');
                } else {
                  // The page you were on before this one, if there is one, opens beside it.
                  setSplit(tabs.find((t) => t !== active) ?? 'empty');
                  setPane('split');
                }
              }}
            >
              <Columns2 size={14} aria-hidden="true" /> Split view
            </button>
            {tabsExtra?.(active && !active.startsWith('db:') && active !== 'trash' ? active : null)}
          </nav>
          {error && (
            <p className="error-text small pg-error" role="alert">
              {error}
              <button className="icon-btn small" aria-label="Dismiss" onClick={() => setError(null)}>
                <X size={13} aria-hidden="true" />
              </button>
            </p>
          )}
          <div className={`pg-panes ${split ? 'split' : ''}`}>
            <div className={`pg-pane ${pane === 'main' ? 'focused' : ''}`}>{renderPane(active, 'main')}</div>
            {split && <div className={`pg-pane ${pane === 'split' ? 'focused' : ''}`}>{renderPane(split === 'empty' ? null : split, 'split')}</div>}
          </div>
        </section>
        {showAside && <PageAside meta={meta && meta.page.id === focusedId ? meta : null} pages={pages ?? []} />}
      </div>
    </PagesContext.Provider>
  );
}

function TrashView({ pages, onRestore, onRemove, onOpen }: { pages: PageSummary[]; onRestore: (id: string) => void; onRemove: (id: string) => void; onOpen: (id: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  // Only what was trashed on its own: its children come back and go with it.
  const roots = pages.filter((p) => p.trashedAt && !pages.some((q) => q.id === p.parent && q.trashedAt === p.trashedAt));
  return (
    <div className="pg-trash">
      <h2 className="pg-trash-title">Trash</h2>
      <p className="muted small">Pages here can come back. Deleting one here removes it, the pages inside it and their history for good.</p>
      {!roots.length && <p className="muted">The trash is empty.</p>}
      <ul className="pg-trash-list">
        {roots.map((p) => {
          const inside = pages.filter((q) => q.parent === p.id && q.trashedAt).length;
          return (
            <li key={p.id} className="pg-trash-item">
              <button className="pg-trash-name" onClick={() => onOpen(p.id)}>
                <span className="pg-dot" style={{ background: `var(--tint-${p.tint})` }} aria-hidden="true" />
                {p.title || 'Untitled'}
                {inside > 0 && <span className="muted small"> · and {inside} inside</span>}
              </button>
              <button className="btn btn-small" onClick={() => onRestore(p.id)}>
                <RotateCcw size={13} aria-hidden="true" /> Restore
              </button>
              {confirm === p.id ? (
                <button
                  className="btn btn-small btn-danger"
                  onClick={() => {
                    setConfirm(null);
                    onRemove(p.id);
                  }}
                >
                  Delete for good
                </button>
              ) : (
                <button className="btn btn-small btn-ghost" onClick={() => setConfirm(p.id)}>
                  <Trash2 size={13} aria-hidden="true" /> Delete
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DbFoot({ id, onRemoved }: { id: string; onRemoved: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="pg-dbfoot small muted">
      <span>Saved in your Paroh folder, under databases/. Pages that show this database keep showing it.</span>
      {confirm ? (
        <>
          <span>Delete this database and all its rows for good?</span>
          <button
            className="btn btn-small btn-danger"
            onClick={async () => {
              const r = await window.paroh.databases.remove(id);
              if (r.ok) onRemoved();
              else setError(r.error);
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
          <Trash2 size={13} aria-hidden="true" /> Delete database
        </button>
      )}
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}

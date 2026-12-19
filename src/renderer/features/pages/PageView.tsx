import Placeholder from '@tiptap/extension-placeholder';
import { TextSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { Camera, ImagePlus, Palette, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { acceptFor } from '../../../shared/media';
import { PAGE_TINTS, type Page, type PageTint } from '../../../shared/types/Page';
import { normalizeLinkTarget } from '../../../shared/wikilinks';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { getMarkdown } from '../editor/contentExtensions';
import { PHOTO_OR_VIDEO, pickFiles, uploadMedia } from '../editor/mediaUpload';
import { CameraDialog } from '../../components/CameraDialog';
import type { SuggestionItem } from '../editor/tiptap-extensions/SuggestionList';
import { Wikilink } from '../editor/tiptap-extensions/wikilink';
import { primeDatabase } from './database/dbCache';
import { pageContentExtensions } from './editor/pageExtensions';
import { PageSlash, type SlashContext } from './editor/pageSlash';
import { usePagesEnv } from './pagesContext';
import { PageProperties } from './PageProperties';
import { CodeHelpBar } from './CodeHelpBar';
import { CodeGhost, codeContext, showGhost, type CodeContext } from './editor/codeGhost';
import { useAiFeature } from '../../hooks/useAiStatus';
import { openRoomSettings } from '../../app/roomSettingsMenu';

export interface OutlineItem {
  label: string;
  kind: 'heading' | 'callout' | 'toggle' | 'database' | 'table';
  level: number;
  pos: number;
  /** For a database, its id, so the outline can show its name. */
  ref?: string;
}

export interface PageMeta {
  page: Page;
  outline: OutlineItem[];
  scrollTo: (pos: number) => void;
  restore: (at: string) => Promise<void>;
}

interface Props {
  id: string;
  focused: boolean;
  databases: { id: string; title: string }[];
  onSaved: (page: Page) => void;
  onMeta: (meta: PageMeta | null) => void;
  onFocus: () => void;
  /** A `[[link]]` that matches nothing: make that page. */
  onCreateLinked: (title: string) => void;
  /** Just made: put the caret in the title. */
  fresh?: boolean;
  onFreshUsed?: () => void;
}

type Save = { state: 'saved'; at: string } | { state: 'pending' } | { state: 'error'; message: string };
const SAVE_DELAY_MS = 800;

function outlineOf(editor: Editor): OutlineItem[] {
  const out: OutlineItem[] = [];
  editor.state.doc.descendants((node, pos) => {
    const t = node.type.name;
    if (t === 'heading') out.push({ label: node.textContent || 'Heading', kind: 'heading', level: node.attrs.level as number, pos });
    else if (t === 'callout') out.push({ label: node.textContent.slice(0, 40) || 'Callout', kind: 'callout', level: 2, pos });
    else if (t === 'toggle') out.push({ label: (node.attrs.summary as string) || 'Toggle', kind: 'toggle', level: 2, pos });
    else if (t === 'database') out.push({ label: 'Database', kind: 'database', level: 2, pos, ref: node.attrs.id as string });
    else if (t === 'table') out.push({ label: 'Table', kind: 'table', level: 2, pos });
    return t !== 'callout' && t !== 'toggle' && t !== 'table';
  });
  return out;
}

/** One page: cover, title, properties and the body, saving itself as you go. */
export function PageView({ id, focused, databases, onSaved, onMeta, onFocus, onCreateLinked, fresh = false, onFreshUsed }: Props) {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState<Save>({ state: 'saved', at: '' });
  const env = usePagesEnv();
  const pageRef = useRef<Page | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);

  useEffect(() => {
    let live = true;
    void window.paroh.pages.load(id).then((r) => {
      if (!live) return;
      if (r.ok) {
        pageRef.current = r.value;
        setPage(r.value);
        setSave({ state: 'saved', at: r.value.updatedAt });
      } else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [id]);

  const persist = useCallback(async () => {
    window.clearTimeout(timer.current);
    const current = pageRef.current;
    if (!current || !dirty.current) return;
    dirty.current = false;
    const r = await window.paroh.pages.save(current);
    if (r.ok) {
      // Keep what was typed since; take the saved time and history.
      const latest = { ...pageRef.current!, updatedAt: r.value.updatedAt, history: r.value.history };
      pageRef.current = latest;
      setPage(latest);
      setSave({ state: 'saved', at: r.value.updatedAt });
      onSaved(latest);
    } else {
      dirty.current = !/deleted/.test(r.error);
      setSave({ state: 'error', message: r.error });
    }
  }, [onSaved]);

  const update = useCallback(
    (patch: Partial<Page>) => {
      const cur = pageRef.current;
      if (!cur) return;
      const next = { ...cur, ...patch };
      pageRef.current = next;
      setPage(next);
      dirty.current = true;
      setSave({ state: 'pending' });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void persist(), SAVE_DELAY_MS);
    },
    [persist],
  );

  // Unsaved words go to disk when the page closes or the window does.
  useEffect(() => {
    const flush = () => void persist();
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [persist]);

  if (error)
    return (
      <div className="pg-page pg-missing">
        <p className="error-text">{error}</p>
      </div>
    );
  if (!page) return <div className="pg-page muted small pg-loading">Opening…</div>;
  return <PageBody key={page.id} page={page} env={env} focused={focused} save={save} databases={databases} update={update} onMeta={onMeta} onFocus={onFocus} onCreateLinked={onCreateLinked} setPage={setPage} pageRef={pageRef} fresh={fresh} onFreshUsed={onFreshUsed} />;
}

interface BodyProps {
  page: Page;
  env: ReturnType<typeof usePagesEnv>;
  focused: boolean;
  save: Save;
  databases: { id: string; title: string }[];
  update: (patch: Partial<Page>) => void;
  onMeta: (meta: PageMeta | null) => void;
  onFocus: () => void;
  onCreateLinked: (title: string) => void;
  setPage: (p: Page) => void;
  pageRef: React.MutableRefObject<Page | null>;
  fresh: boolean;
  onFreshUsed?: () => void;
}

function PageBody({ page, env, focused, save, databases, update, onMeta, onFocus, onCreateLinked, setPage, pageRef, fresh, onFreshUsed }: BodyProps) {
  const titleRef = useRef<HTMLTextAreaElement>(null);
  // A page made a moment ago opens with the caret in its title, so typing goes there and not into
  // the button that made it (a Space or Enter on that button would make another page).
  useEffect(() => {
    if (!fresh) return;
    titleRef.current?.focus();
    onFreshUsed?.();
  }, [fresh, onFreshUsed]);
  const [message, setMessage] = useState<string | null>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [inTable, setInTable] = useState(false);
  const [inCode, setInCode] = useState(false);
  const codeHelp = useAiFeature('code-help');
  const suggest = useRef<(ctx: CodeContext) => void>(() => {});

  // The editor is made once per page; its menus read the latest lists through these refs.
  const slash = useRef<SlashContext | null>(null);
  const candidates = useRef<SuggestionItem[]>([]);
  const openLink = useRef<(t: string) => void>(() => {});
  const createLink = useRef<(t: string) => void>(() => {});
  const insertFiles = useRef<(files: File[], pos?: number) => void>(() => {});
  const [camera, setCamera] = useState(false);

  const editor = useEditor({
    extensions: [
      ...pageContentExtensions(),
      Placeholder.configure({ placeholder: ({ node }) => (node.type.name === 'heading' ? 'Heading' : 'Type “/” for blocks, “[[” to link a page…') }),
      // The callbacks run on user input, never during render, so reading the refs there is safe.
      // eslint-disable-next-line react-hooks/refs
      PageSlash.configure({ context: () => slash.current! }),
      // eslint-disable-next-line react-hooks/refs
      Wikilink.configure({
        candidates: () => candidates.current,
        onOpen: (t) => openLink.current(t),
        emptyText: 'No page with that name yet',
        onCreate: (t) => createLink.current(t),
      }),
      // eslint-disable-next-line react-hooks/refs
      CodeGhost.configure({ onSuggest: (ctx) => suggest.current(ctx) }),
    ],
    content: page.body,
    onCreate: ({ editor }) => setOutline(outlineOf(editor)),
    onUpdate: ({ editor }) => {
      update({ body: getMarkdown(editor).replace(/\s+$/, '') });
      setOutline(outlineOf(editor));
    },
    onSelectionUpdate: ({ editor }) => {
      setInTable(editor.isActive('table'));
      setInCode(editor.isActive('codeBlock'));
    },
    onFocus: () => onFocus(),
    editorProps: {
      attributes: { 'aria-label': 'Page body' },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        insertFiles.current(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (!files.length) return false;
        insertFiles.current(files);
        return true;
      },
    },
  });

  useEffect(() => {
    // Asks the quick coder model what comes next, then shows it greyed at the cursor if it hasn't moved.
    suggest.current = (ctx) => {
      if (!editor) return;
      if (codeHelp === false) return setMessage('Turn on coder models in code blocks (the gear at the top, or Settings) to get suggestions.');
      void window.paroh.localAi.code.suggest(ctx.before, ctx.after, ctx.language).then((r) => {
        if (!r.ok) setMessage(r.error);
        else if (!r.value.trim()) setMessage('The model had nothing to add here.');
        else showGhost(editor, ctx.pos, r.value);
      });
    };
  }, [editor, codeHelp]);
  useEffect(() => {
    slash.current = {
      newDatabase: async () => {
        const r = await window.paroh.databases.create('Untitled database');
        if (!r.ok) {
          setMessage(r.error);
          return null;
        }
        primeDatabase(r.value);
        return { id: r.value.id };
      },
      // The card goes on this page first; the new page opens after, from openSubPage.
      newSubPage: () => env.createSubPage(page.id),
      openSubPage: (id) => env.openFresh(id),
      databases: () => databases,
      boards: () => env.boards,
      newBoard: async () => {
        const r = await window.paroh.boards.create('Untitled board');
        if (!r.ok) {
          setMessage(r.error);
          return null;
        }
        return { id: r.value.id, title: r.value.title };
      },
      notes: () => env.notes,
      pickImage: () => void pickFiles(PHOTO_OR_VIDEO).then((files) => insertFiles.current(files)),
      openCamera: () => setCamera(true),
    };
    const seen = new Set<string>();
    candidates.current = [
      ...env.pages.filter((p) => !p.trashedAt && !p.template && p.id !== page.id && p.title.trim()).map((p) => ({ id: p.title.trim(), label: p.title.trim(), hint: 'page' })),
      ...env.notes.filter((n) => n.title.trim()).map((n) => ({ id: n.title.trim(), label: n.title.trim(), hint: 'note' })),
    ].filter((c) => !seen.has(c.id.toLowerCase()) && seen.add(c.id.toLowerCase()));
    openLink.current = (target) => {
      const key = normalizeLinkTarget(target);
      const hit = env.pages.find((p) => !p.trashedAt && (normalizeLinkTarget(p.title) === key || p.id === key));
      if (hit) return env.openPage(hit.id, 'here');
      const note = env.notes.find((n) => normalizeLinkTarget(n.title) === key);
      if (note) return env.openNote(note.id);
      void window.paroh.entries.resolveLink(target).then((r) => {
        if (r.ok && r.value) env.openEntry(r.value);
        else onCreateLinked(target.trim());
      });
    };
    // "New page “…”" in the [[ menu: the page is made inside this one and stays closed, so you keep writing.
    createLink.current = (title) => void env.createSubPage(page.id, title);
    insertFiles.current = async (files, pos) => {
      for (const file of files) {
        const saved = await uploadMedia(file, { kind: 'page', id: page.id });
        if (!saved.ok) {
          setMessage(saved.error);
          continue;
        }
        const chain = editor?.chain().focus();
        if (pos !== undefined) chain?.setTextSelection(pos);
        chain?.insertMedia({ src: saved.value.path }).run();
      }
    };
  }, [env, databases, page.id, editor, onCreateLinked]);

  // The column on the right follows the page that has the caret.
  useEffect(() => {
    if (!focused) return;
    onMeta({
      page,
      outline: outline.map((o) => (o.ref ? { ...o, label: databases.find((d) => d.id === o.ref)?.title || o.label } : o)),
      scrollTo: (pos) => {
        if (!editor) return;
        editor
          .chain()
          .focus()
          .command(({ tr }) => {
            tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size))));
            return true;
          })
          .run();
        (editor.view.nodeDOM(pos) as HTMLElement | null)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      },
      restore: async (at) => {
        const r = await window.paroh.pages.restoreVersion(page.id, at);
        if (!r.ok) return setMessage(r.error);
        pageRef.current = r.value;
        setPage(r.value);
        editor?.commands.setContent(r.value.body, { emitUpdate: false });
        setMessage('Restored. The version before is kept in History.');
      },
    });
  }, [focused, page, outline, databases, editor, onMeta, pageRef, setPage]);

  const words = page.body.split(/\s+/).filter(Boolean).length;

  return (
    <article className={`pg-page ${focused ? 'focused' : ''}`} onMouseDown={onFocus}>
      <Cover page={page} update={update} />
      <div className="pg-sheet">
        <div className="pg-meta">
          <span className={`pg-save ${save.state}`} role="status">
            {save.state === 'saved' ? '● Saved' : save.state === 'pending' ? '○ Saving…' : `Not saved: ${save.message}`}
          </span>
          <span className="muted">· {words} words</span>
          {page.template && <span className="pg-badge">Template</span>}
          {page.trashedAt && <span className="pg-badge warn">In the trash</span>}
          <span className="pg-meta-tools">
            <button className="pg-meta-btn" onClick={() => void pickFiles(PHOTO_OR_VIDEO).then((files) => insertFiles.current(files))} title="Add photos or videos from this computer">
              <ImagePlus size={14} aria-hidden="true" /> Photo or video
            </button>
            <button className="pg-meta-btn" onClick={() => setCamera(true)} title="Take a photo or video with the camera">
              <Camera size={14} aria-hidden="true" /> Camera
            </button>
          </span>
        </div>
        {camera && (
          <CameraDialog
            onClose={() => setCamera(false)}
            onCapture={(file) => {
              setCamera(false);
              void insertFiles.current([file]);
            }}
          />
        )}
        <textarea
          ref={titleRef}
          className="pg-title"
          rows={1}
          aria-label="Page title"
          placeholder="Untitled"
          value={page.title}
          maxLength={200}
          onChange={(e) => update({ title: e.target.value.replace(/\n/g, ' ') })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (!editor) return;
              // Focus the body now, not on the next frame, so the very next key lands in it.
              editor.view.focus();
              editor.commands.focus('start');
            }
          }}
        />
        <PageProperties properties={page.properties} onChange={(properties) => update({ properties })} />
        {message && (
          <p className="pg-message small" role="status">
            {message}
            <button className="icon-btn small" aria-label="Dismiss" onClick={() => setMessage(null)}>
              <X size={13} aria-hidden="true" />
            </button>
          </p>
        )}
        {inTable && editor && <TableBar editor={editor} />}
        {inCode && editor && (
          <CodeHelpBar
            editor={editor}
            enabled={codeHelp}
            onTurnOn={() => openRoomSettings({ focus: 'code-help' })}
            onSuggest={() => {
              const ctx = codeContext(editor);
              if (ctx) suggest.current(ctx);
              editor.commands.focus();
            }}
          />
        )}
        <EditorContent editor={editor} className="pg-editor" />
      </div>
    </article>
  );
}

function TableBar({ editor }: { editor: Editor }) {
  const run = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => fn(editor.chain().focus()).run();
  return (
    <div className="pg-tablebar" role="toolbar" aria-label="Table">
      <button className="btn btn-small" onClick={() => run((c) => c.addRowAfter())}>
        + Row
      </button>
      <button className="btn btn-small" onClick={() => run((c) => c.addColumnAfter())}>
        + Column
      </button>
      <button className="btn btn-small btn-ghost" onClick={() => run((c) => c.deleteRow())}>
        − Row
      </button>
      <button className="btn btn-small btn-ghost" onClick={() => run((c) => c.deleteColumn())}>
        − Column
      </button>
      <button className="btn btn-small btn-ghost" onClick={() => run((c) => c.toggleHeaderRow())}>
        Header row
      </button>
      <button className="btn btn-small btn-ghost" onClick={() => run((c) => c.deleteTable())}>
        <Trash2 size={13} aria-hidden="true" /> Table
      </button>
    </div>
  );
}

/** The band at the top: a soft gradient in the page's colour, or a picture, with optional big words. */
function Cover({ page, update }: { page: Page; update: (patch: Partial<Page>) => void }) {
  const { url } = useMediaUrl(page.cover ?? undefined);
  const [colours, setColours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const pick = async () => {
    const [file] = await pickFiles(acceptFor('image'), false);
    if (!file) return;
    const r = await uploadMedia(file, { kind: 'page', id: page.id });
    if (!r.ok || r.value.kind !== 'image') return setMessage(r.ok ? 'Pick a photo for the cover.' : r.error);
    setMessage(null);
    update({ cover: r.value.path });
  };
  return (
    <div className={`pg-cover ${url ? 'has-picture' : ''}`} style={{ ['--cover' as string]: `var(--tint-${page.tint})`, ...(url ? { backgroundImage: `url("${url}")` } : {}) }}>
      <div className="pg-cover-tools">
        <button className="pg-cover-btn" onClick={() => setColours((o) => !o)} aria-expanded={colours}>
          <Palette size={13} aria-hidden="true" /> Colour
        </button>
        <button className="pg-cover-btn" onClick={() => void (page.cover ? update({ cover: null }) : pick())}>
          <ImagePlus size={13} aria-hidden="true" /> {page.cover ? 'Remove picture' : 'Picture'}
        </button>
      </div>
      {colours && (
        <div className="pg-tints" role="group" aria-label="Page colour">
          {PAGE_TINTS.map((t: PageTint) => (
            <button
              key={t}
              className={`pg-tint ${t === page.tint ? 'on' : ''}`}
              style={{ background: `var(--tint-${t})` }}
              aria-label={`${t} colour`}
              aria-pressed={t === page.tint}
              onClick={() => {
                update({ tint: t });
                setColours(false);
              }}
            />
          ))}
        </div>
      )}
      {message && <span className="pg-cover-msg small">{message}</span>}
      <input className="pg-cover-label" aria-label="Words on the cover" placeholder="Add words to the cover" value={page.coverLabel} maxLength={60} onChange={(e) => update({ coverLabel: e.target.value })} />
    </div>
  );
}

import { askConfirm, showNotice } from '../../app/confirmQueue';
import Placeholder from '@tiptap/extension-placeholder';
import { Focus } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import { canOfferTemplates, ENTRY_TEMPLATES, entryTemplate } from './entryTemplates';
import { ArrowLeft, Check, CheckCircle2, ListPlus, Loader2, Settings2, Sparkles, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { acceptFor, type MediaKind } from '../../../shared/media';
import type { Entry, EntrySummary } from '../../../shared/types/Entry';
import type { Mood } from '../../../shared/types/Mood';
import { isEntryDate } from '../../../shared/types/Entry';
import { isShortcut } from '../../app/keymap';
import { beautify, type BeautifyResult } from '../../domain/beautify';
import { coverForMood } from '../../domain/covers';
import { formatLongDate } from '../../domain/dates';
import { countWords, readMinutes } from '../../domain/wordCount';
import { contentExtensions, getMarkdown } from './contentExtensions';
import { FormattingToolbar } from './FormattingToolbar';
import { CameraDialog } from '../../components/CameraDialog';
import { pickFiles, uploadMedia } from './mediaUpload';
import { MetadataRail } from './MetadataRail';
import { PageHeader } from './PageHeader';
import { SlashCommand } from './tiptap-extensions/slashCommand';
import type { SuggestionItem } from './tiptap-extensions/SuggestionList';
import { Wikilink } from './tiptap-extensions/wikilink';
import { useAutosave, type SaveStatus } from './useAutosave';
import { useBacklinks } from './useBacklinks';
import { useVoiceNote } from './useVoiceNote';
import { useJournalDictation } from './useJournalDictation';
import { PageStyleMenu } from './PageStyleMenu';
import { pageStyleProps, usePageStyle } from './pageStyle';
import { POLISH_STYLE_KEY, hasWriting, polishMarkdown } from './storyPolish';
import { POLISH_STYLES, type PolishStyle } from '../../../shared/noteTools';
import { openRoomSettings } from '../../app/roomSettingsMenu';
import { VOICE_TYPING, takeVoiceTypingRequest } from '../../app/voiceTyping';

interface Props {
  initial: Entry;
  isNew: boolean;
  notice?: string;
  entries: EntrySummary[];
  dirtyRef: MutableRefObject<() => boolean>;
  onOpenEntry: (date: string) => void;
  onOpenPage?: (id: string) => void;
  onOpenNote?: (id: string) => void;
  onBack: () => void;
  onSaved: (entry: Entry) => void;
  tabs?: ReactNode;
}

/** "Make it beautiful" with the local model: running, done (ready to keep or undo) or failed. */
type Polish =
  | { stage: 'running'; style: PolishStyle; before: string; run: number }
  | { stage: 'done'; style: PolishStyle; before: string; model: string }
  | { stage: 'error'; style: PolishStyle; message: string; setup: boolean };

function savedPolishStyle(): PolishStyle {
  try {
    const v = localStorage.getItem(POLISH_STYLE_KEY);
    return POLISH_STYLES.some((s) => s.id === v) ? (v as PolishStyle) : 'story';
  } catch {
    return 'story';
  }
}

interface Beautified {
  result: BeautifyResult;
  before: Entry;
  added?: number;
}

export function EntryEditor({ initial, isNew, notice, entries, dirtyRef, onOpenEntry, onOpenPage, onOpenNote, onBack, onSaved, tabs }: Props) {
  const [entry, setEntry] = useState<Entry>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [beautified, setBeautified] = useState<Beautified | null>(null);
  const [shimmer, setShimmer] = useState(0);
  const [polish, setPolish] = useState<Polish | null>(null);
  const [polishStyle, setPolishStyle] = useState<PolishStyle>(savedPolishStyle);
  const polishRun = useRef(0);
  const page = usePageStyle();
  const entryRef = useRef(entry);
  const { status, change, flush, isDirty } = useAutosave(onSaved);
  const backlinks = useBacklinks(entry.date);

  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [dirtyRef, isDirty]);

  // Extensions are created once, so they read the latest entries and navigation through refs.
  const candidates = useRef<SuggestionItem[]>([]);
  // Pages and notes can be linked from the journal too, not only other days.
  const [others, setOthers] = useState<{ pages: { id: string; title: string }[]; notes: { id: string; title: string }[] }>({ pages: [], notes: [] });
  useEffect(() => {
    let live = true;
    void Promise.all([window.paroh.pages.list(), window.paroh.notes.list()]).then(([p, n]) => {
      if (!live) return;
      setOthers({
        pages: p.ok ? p.value.filter((x) => !x.trashedAt && !x.template && x.title.trim()).map((x) => ({ id: x.id, title: x.title.trim() })) : [],
        notes: n.ok ? n.value.filter((x) => !x.archived && x.title.trim()).map((x) => ({ id: x.id, title: x.title.trim() })) : [],
      });
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const seen = new Set<string>();
    candidates.current = [
      ...entries.filter((e) => e.date !== initial.date).map((e) => ({ id: e.title.trim() || e.date, label: e.title.trim() || 'Untitled', hint: e.date })),
      ...others.pages.map((p) => ({ id: p.title, label: p.title, hint: 'page' })),
      ...others.notes.map((n) => ({ id: n.title, label: n.title, hint: 'note' })),
    ].filter((c) => !seen.has(c.id.toLowerCase()) && seen.add(c.id.toLowerCase()));
  }, [entries, initial.date, others]);

  const openLink = useRef<(target: string) => void>(() => {});
  const insertFiles = useRef<(files: File[], pos?: number) => void>(() => {});

  const update = useCallback(
    (patch: Partial<Entry>) => {
      const next = { ...entryRef.current, ...patch };
      entryRef.current = next;
      setEntry(next);
      change(next);
    },
    [change],
  );

  const editor = useEditor({
    extensions: [
      ...contentExtensions(),
      Placeholder.configure({ placeholder: 'Start writing. Type / for blocks, [[ to link another entry, or drop in photos.' }),
      SlashCommand,
      // Marks the paragraph you are in, for focus mode.
      Focus.configure({ className: 'has-focus', mode: 'shallowest' }),
      // The callbacks run on user input, never during render, so reading the refs there is safe.
      // eslint-disable-next-line react-hooks/refs
      Wikilink.configure({ candidates: () => candidates.current, onOpen: (t) => openLink.current(t), emptyText: 'Nothing matches. Type a date like 2026-10-02, or a page name' }),
    ],
    content: initial.body,
    onUpdate: ({ editor }) => update({ body: getMarkdown(editor) }),
    // Typewriter mode keeps the line you are writing in the middle of the window.
    onSelectionUpdate: ({ editor }) => keepLineCentred(editor.view),
    editorProps: {
      // Photos, videos and sound dropped or pasted onto the page are copied into the journal folder.
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        insertFiles.current(files, pos);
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
    insertFiles.current = async (files, pos) => {
      for (const file of files) {
        // Kept with this day: media/journal/<date>/.
        const saved = await uploadMedia(file, { kind: 'day', id: entryRef.current.date });
        if (!saved.ok) {
          setMessage(saved.error);
          continue;
        }
        const chain = editor?.chain().focus();
        if (pos !== undefined) chain?.setTextSelection(pos);
        chain?.insertMedia({ src: saved.value.path }).run();
      }
    };
  }, [editor]);
  const [camera, setCamera] = useState(false);

  const insertMedia = useCallback(async (kind: MediaKind) => {
    const files = await pickFiles(acceptFor(kind), kind !== 'video');
    insertFiles.current(files);
  }, []);

  // `/photo`, `/video`… from the block menu land here.
  useEffect(() => {
    const onInsert = (e: Event) => {
      const kind = (e as CustomEvent<MediaKind | 'camera'>).detail;
      if (kind === 'camera') setCamera(true);
      else void insertMedia(kind);
    };
    window.addEventListener('paroh:insert-media', onInsert);
    return () => window.removeEventListener('paroh:insert-media', onInsert);
  }, [insertMedia]);

  const voice = useVoiceNote(
    useCallback(
      (path: string) => {
        editor?.chain().focus().insertMedia({ src: path }).run();
      },
      [editor],
    ),
    { kind: 'day', id: initial.date },
  );

  const dictation = useJournalDictation(editor);
  const listening = !!dictation.state && ['starting', 'listening', 'paused', 'finishing'].includes(dictation.state.stage);
  // "Speak" from the sidebar, the floating menu or Ctrl+K starts voice typing as soon as the page is ready.
  const toggleDictation = dictation.toggle;
  useEffect(() => {
    if (!editor) return;
    const start = () => {
      if (takeVoiceTypingRequest() && !listening) {
        editor.commands.focus('end');
        void toggleDictation();
      }
    };
    start();
    window.addEventListener(VOICE_TYPING, start);
    return () => window.removeEventListener(VOICE_TYPING, start);
  }, [editor, listening, toggleDictation]);

  const back = useCallback(async () => {
    await flush();
    onBack();
  }, [flush, onBack]);

  useEffect(() => {
    openLink.current = async (target: string) => {
      const resolved = await window.paroh.entries.resolveLink(target);
      const date = resolved.ok && resolved.value ? resolved.value : isEntryDate(target) ? target : null;
      if (date) {
        await flush();
        return onOpenEntry(date);
      }
      const key = target.trim().toLowerCase();
      const page = others.pages.find((p) => p.title.toLowerCase() === key);
      const note = others.notes.find((n) => n.title.toLowerCase() === key);
      if (page && onOpenPage) {
        await flush();
        return onOpenPage(page.id);
      }
      if (note && onOpenNote) {
        await flush();
        return onOpenNote(note.id);
      }
      setMessage(`Nothing called “${target}” yet.`);
    };
  }, [flush, onOpenEntry, onOpenPage, onOpenNote, others]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isShortcut(e, 'save')) {
        e.preventDefault();
        void flush();
      } else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.suggestion-list, .cover-menu, .swatch-pop')) {
        void back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flush, back]);

  const [templatesHidden, setTemplatesHidden] = useState(false);
  function applyTemplate(id: string) {
    const t = entryTemplate(id);
    if (!editor || !t) return;
    editor.commands.setContent(t.body, { emitUpdate: false });
    update({ body: getMarkdown(editor), ...(entryRef.current.title.trim() ? {} : { title: t.title }) });
    editor.commands.focus('start');
  }

  function makeBeautiful() {
    if (!editor) return;
    setPolish(null);
    const before = entryRef.current;
    const result = beautify({ title: before.title, body: getMarkdown(editor), date: before.date });
    editor.commands.setContent(result.body, { emitUpdate: false });
    update({ title: result.title, body: getMarkdown(editor), cover: before.cover ?? coverForMood(before.mood) });
    setBeautified({ result, before });
    setShimmer((n) => n + 1);
  }

  function undoBeautify() {
    if (!editor || !beautified) return;
    editor.commands.setContent(beautified.before.body, { emitUpdate: false });
    update({ title: beautified.before.title, body: beautified.before.body, cover: beautified.before.cover });
    setBeautified(null);
  }

  async function makeItBeautiful(style: PolishStyle) {
    if (!editor || polish?.stage === 'running') return;
    setPolishStyle(style);
    try {
      localStorage.setItem(POLISH_STYLE_KEY, style);
    } catch {
      // Remembered for this session only.
    }
    // Trying another style starts again from what you wrote, not from the last rewrite.
    const before = polish?.stage === 'done' ? polish.before : getMarkdown(editor);
    if (polish?.stage === 'done') editor.commands.setContent(before, { emitUpdate: false });
    const { from, to, empty } = editor.state.selection;
    const selected = empty ? '' : editor.state.doc.textBetween(from, to, '\n\n', '\n');
    const source = selected.trim().length > 20 ? selected : before;
    if (!hasWriting(source)) {
      setPolish({ stage: 'error', style, message: 'Write a few lines first, then make them beautiful.', setup: false });
      return;
    }
    const run = ++polishRun.current;
    setBeautified(null);
    setPolish({ stage: 'running', style, before, run });
    const result = await polishMarkdown(source, entryRef.current.title, style, async (input, s) => {
      const r = await window.paroh.localAi.run('polish', input, s);
      if (!r.ok) return r;
      return r.value.kind === 'blocks' ? { ok: true, value: { blocks: r.value.blocks, model: r.value.model } } : { ok: false, error: 'The model sent back something unexpected. Try again.' };
    }, () => polishRun.current !== run);
    if (polishRun.current !== run || editor.isDestroyed) return;
    if (!result.ok) {
      setPolish({ stage: 'error', style, message: result.error, setup: /turn on|ollama|model/i.test(result.error) });
      return;
    }
    if (source === selected) editor.chain().focus().insertContentAt({ from, to }, result.value.markdown).run();
    else editor.commands.setContent(result.value.markdown, { emitUpdate: false });
    update({ body: getMarkdown(editor) });
    setPolish({ stage: 'done', style, before, model: result.value.model });
    setShimmer((n) => n + 1);
  }

  function undoPolish() {
    if (!editor || polish?.stage !== 'done') return;
    editor.commands.setContent(polish.before, { emitUpdate: false });
    update({ body: getMarkdown(editor) });
    setPolish(null);
  }

  function stopPolish() {
    polishRun.current++;
    void window.paroh.localAi.cancel();
    setPolish(null);
  }

  async function addPlansToTodo() {
    if (!beautified) return;
    let added = 0;
    for (const t of beautified.result.tasks) {
      const r = await window.paroh.tasks.create({ text: t.text, ...(t.due ? { dueDate: t.due } : {}) });
      if (r.ok) added++;
      else setMessage(r.error);
    }
    setBeautified({ ...beautified, added });
  }

  async function remove() {
    if (!(await askConfirm({ title: `Delete the entry for ${formatLongDate(entry.date)}?`, message: 'This removes the file from your vault.', confirmLabel: 'Delete', danger: true }))) return;
    const result = await window.paroh.entries.delete(entry.date);
    if (!result.ok) return void showNotice('Could not delete the entry', result.error);
    onBack();
  }

  const words = countWords(entry.body);
  // The large first letter is for a real opening paragraph. On a line or two it looks like a typo.
  const opening = entry.body.trimStart().split(/\n\s*\n/)[0] ?? '';
  const dropCap = opening.length >= 160 && !/^[#>\-*\d!|`<]/.test(opening);
  const minutes = readMinutes(words);

  const pageProps = pageStyleProps(page);
  return (
    <div className={`editor ${pageProps.className}`} style={pageProps.style}>
      <div className="editor-topbar">
        <button className="icon-btn small" aria-label="Back to Home" title="Home" onClick={() => void back()}>
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        {tabs}
        <div className="editor-date">
          <SaveStatusText status={status} isNew={isNew} />
          {notice && status.kind === 'idle' && <span className="muted"> · {notice}</span>}
        </div>
        <PageStyleMenu />
      </div>
      {(message || voice.error || dictation.state?.error) && (
        <div className="banner-info editor-banner" role="status">
          <span className="grow">{message ?? voice.error ?? dictation.state?.error}</span>
          <button
            className="icon-btn small"
            aria-label="Dismiss"
            onClick={() => {
              setMessage(null);
              voice.dismissError();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <PageHeader entry={entry} minutes={minutes} autoFocus={isNew} onChange={update} onTitleEnter={() => editor?.commands.focus('start')} onError={setMessage} />
      <div className="editor-sheet">
        <FormattingToolbar
          editor={editor}
          onInsertMedia={(k) => void insertMedia(k)}
          onOpenCamera={() => setCamera(true)}
          voice={voice}
          speak={{ listening, ready: dictation.ready, hearing: !!dictation.state?.hearing, toggle: () => void dictation.toggle() }}
          onPolish={(s) => void makeItBeautiful(s)}
          polishing={polish?.stage === 'running'}
          polishStyle={polishStyle}
          onBeautify={makeBeautiful}
        />
        {listening && dictation.state && <ListeningBar state={dictation.state} onStop={() => void dictation.toggle()} />}
        {camera && (
          <CameraDialog
            onClose={() => setCamera(false)}
            onCapture={(file) => {
              setCamera(false);
              void insertFiles.current([file]);
            }}
          />
        )}
        <AnimatePresence>
          {polish && (
            <motion.div key="polish" className="beautify-card" role="status" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
              {polish.stage === 'running' ? <Loader2 size={18} className="beautify-icon spin" aria-hidden="true" /> : <Sparkles size={18} className="beautify-icon" aria-hidden="true" />}
              <div className="grow">
                <div className="beautify-title">
                  {polish.stage === 'running' ? 'Making it beautiful on this computer…' : polish.stage === 'done' ? `Rewritten in the ${POLISH_STYLES.find((x) => x.id === polish.style)?.label ?? ''} style` : 'Could not make it beautiful'}
                </div>
                <div className="beautify-detail">
                  {polish.stage === 'running' && 'Your words stay on this computer. A long entry can take a little while.'}
                  {polish.stage === 'done' && (
                    <span className="polish-styles" role="group" aria-label="Try another style">
                      Try another:
                      {POLISH_STYLES.filter((x) => x.id !== polish.style).map((x) => (
                        <button key={x.id} className="chip chip-small" onClick={() => void makeItBeautiful(x.id)} title={x.hint}>
                          {x.label}
                        </button>
                      ))}
                    </span>
                  )}
                  {polish.stage === 'error' && polish.message}
                </div>
              </div>
              {polish.stage === 'running' && (
                <button className="btn btn-small" onClick={stopPolish}>
                  Stop
                </button>
              )}
              {polish.stage === 'done' && (
                <>
                  <button className="btn btn-small btn-accent" onClick={() => setPolish(null)}>
                    <Check size={14} aria-hidden="true" />
                    Keep
                  </button>
                  <button className="btn btn-small" onClick={undoPolish}>
                    <Undo2 size={14} aria-hidden="true" />
                    Undo
                  </button>
                </>
              )}
              {polish.stage === 'error' && polish.setup && (
                <button className="btn btn-small" onClick={() => openRoomSettings({ focus: 'notepad-ai' })}>
                  <Settings2 size={14} aria-hidden="true" />
                  Set up
                </button>
              )}
              {polish.stage !== 'running' && (
                <button className="icon-btn small" aria-label="Close" onClick={() => setPolish(null)}>
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </motion.div>
          )}
          {beautified && (
            <motion.div className="beautify-card" role="status" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <Sparkles size={18} className="beautify-icon" aria-hidden="true" />
              <div className="grow">
                <div className="beautify-title">Made beautiful, right here on your device</div>
                <div className="beautify-detail">{beautified.result.changes.length ? sentence(beautified.result.changes) : 'It was already lovely. Nothing needed changing.'}</div>
              </div>
              {beautified.result.tasks.length > 0 &&
                (beautified.added !== undefined ? (
                  <span className="beautify-added">
                    <CheckCircle2 size={15} aria-hidden="true" /> Added to To-Do
                  </span>
                ) : (
                  <button className="btn btn-small btn-accent" onClick={() => void addPlansToTodo()}>
                    <ListPlus size={15} aria-hidden="true" />
                    Add {beautified.result.tasks.length} to To-Do
                  </button>
                ))}
              <button className="btn btn-small" onClick={undoBeautify}>
                <Undo2 size={14} aria-hidden="true" />
                Undo
              </button>
              <button className="icon-btn small" aria-label="Close" onClick={() => setBeautified(null)}>
                <X size={15} aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        {!templatesHidden && canOfferTemplates(entry.body) && (
          <div className="entry-templates" role="group" aria-label="Start from a template">
            <span className="entry-templates-label">Start from</span>
            {ENTRY_TEMPLATES.map((t) => (
              <button key={t.id} className="chip-btn" onClick={() => applyTemplate(t.id)}>
                {t.label}
              </button>
            ))}
            <button className="link-btn" onClick={() => setTemplatesHidden(true)}>
              Free write
            </button>
          </div>
        )}
        <div className="editor-body-wrap">
          {shimmer > 0 && <div className="beautify-shimmer" key={shimmer} aria-hidden="true" />}
          <EditorContent editor={editor} className={`editor-body ${dropCap ? 'dropcap' : ''}`} />
        </div>
        <MetadataRail
          mood={entry.mood}
          tags={entry.tags}
          words={words}
          minutes={minutes}
          backlinks={backlinks}
          onOpenEntry={(date) => void flush().then(() => onOpenEntry(date))}
          onMood={(mood: Mood) => update({ mood })}
          onTags={(tags) => update({ tags })}
          onDelete={isNew && status.kind === 'idle' ? undefined : () => void remove()}
        />
      </div>
    </div>
  );
}

/** While you speak: a few moving dots, the time, and Stop. */
function ListeningBar({ state, onStop }: { state: NonNullable<ReturnType<typeof useJournalDictation>['state']>; onStop: () => void }) {
  const dots = state.levels.slice(-24);
  const label = state.loadingPercent !== null ? `Getting the speech model ready… ${Math.round(state.loadingPercent)}%` : state.stage === 'starting' ? 'Starting the microphone…' : state.hearing ? 'Listening' : state.pending ? 'Writing what you said…' : 'Listening. Pause and your words appear.';
  return (
    <div className="listening-bar" role="status" aria-live="polite">
      <span className="listening-dots" aria-hidden="true">
        {dots.map((l, i) => (
          <span key={i} style={{ transform: `scaleY(${0.25 + l * 0.75})` }} />
        ))}
      </span>
      <span className="listening-label">{label}</span>
      <span className="listening-time">{`${Math.floor(state.seconds / 60)}:${String(state.seconds % 60).padStart(2, '0')}`}</span>
      <button className="btn btn-small" onClick={onStop}>
        Stop
      </button>
    </div>
  );
}

/** In typewriter mode, scrolls so the caret sits in the middle of the window. */
function keepLineCentred(view: { dom: HTMLElement; coordsAtPos: (pos: number) => { top: number; bottom: number }; state: { selection: { head: number } } }) {
  const editorEl = view.dom.closest('.editor');
  if (!editorEl?.classList.contains('typewriter')) return;
  const scroller = view.dom.closest('.app-main') as HTMLElement | null;
  if (!scroller) return;
  try {
    const { top, bottom } = view.coordsAtPos(view.state.selection.head);
    const box = scroller.getBoundingClientRect();
    const target = box.top + box.height * 0.45;
    const delta = (top + bottom) / 2 - target;
    if (Math.abs(delta) > 4) scroller.scrollBy({ top: delta, behavior: 'smooth' });
  } catch {
    // The caret is not laid out yet.
  }
}

function sentence(parts: string[]): string {
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

function SaveStatusText({ status, isNew }: { status: SaveStatus; isNew: boolean }) {
  switch (status.kind) {
    case 'saving':
      return <span className="save-status saving">Saving…</span>;
    case 'saved':
      return <span className="save-status saved">Saved {status.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>;
    case 'error':
      return <span className="error-text">Not saved: {status.message}</span>;
    default:
      return <span className="save-status">{isNew ? 'Draft' : 'Saved'}</span>;
  }
}

import { askConfirm, showNotice } from '../../app/confirmQueue';
import Placeholder from '@tiptap/extension-placeholder';
import { Focus } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import { canOfferTemplates, ENTRY_TEMPLATES, entryTemplate } from './entryTemplates';
import { ArrowLeft, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { acceptFor, type MediaKind } from '../../../shared/media';
import type { Entry, EntrySummary } from '../../../shared/types/Entry';
import type { Mood } from '../../../shared/types/Mood';
import { isEntryDate } from '../../../shared/types/Entry';
import { isShortcut } from '../../app/keymap';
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
import { VOICE_TYPING, takeVoiceTypingRequest } from '../../app/voiceTyping';
import { hasVoiceTyping } from '../../app/shell';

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


export function EntryEditor({ initial, isNew, notice, entries, dirtyRef, onOpenEntry, onOpenPage, onOpenNote, onBack, onSaved, tabs }: Props) {
  const [entry, setEntry] = useState<Entry>(initial);
  const [message, setMessage] = useState<string | null>(null);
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
      if (takeVoiceTypingRequest() && !listening && hasVoiceTyping()) {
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
          speak={hasVoiceTyping() ? { listening, ready: dictation.ready, hearing: !!dictation.state?.hearing, toggle: () => void dictation.toggle() } : undefined}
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

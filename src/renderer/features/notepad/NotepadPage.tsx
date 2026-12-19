import { Archive, ArchiveRestore, Camera, ChevronLeft, Copy, Folder, ImagePlus, ListOrdered, Mic, PanelRight, Pin, PinOff, Plus, Trash2, Volume2, X } from 'lucide-react';
import { CameraDialog } from '../../components/CameraDialog';
import { PHOTO_OR_VIDEO, pickFiles, uploadMedia } from '../editor/mediaUpload';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { cleanTags, cloneBlocks, keepMedia, newBlock, plainText, wordCount } from '../../../shared/noteBlocks';
import { NOTE_TONES, NOTE_TOOLS, toolInput, type NoteTone, type NoteToolId } from '../../../shared/noteTools';
import type { Block, BlockType, Note, NoteVersion } from '../../../shared/types/Note';
import { appendBlocks, prependBlocks } from '../../domain/noteEditing';
import { CaretDictation, nextListNumber, phraseIntoTitle, type DockAction } from '../../domain/dictation';
import { transcribeAudio } from '../transcription/transcribe';
import { AiResultCard, AiToolsPanel, type AiApply, type AiRun } from './AiTools';
import { BlockEditorView } from './BlockEditorView';
import type { BlockEditor } from './blockEditor';
import { openRoomSettings } from '../../app/roomSettingsMenu';
import { DictationBar } from './DictationBar';
import { agoShort, noteLabel, noteMeta } from './format';
import { LiveDictation, openMicrophone, type DictationState } from './liveDictation';
import { NoteExplorer } from './NoteExplorer';
import { NoteBoard, setBoardScope } from './NoteBoard';
import { NoteGraph } from './NoteGraph';
import { NoteFiles } from './NoteFiles';
import { InsertMenu } from './InsertMenu';
import { EditorBar, type NoteTab } from './EditorBar';
import { SourceEditor } from './SourceEditor';
import { NotePreview } from './NotePreview';
import { marginCss, setLineNumbers, useEditorMode, useLineNumbers, useMarginColor, useMarginLine, useWidePage } from './notePrefs';
import { blocksToMarkdown, markdownToBlocks } from '../../../shared/noteMarkdown';
import pcmTapUrl from './pcm.worklet.ts?worker&url';
import { speak } from './readAloud';
import { speakNeural } from '../voice/neuralVoice';
import { QuickNoteHint, ReadAloudCard, readVoiceSettings, useReadAloudEngine, VersionsPanel } from './SideCards';
import { filterNotes, useNotes } from './useNotes';
import { hasTag, type LibraryFilter } from './library';
import type { PageSummary } from '../../../shared/types/Page';
import type { Navigate } from '../../app/App';
import { PagesPage } from '../pages/PagesPage';
import { useLocalAi } from './useLocalAi';
import { useWritingStyle, writingStyleProps } from './writingStyle';
import { useFocusMode, usePanel } from '../../app/panels';
import { useMediaQuery } from '../../hooks/useMediaQuery';

/** Wide enough for the AI tools to sit beside the note; narrower, they slide over it. */
const SIDE_BY_SIDE = '(min-width: 1281px)';

interface Props {
  /** The note to show; without one the newest note opens. */
  openId?: string;
  onOpen: (id: string | undefined) => void;
  /** Set when a page is open instead of a note: the page shows beside the same list. */
  page?: { id?: string };
  onOpenPage: (id: string) => void;
  onNavigate: Navigate;
}

type SaveState = { state: 'saved'; at?: string } | { state: 'pending' } | { state: 'saving' } | { state: 'error'; message: string };

interface Snapshot {
  title: string;
  tags: string[];
  blocks: Block[];
  history: NoteVersion[];
}

const LANG_KEY = 'paroh.dictation.lang';
const TABS_KEY = 'paroh.notes.tabs';
const MAX_TABS = 8;
const FOLDER_KEY = 'paroh.notepad.folder';
const SAVE_DELAY_MS = 700;

function readLang(): string {
  try {
    return localStorage.getItem(LANG_KEY) ?? 'en';
  } catch {
    return 'en';
  }
}

/**
 * The Notepad (Make side): quick, voice-first notes. A list on the left, the page in the middle with
 * the dictation bar under it, and the AI tools and Read aloud on the right. Every change saves itself.
 */
const isFocused = (el: HTMLElement | null) => !!el && document.activeElement === el;

/** Puts the title's cursor at `at` once React has drawn the new title. */
function caretAfterRender(ref: { current: HTMLTextAreaElement | null }, at: number) {
  requestAnimationFrame(() => {
    const el = ref.current;
    if (el && isFocused(el)) el.setSelectionRange(at, at);
  });
}

export function NotepadPage({ openId, onOpen, page, onOpenPage, onNavigate }: Props) {
  const notes = useNotes();
  const { patch: patchList, drop: dropFromList } = notes;
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const reloadPages = useCallback(async () => {
    const r = await window.paroh.pages.list();
    if (r.ok) setPages(r.value);
  }, []);
  useEffect(() => {
    let live = true;
    void window.paroh.pages.list().then((r) => {
      if (live && r.ok) setPages(r.value);
    });
    return () => {
      live = false;
    };
  }, []);
  // The page editor keeps its own copy of the list. Folders are filed from here, so ours wins for them.
  const adoptPages = useCallback(
    (list: PageSummary[]) =>
      setPages((prev) =>
        list.map((p) => {
          const mine = prev?.find((x) => x.id === p.id);
          if (!mine || mine.folder === p.folder) return p;
          const next = { ...p, folder: mine.folder };
          if (!next.folder) delete next.folder;
          return next;
        }),
      ),
    [],
  );
  const [query, setQuery] = useState('');
  const [folder, setFolderState] = useState<string | null>(() => localStorage.getItem(FOLDER_KEY) || null);
  const [note, setNote] = useState<Note | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ state: 'saved' });
  const [editorType, setEditorType] = useState<BlockType | null>(null);
  const [focusLine, setFocusLine] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  // Each panel can be hidden (top bar buttons, Ctrl+\ and friends); focus mode hides them all.
  const focusMode = useFocusMode();
  const [listOpen] = usePanel('notes', 'left');
  const [sideOpen, setSideOpen] = usePanel('notes', 'right');
  const [dictOpen, setDictOpen] = usePanel('notes', 'bottom');
  const [pageAside] = usePanel('pages', 'right');
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  // On a narrow window the AI tools slide over the note: a shortcut that flips them opens or closes that too.
  const sideSeen = useRef(sideOpen);
  useEffect(() => {
    if (sideSeen.current === sideOpen) return;
    sideSeen.current = sideOpen;
    setToolsOpen(sideOpen);
  }, [sideOpen]);
  const toggleSide = () => (sideBySide ? setSideOpen(!sideOpen) : setToolsOpen((o) => !o));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tagDraft, setTagDraft] = useState<string | null>(null);
  const editorRef = useRef<BlockEditor | null>(null);
  const noteRef = useRef<Note | null>(null);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const focusNext = useRef(false);

  const [live, setLive] = useState<DictationState | null>(null);
  const dictRef = useRef<LiveDictation | null>(null);
  const beforeDictation = useRef<Block[]>([]);
  const caretDict = useRef<CaretDictation | null>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const [language, setLanguage] = useState(readLang);
  const [discardArmed, setDiscardArmed] = useState(false);
  const [dictError, setDictError] = useState<string | null>(null);

  const ai = useLocalAi();
  const [aiRun, setAiRun] = useState<AiRun | null>(null);
  const aiNote = useRef<string | null>(null);
  const undoRef = useRef<Snapshot | null>(null);

  const [voice, setVoice] = useState(readVoiceSettings);
  const reader = useReadAloudEngine(voice);
  const [playing, setPlaying] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopSpeech = useRef<(() => void) | null>(null);
  const [shortcut, setShortcut] = useState<boolean | null>(null);

  // Without a chosen note, the newest one in the current view opens.
  // A page beside the list, or the Pages filter, leaves the note editor closed.
  const fallbackId = notes.items && filter !== 'pages' ? filterNotes(notes.items, filter, query, folder).find((n) => !tag || hasTag(n.tags, tag))?.id : undefined;
  const activeId = page ? undefined : (openId ?? fallbackId);
  const shown = note && note.id === activeId ? note : null;

  // ---------- saving ----------

  const retry = useRef<() => Promise<void>>(async () => {});
  const persist = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    const current = noteRef.current;
    if (!current || !dirty.current) return;
    dirty.current = false;
    setSave({ state: 'saving' });
    const r = await window.paroh.notes.save(current);
    if (r.ok) {
      const latest = noteRef.current?.id === r.value.id ? { ...noteRef.current, updatedAt: r.value.updatedAt } : r.value;
      if (noteRef.current?.id === r.value.id) noteRef.current = latest;
      patchList(latest);
      setSave({ state: 'saved', at: r.value.updatedAt });
    } else {
      setSave({ state: 'error', message: r.error });
      // A deleted note can't be saved; anything else is retried, so a busy disk never loses a word.
      if (!/deleted/.test(r.error)) {
        dirty.current = true;
        timer.current = window.setTimeout(() => void retry.current(), 4000);
      }
    }
  }, [patchList]);
  useEffect(() => {
    retry.current = persist;
  }, [persist]);

  const update = useCallback(
    (change: (n: Note) => Note, now = false) => {
      const cur = noteRef.current;
      if (!cur) return;
      const next = change(cur);
      noteRef.current = next;
      setNote(next);
      dirty.current = true;
      setSave({ state: 'pending' });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void persist(), now ? 0 : SAVE_DELAY_MS);
    },
    [persist],
  );

  /** Shows a note that is already in hand (just created). */
  const adopt = useCallback(
    (n: Note) => {
      noteRef.current = n;
      setNote(n);
      patchList(n);
      onOpen(n.id);
    },
    [patchList, onOpen],
  );

  // ---------- loading ----------

  useEffect(() => {
    if (!activeId || noteRef.current?.id === activeId) return;
    let live = true;
    void window.paroh.notes.load(activeId).then((r) => {
      if (!live) return;
      if (r.ok) {
        noteRef.current = r.value;
        setNote(r.value);
        setLoadError(null);
        setSave({ state: 'saved', at: r.value.updatedAt });
      } else setLoadError(r.error);
    });
    return () => {
      live = false;
    };
  }, [activeId]);

  // Whatever is unsaved goes to disk when you switch notes or leave the Notepad.
  useEffect(() => {
    const flush = () => void persist();
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [activeId, persist]);

  useEffect(() => {
    void window.paroh.quickNote.status().then((s) => setShortcut(s.shortcut));
    return () => {
      stopSpeech.current?.();
      const d = dictRef.current;
      dictRef.current = null;
      // Leaving mid-dictation keeps what was said: the note already has it; the record of the words is added.
      if (d)
        void d.stop().then(({ phrases, seconds }) => {
          const n = noteRef.current;
          if (!n || !phrases.length) return;
          void window.paroh.notes.save({ ...n, original: [...n.original, ...phrases.map((t) => newBlock('p', t))].slice(-5000), spokenSeconds: n.spokenSeconds + seconds });
        });
    };
  }, []);

  // A brand-new note opens with the caret in it.
  useEffect(() => {
    if (shown && focusNext.current) {
      focusNext.current = false;
      editorRef.current?.focusStart();
    }
  }, [shown]);

  // ---------- notes ----------

  const newNote = useCallback(async (into?: string) => {
    await persist();
    const where = into ?? folder;
    const r = await window.paroh.notes.create(where ? { folder: where } : undefined);
    if (!r.ok) return setLoadError(r.error);
    setFilter((f) => (f === 'archived' || f === 'pages' ? 'all' : f));
    focusNext.current = true;
    adopt(r.value);
  }, [persist, adopt, folder]);

  const newPage = useCallback(async () => {
    await persist();
    // A new page goes into the open folder, as a new note does.
    const r = await window.paroh.pages.create(folder ? { folder } : {});
    if (!r.ok) return setLoadError(r.error);
    setPages((list) => [...(list ?? []), { ...r.value, links: [], databases: [], text: '' }]);
    onOpenPage(r.value.id);
  }, [persist, onOpenPage, folder]);

  // ---------- folders ----------

  const { setFolders, reload: reloadNotes } = notes;
  const setFolder = useCallback((f: string | null) => {
    setFolderState(f);
    try {
      if (f) localStorage.setItem(FOLDER_KEY, f);
      else localStorage.removeItem(FOLDER_KEY);
    } catch {
      /* the choice just isn't remembered */
    }
  }, []);
  const folderResult = useCallback(
    (r: Awaited<ReturnType<typeof window.paroh.notes.folders>>) => {
      if (r.ok) setFolders(r.value);
      else setLoadError(r.error);
      return r.ok;
    },
    [setFolders],
  );
  const addFolder = useCallback(
    async (path: string) => {
      if (folderResult(await window.paroh.notes.addFolder(path))) setFolder(path);
    },
    [folderResult, setFolder],
  );
  /** Keeps the open note's folder in step after a folder action moved it on disk. */
  const refileOpen = useCallback((change: (f: string) => string) => {
    const cur = noteRef.current;
    if (!cur) return;
    const f = change(cur.folder ?? '');
    if (f === (cur.folder ?? '')) return;
    const next = { ...cur, folder: f || undefined };
    noteRef.current = next;
    setNote(next);
  }, []);
  const renameFolder = useCallback(
    async (from: string, to: string) => {
      await persist();
      if (!folderResult(await window.paroh.notes.renameFolder(from, to))) return;
      const move = (f: string) => (f === from || f.startsWith(`${from}/`) ? to + f.slice(from.length) : f);
      refileOpen(move);
      if (folder) setFolder(move(folder));
      void reloadNotes();
      void reloadPages();
    },
    [persist, folderResult, refileOpen, folder, setFolder, reloadNotes, reloadPages],
  );
  const removeFolder = useCallback(
    async (path: string) => {
      await persist();
      if (!folderResult(await window.paroh.notes.removeFolder(path))) return;
      const up = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      refileOpen((f) => (f === path || f.startsWith(`${path}/`) ? [up, f.slice(path.length + 1)].filter(Boolean).join('/') : f));
      if (folder && (folder === path || folder.startsWith(`${path}/`))) setFolder(up || null);
      void reloadNotes();
      void reloadPages();
    },
    [persist, folderResult, refileOpen, folder, setFolder, reloadNotes, reloadPages],
  );
  const moveNote = useCallback(
    async (id: string, to: string) => {
      if (noteRef.current?.id === id) await persist();
      const r = await window.paroh.notes.move(id, to);
      if (!r.ok) return setLoadError(r.error);
      if (noteRef.current?.id === id) refileOpen(() => to);
      void reloadNotes();
    },
    [persist, refileOpen, reloadNotes],
  );

  const movePage = useCallback(
    async (id: string, to: string) => {
      const r = await window.paroh.pages.setFolder(id, to);
      if (!r.ok) return setLoadError(r.error);
      setPages((list) => (list ?? []).map((p) => (p.id === id ? r.value : p)));
      // A folder that holds only pages comes from the pages, so the folder list is read again.
      void reloadNotes();
    },
    [reloadNotes],
  );

  const select = useCallback(
    (id: string) => {
      setConfirmDelete(false);
      setAiRun(null);
      stopSpeech.current?.();
      onOpen(id);
    },
    [onOpen],
  );

  async function remove() {
    const n = noteRef.current;
    if (!n) return;
    window.clearTimeout(timer.current);
    dirty.current = false;
    const r = await window.paroh.notes.remove(n.id);
    if (!r.ok) return setLoadError(r.error);
    noteRef.current = null;
    setNote(null);
    setConfirmDelete(false);
    dropFromList(n.id);
    onOpen(undefined);
  }

  /** Deletes a note from the list's menu; the open note goes the same way as the Delete button. */
  async function deleteNote(id: string) {
    if (noteRef.current?.id === id) return remove();
    const r = await window.paroh.notes.remove(id);
    if (!r.ok) return setLoadError(r.error);
    dropFromList(id);
    dropTab(id);
  }

  /** Moves a page to the trash. It can come back from Trash at the bottom of the list. */
  async function trashPage(id: string) {
    const r = await window.paroh.pages.trash(id);
    if (!r.ok) return setLoadError(r.error);
    dropTab(`page:${id}`);
    if (page?.id === id) onOpen(undefined);
    await reloadPages();
    flash('Moved to the trash. Open Trash at the bottom of the list to bring it back.');
  }

  async function pinNote(id: string, on: boolean) {
    if (noteRef.current?.id === id) return update((n) => ({ ...n, pinned: on }), true);
    const r = await window.paroh.notes.load(id);
    if (!r.ok) return setLoadError(r.error);
    const saved = await window.paroh.notes.save({ ...r.value, pinned: on });
    if (!saved.ok) return setLoadError(saved.error);
    patchList(saved.value);
  }

  /** A flow diagram or board card at the cursor; in Source or Split it goes at the end. */
  function insertObject(block: Block) {
    if (mode === 'live' && editorRef.current) editorRef.current.insertObject(block);
    else update((n) => ({ ...n, blocks: [...n.blocks, block] }), true);
  }

  async function copyText() {
    const n = noteRef.current;
    if (!n) return;
    try {
      await navigator.clipboard.writeText([n.title, plainText(n.blocks)].filter(Boolean).join('\n\n'));
      setSave({ state: 'saved', at: n.updatedAt });
      flash('Copied');
    } catch {
      flash('Could not copy');
    }
  }

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  function flash(text: string) {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }

  // ---------- photos and videos ----------
  // Kept in this note's own folder (media/notes/<id>/) and shown on a line of their own, with a caption.
  const [camera, setCamera] = useState(false);
  async function addMedia(files: File[]) {
    const n = noteRef.current;
    if (!n || !files.length) return;
    const paths: string[] = [];
    for (const file of files) {
      const r = await uploadMedia(file, { kind: 'note', id: n.id });
      if (r.ok && (r.value.kind === 'image' || r.value.kind === 'video')) paths.push(r.value.path);
      else flash(r.ok ? 'Only photos and videos can go in a note.' : r.error);
    }
    if (!paths.length) return;
    // Source and Split views have no live editor: the photos go at the end of the note.
    if (editorRef.current) editorRef.current.insertMedia(paths);
    else update((x) => ({ ...x, blocks: [...x.blocks, ...paths.map((src) => newBlock('media', '', { src }))] }), true);
  }

  // ---------- dictation ----------
  // The note stays editable while you dictate. Each finished phrase is written where the cursor is, in
  // the note or in the title, as one step Ctrl+Z can undo; you can click, type and press Enter as usual.

  const onDictation = useCallback((s: DictationState) => {
    setLive(s);
    editorRef.current?.setLive(s.stage === 'listening' && s.hearing ? 'hearing' : s.pending > 0 ? 'writing' : null);
  }, []);

  const writePhrase = useCallback(
    (raw: string) => {
      const editor = editorRef.current;
      const cd = caretDict.current;
      if (!editor || !cd) return;
      const title = titleRef.current;
      if (title && isFocused(titleRef.current)) {
        const r = phraseIntoTitle(title.value, title.selectionStart ?? title.value.length, raw);
        update((n) => ({ ...n, title: r.title }));
        caretAfterRender(titleRef, r.caret);
        // A spoken break ends the title; the rest of the phrase starts the note.
        if (r.rest === null) return;
        editor.openFirstLine();
        const e = cd.phrase(editor.getBlocks(), editor.insertionPoint(), r.rest);
        if (e) editor.applyEdit(e);
        return;
      }
      const e = cd.phrase(editor.getBlocks(), editor.insertionPoint(), raw);
      if (e) editor.applyEdit(e);
    },
    [update],
  );

  const writeAction = useCallback(
    (a: DockAction) => {
      const editor = editorRef.current;
      const cd = caretDict.current;
      if (!editor || !cd) return;
      if (a.kind === 'undo') return editor.undo();
      const title = titleRef.current;
      if (title && isFocused(titleRef.current)) {
        if (a.kind === 'act') return editor.openFirstLine();
        const at = title.selectionStart ?? title.value.length;
        const before = title.value.slice(0, at).replace(/[\s.?!,;:]+$/, '');
        update((n) => ({ ...n, title: (before + a.value + title.value.slice(at)).slice(0, 200) }));
        return caretAfterRender(titleRef, before.length + 1);
      }
      const e = cd.action(editor.getBlocks(), editor.insertionPoint(), a);
      if (e) editor.applyEdit(e);
    },
    [update],
  );

  const startDictation = useCallback(async () => {
    if (dictRef.current) return;
    stopSpeech.current?.();
    setDictError(null);
    if (!noteRef.current) {
      const r = await window.paroh.notes.create();
      if (!r.ok) return setLoadError(r.error);
      adopt(r.value);
    }
    const n = noteRef.current!;
    editorRef.current?.checkpoint();
    beforeDictation.current = cloneBlocks(n.blocks);
    caretDict.current = new CaretDictation();
    const lang = language;
    const d = new LiveDictation(
      { phrase: (t) => writePhrase(t), action: (a) => writeAction(a) },
      {
        openMic: () => openMicrophone(pcmTapUrl),
        transcribe: (audio, onLoading) => transcribeAudio(audio, { language: lang, onProgress: (p) => p.stage === 'loading' && onLoading(p.percent) }),
      },
      onDictation,
    );
    dictRef.current = d;
    const r = await d.start();
    if (!r.ok) {
      dictRef.current = null;
      caretDict.current = null;
      setLive(null);
      setDictError(r.error);
      return;
    }
    // Show where the words will go: the cursor you had, or the end of the note.
    const editor = editorRef.current;
    if (editor && !isFocused(titleRef.current)) editor.focusAt(editor.insertionPoint());
  }, [adopt, language, onDictation, writePhrase, writeAction]);

  const stopDictation = useCallback(async () => {
    const d = dictRef.current;
    if (!d) return;
    const { phrases, seconds } = await d.stop();
    const problem = d.state().error;
    dictRef.current = null;
    caretDict.current = null;
    editorRef.current?.setLive(null);
    // What you said is kept as said, beside the note you shaped; only time that turned into words counts.
    const said = phrases.map((t) => newBlock('p', t));
    update((n) => ({ ...n, original: [...n.original, ...said].slice(-5000), spokenSeconds: n.spokenSeconds + (said.length ? seconds : 0) }), true);
    setLive(null);
    setDictError(problem);
  }, [update]);

  const discardDictation = useCallback(() => {
    if (!discardArmed) {
      setDiscardArmed(true);
      window.setTimeout(() => setDiscardArmed(false), 3000);
      flash('Press discard again to undo everything since you started dictating');
      return;
    }
    setDiscardArmed(false);
    dictRef.current?.cancel();
    dictRef.current = null;
    caretDict.current = null;
    const editor = editorRef.current;
    editor?.setLive(null);
    // Recorded, so Ctrl+Z brings the dictated text back if this was a mistake.
    editor?.setBlocks(beforeDictation.current, true);
    update((n) => ({ ...n, blocks: beforeDictation.current }), true);
    setLive(null);
  }, [discardArmed, update]);

  const tap = useCallback((a: DockAction) => dictRef.current?.tap(a), []);

  // While dictating, the keyboard types as usual; Esc stops.
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      // Esc in the tag field or a menu belongs to them.
      if (t.closest('input, select, [role="menu"], [role="dialog"]')) return;
      if (!dictRef.current) return;
      e.preventDefault();
      void stopDictation();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [live, stopDictation]);

  // ---------- AI ----------

  const runTool = useCallback(
    async (tool: NoteToolId, tone?: NoteTone) => {
      const n = noteRef.current;
      if (!n) return;
      const label = tool === 'tone' ? `Rewrite · ${NOTE_TONES.find((t) => t.id === tone)?.label ?? 'Calm'}` : (NOTE_TOOLS.find((t) => t.id === tool)?.label ?? 'AI');
      aiNote.current = n.id;
      setAiRun({ state: 'running', tool, label });
      const r = await window.paroh.localAi.run(tool, toolInput(n.title, n.blocks), tone, ai.model);
      if (aiNote.current !== n.id || noteRef.current?.id !== n.id) return;
      if (r.ok) setAiRun({ state: 'result', tool, label, result: r.value });
      else if (r.error === 'Stopped.') setAiRun(null);
      else setAiRun({ state: 'error', tool, label, message: r.error });
    },
    [ai.model],
  );

  function snapshot(n: Note): Snapshot {
    return { title: n.title, tags: [...n.tags], blocks: cloneBlocks(n.blocks), history: n.history };
  }

  function applyChange(next: (n: Note) => Note, message: string, label: string) {
    const n = noteRef.current;
    if (!n) return;
    undoRef.current = snapshot(n);
    const changed = next(n);
    if (changed.blocks !== n.blocks) editorRef.current?.setBlocks(changed.blocks, true);
    update(() => changed, true);
    setAiRun({ state: 'applied', tool: aiRun?.tool ?? 'cleanup', label, message, canUndo: true });
  }

  async function applyAi(how: AiApply) {
    if (aiRun?.state !== 'result') return;
    const { result, label } = aiRun;
    const n = noteRef.current;
    if (!n) return;
    const keep = (version: string): NoteVersion => ({ at: new Date().toISOString(), label: version, title: n.title, blocks: cloneBlocks(n.blocks) });
    if (how === 'copy') {
      const text =
        result.kind === 'blocks'
          ? plainText(result.blocks)
          : result.kind === 'summary'
            ? [result.text, ...result.points.map((p) => `• ${p}`)].join('\n')
            : result.kind === 'items'
              ? result.items.map((i) => `[ ] ${i}`).join('\n')
              : [...result.titles, result.tags.map((t) => `#${t}`).join(' ')].join('\n');
      await navigator.clipboard.writeText(text).catch(() => undefined);
      return flash('Copied');
    }
    if (result.kind === 'blocks') {
      if (how === 'replace') applyChange((x) => ({ ...x, blocks: keepMedia(x.blocks, result.blocks), history: [keep(`Before: ${label}`), ...x.history] }), 'Replaced. The version before is kept under “Original and earlier versions”.', label);
      else applyChange((x) => ({ ...x, blocks: appendBlocks(x.blocks, result.blocks) }), 'Added under your note.', label);
    } else if (result.kind === 'summary') {
      const top = [newBlock('h', 'Summary', { ai: true }), newBlock('p', result.text, { ai: true }), ...result.points.map((p) => newBlock('ul', p, { ai: true }))];
      applyChange((x) => ({ ...x, blocks: prependBlocks(x.blocks, top), summary: { text: result.text, points: result.points, at: new Date().toISOString(), model: result.model } }), 'Summary added at the top.', label);
    } else if (result.kind === 'items') {
      const todos = result.items.map((t) => newBlock('todo', t, { ai: true }));
      if (how === 'tasks') {
        let sent = 0;
        for (const text of result.items) if ((await window.paroh.tasks.create({ text: text.slice(0, 300) })).ok) sent++;
        setAiRun({ state: 'applied', tool: aiRun.tool, label, message: sent === result.items.length ? `Sent ${sent} to Tasks.` : `Sent ${sent} of ${result.items.length} to Tasks.`, canUndo: false });
      } else if (how === 'replace') applyChange((x) => ({ ...x, blocks: keepMedia(x.blocks, todos), history: [keep(`Before: ${label}`), ...x.history] }), 'Your note is now a checklist. The version before is kept below.', label);
      else applyChange((x) => ({ ...x, blocks: appendBlocks(x.blocks, [newBlock('h', label, { ai: true }), ...todos]) }), 'Added under your note.', label);
    } else if (result.kind === 'title' && how === 'append') {
      applyChange((x) => ({ ...x, tags: cleanTags([...x.tags, ...result.tags]) }), 'Tags added.', label);
    }
  }

  function undoAi() {
    const snap = undoRef.current;
    if (!snap) return;
    undoRef.current = null;
    editorRef.current?.setBlocks(snap.blocks, true);
    update((n) => ({ ...n, title: snap.title, tags: snap.tags, blocks: snap.blocks, history: snap.history }), true);
    setAiRun((r) => (r ? { state: 'applied', tool: r.tool, label: r.label, message: 'Undone. Your note is back as it was.', canUndo: false } : null));
  }

  // ---------- read aloud ----------

  function play() {
    const n = noteRef.current;
    if (!n) return;
    const lines = [{ id: 'title', text: n.title }, ...n.blocks.map((b) => ({ id: b.id, text: b.text }))];
    const onLine = (id: string | null) => editorRef.current?.highlight(id);
    const onEnd = () => {
      stopSpeech.current = null;
      setPlaying(false);
    };
    setVoiceError(null);
    if (reader.engine === 'neural' && !(reader.voiceOn && reader.voiceModel?.state === 'ready')) {
      setVoiceError('Get the neural voice first, or switch to the System voice.');
      return;
    }
    setPlaying(true);
    stopSpeech.current =
      reader.engine === 'neural'
        ? speakNeural(lines, { voice: voice.neuralVoice, speed: voice.rate, warmth: voice.warmth, onLine, onEnd, onLoading: setVoiceLoading, onError: setVoiceError })
        : speak(lines, { voiceURI: voice.voiceURI, rate: voice.rate, pitch: voice.pitch, onLine, onEnd });
  }

  // ---------- tags and title ----------

  function addTag(raw: string) {
    const tags = cleanTags([...(noteRef.current?.tags ?? []), raw]);
    update((n) => ({ ...n, tags }));
  }

  // Enter in the title starts the note on a fresh first line, rather than joining the words to the line already there.
  const onTitleKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      editorRef.current?.openFirstLine();
    }
  };

  const onNewNote = useCallback(() => void newNote(), [newNote]);
  const onNewPageClick = useCallback(() => void newPage(), [newPage]);
  const onAddFolder = useCallback((p: string) => void addFolder(p), [addFolder]);
  const onRenameFolder = useCallback((a: string, b: string) => void renameFolder(a, b), [renameFolder]);
  const onRemoveFolder = useCallback((p: string) => void removeFolder(p), [removeFolder]);
  const onMoveNote = useCallback((id: string, to: string) => void moveNote(id, to), [moveNote]);
  const onMovePage = useCallback((id: string, to: string) => void movePage(id, to), [movePage]);
  const pageFolderPick = useCallback(
    (id: string | null) => {
      const p = id ? pages?.find((x) => x.id === id) : undefined;
      if (!p) return null;
      return (
        <>
        <label className="np-folder-pick pg-folder-pick" title="The Notes folder this page is in">
          <Folder size={14} aria-hidden="true" />
          <select aria-label="Folder" value={p.folder ?? ''} onChange={(e) => onMovePage(p.id, e.target.value)}>
            <option value="">No folder</option>
            {notes.folders.map((f) => (
              <option key={f} value={f}>
                {f.replace(/\//g, ' / ')}
              </option>
            ))}
          </select>
        </label>
        <button className="icon-btn small pg-trash-btn" onClick={() => void trashPage(p.id)} aria-label="Move this page to the trash" title="Move to the trash (it can come back from Trash)">
          <Trash2 size={15} aria-hidden="true" />
        </button>
        </>
      );
    },
    // trashPage is a plain function that only reads refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages, notes.folders, onMovePage],
  );
  // Line numbers are a reading preference for this computer, so they live with the window, not in the note.
  const numbered = useLineNumbers();
  const toggleNumbers = useCallback(() => setLineNumbers(!numbered), [numbered]);
  // The editor view (Live, Source or Split), the page width and the margin line, chosen in the bar above.
  const chosenMode = useEditorMode();
  const wide = useWidePage();
  const margin = useMarginLine();
  const marginColor = useMarginColor();

  // Tabs: the notes you have open, like a code editor's. Remembered, at most eight.
  const [tabs, setTabsState] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(TABS_KEY) ?? '[]') as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_TABS) : [];
    } catch {
      return [];
    }
  });
  const shownId = shown?.id;
  // The board: every note, folder by folder. Shown in place of the note; picking a card opens it.
  // The overview in place of the note: the board (folders as columns) or the graph (boxes and lines).
  const [overview, setOverview] = useState<'board' | 'graph' | 'files' | null>(null);
  const boardOpen = overview !== null;
  const setBoardOpen = useCallback((on: boolean) => setOverview(on ? 'board' : null), [setOverview]);
  // The note in front always has a tab; the oldest tab gives way past eight.
  // A page open here gets a tab in the same row, as `page:<id>`, so notes and pages sit side by side.
  const pageTab = page?.id && page.id !== 'trash' ? `page:${page.id}` : null;
  const frontId = pageTab ?? (boardOpen ? null : (shownId ?? null));
  const openTabs = useMemo(() => (frontId && !tabs.includes(frontId) ? [...(tabs.length >= MAX_TABS ? tabs.slice(1) : tabs), frontId] : tabs), [frontId, tabs]);
  const tabsKey = openTabs.join('\n');
  useEffect(() => {
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(tabsKey ? tabsKey.split('\n') : []));
    } catch {
      // Kept until Paroh closes.
    }
  }, [tabsKey]);
  // A note that was deleted drops out of the tabs.
  const known = notes.items;
  const tabList: NoteTab[] = openTabs
    .map((id): NoteTab | null => {
      if (id.startsWith('page:')) {
        const pg = pages?.find((x) => x.id === id.slice(5));
        if (!pg || pg.trashedAt) return pages === null ? { id, title: 'Page', page: true } : null;
        return { id, title: pg.title.trim() || 'Untitled page', page: true };
      }
      const it = known?.find((n) => n.id === id);
      if (!it) return id === shownId && shown ? { id, title: shown.title.trim() || 'Untitled' } : null;
      return { id, title: id === shownId && shown ? shown.title.trim() || noteLabel(it.title, it.text) : noteLabel(it.title, it.text) };
    })
    .filter((t): t is NoteTab => t !== null);
  const openTab = useCallback(
    (id: string) => {
      if (id.startsWith('page:')) {
        setOverview(null);
        onOpenPage(id.slice(5));
      } else {
        setOverview(null);
        select(id);
      }
    },
    [onOpenPage, select, setOverview],
  );
  const closeTab = useCallback(
    (id: string) => {
      const i = openTabs.indexOf(id);
      const next = openTabs.filter((t) => t !== id);
      setTabsState(next);
      if (id !== frontId) return;
      const neighbour = next[Math.min(i, next.length - 1)];
      if (neighbour) openTab(neighbour);
      // No tab left: the folder view, so a closed note doesn't come straight back.
      else {
        if (page) onOpen(undefined);
        setOverview('files');
      }
    },
    [openTabs, frontId, openTab, page, onOpen, setOverview],
  );
  const dropTab = useCallback((id: string) => setTabsState((list) => list.filter((t) => t !== id)), []);
  const openOverview = useCallback(
    (which: 'board' | 'graph' | 'files') => {
      if (page) onOpen(undefined);
      setOverview((o) => (o === which && !page ? null : which));
    },
    [page, onOpen, setOverview],
  );
  const openBoard = useCallback(() => openOverview('board'), [openOverview]);
  const openFiles = useCallback(() => openOverview('files'), [openOverview]);
  const openGraph = useCallback(() => openOverview('graph'), [openOverview]);
  const openFromBoard = useCallback(
    (id: string) => {
      setBoardOpen(false);
      select(id);
    },
    [select, setBoardOpen],
  );

  // Source and Split show the note as Markdown. What you type there is read back into the note; a change
  // made elsewhere (an AI tool, a restore) shows up in the text because the note no longer matches it.
  const [draft, setDraft] = useState<{ id: string; text: string; md: string } | null>(null);
  const mode = live !== null ? 'live' : chosenMode;
  const noteMd = shown && mode !== 'live' ? blocksToMarkdown(shown.blocks) : '';
  const sourceText = shown && draft && draft.id === shown.id && draft.md === noteMd ? draft.text : noteMd;
  const onSource = useCallback(
    (text: string) => {
      const n = noteRef.current;
      if (!n) return;
      const blocks = markdownToBlocks(text);
      setDraft({ id: n.id, text, md: blocksToMarkdown(blocks) });
      update((x) => ({ ...x, blocks }));
    },
    [update, setDraft],
  );
  const hasText = !!shown && wordCount(shown.blocks) > 0;
  const recording = live !== null;
  // Text size, font, paper and sheet: one style for notes and for pages opened here.
  const ws = writingStyleProps(useWritingStyle());

  return (
    <div style={ws.style} className={`notepad ${ws.className} ${boardOpen && !page ? 'board-open' : ''} ${toolsOpen && !page && !focusMode ? 'tools-open' : ''} ${shown || openId || page || boardOpen ? 'has-note' : ''} ${listOpen && !focusMode ? '' : 'no-list'} ${sideOpen && !focusMode ? '' : 'no-side'}`}>
      <NoteExplorer
        items={notes.items}
        pages={pages}
        error={notes.error}
        folders={notes.folders}
        selectedId={boardOpen ? null : (activeId ?? null)}
        selectedPageId={page?.id ?? null}
        folder={folder}
        filter={filter}
        query={query}
        tag={tag}
        overview={page ? null : overview}
        onFolder={setFolder}
        onFilter={setFilter}
        onQuery={setQuery}
        onTag={setTag}
        onSelect={openFromBoard}
        onOpenPage={onOpenPage}
        onNew={onNewNote}
        onNewPage={onNewPageClick}
        onBoard={openBoard}
        onGraph={openGraph}
        onFiles={openFiles}
        onDeleteNote={(id) => void deleteNote(id)}
        onTrashPage={(id) => void trashPage(id)}
        onPinNote={(id, on) => void pinNote(id, on)}
        onOpenTrash={() => onOpenPage('trash')}
        onAddFolder={onAddFolder}
        onRenameFolder={onRenameFolder}
        onRemoveFolder={onRemoveFolder}
        onMoveNote={onMoveNote}
        onMovePage={onMovePage}
      />

      {page ? (
        <section className="np-main np-main-page" aria-label="Page">
          {pageTab && <EditorBar tabs={tabList} active={pageTab} page onOpen={openTab} onClose={closeTab} onBoard={openBoard} onGraph={openGraph} onFiles={openFiles} />}
          <div className="np-pages">
            <PagesPage embedded sharedTabs={!!pageTab} aside={pageAside && !focusMode} openId={page.id} onNavigate={onNavigate} onPagesChange={adoptPages} tabsExtra={pageFolderPick} />
          </div>
        </section>
      ) : (
      <>
      <section className="np-main" aria-label="Note">
        {overview === 'files' ? (
          <NoteFiles
            items={notes.items}
            pages={pages}
            folders={notes.folders}
            onOpenNote={openFromBoard}
            onOpenPage={(id) => {
              setOverview(null);
              onOpenPage(id);
            }}
            onMoveNote={onMoveNote}
            onMovePage={onMovePage}
            onAddFolder={(path) => void window.paroh.notes.addFolder(path).then(folderResult)}
            onNewNote={(f) => {
              setOverview(null);
              void newNote(f);
            }}
            onBoard={() => setOverview('board')}
            onGraph={() => setOverview('graph')}
          />
        ) : overview === 'graph' ? (
          <NoteGraph
            items={notes.items}
            pages={pages}
            folders={notes.folders}
            onOpenNote={openFromBoard}
            onOpenPage={(id) => {
              setBoardOpen(false);
              onOpenPage(id);
            }}
            onOpenFolder={(f) => {
              setBoardScope(f);
              setOverview('board');
            }}
            onBoard={() => setOverview('board')}
          />
        ) : boardOpen ? (
          <NoteBoard
            onGraph={() => setOverview('graph')}
            items={notes.items}
            pages={pages}
            folders={notes.folders}
            onOpenNote={openFromBoard}
            onOpenPage={(id) => {
              setBoardOpen(false);
              onOpenPage(id);
            }}
            onMoveNote={onMoveNote}
            onMovePage={onMovePage}
            onNew={(f) => {
              setBoardOpen(false);
              void newNote(f);
            }}
          />
        ) : shown ? (
          <>
          <EditorBar tabs={tabList} active={shown.id} onOpen={openTab} onClose={closeTab} onBoard={openBoard} onGraph={openGraph} onFiles={openFiles} />
          <div className={`np-page ${wide ? 'wide' : ''} ${mode === 'split' ? 'split' : ''}`} style={{ '--np-margin': marginCss(marginColor) } as CSSProperties}>
            <div className="np-head">
              <button className="icon-btn np-back" onClick={() => onOpen(undefined)} aria-label="Back to the list">
                <ChevronLeft size={19} aria-hidden="true" />
              </button>
              <span className="np-meta">{noteMeta(shown.createdAt, shown.spokenSeconds)}</span>
              <label className="np-folder-pick" title="The folder this note is in">
                <Folder size={14} aria-hidden="true" />
                <select aria-label="Folder" value={shown.folder ?? ''} onChange={(e) => void moveNote(shown.id, e.target.value)}>
                  <option value="">No folder</option>
                  {notes.folders.map((f) => (
                    <option key={f} value={f}>
                      {f.replace(/\//g, ' / ')}
                    </option>
                  ))}
                </select>
              </label>
              <span className={`np-save ${save.state}`} role="status">
                {save.state === 'saved' ? `● Saved ${save.at ? agoShort(save.at) : ''}` : save.state === 'error' ? `Not saved: ${save.message}` : '○ Saving…'}
              </span>
              <span className="np-head-actions">
                <button className="icon-btn" onClick={() => void pickFiles(PHOTO_OR_VIDEO).then((files) => addMedia(files))} aria-label="Add photos or videos" title="Add photos or videos (or drop them on the note)">
                  <ImagePlus size={17} aria-hidden="true" />
                </button>
                <InsertMenu onFlow={() => insertObject(newBlock('flow', '', { src: '' }))} onBoard={(b) => insertObject(newBlock('board', b.title || 'Untitled board', { src: b.id }))} onError={(m) => setLoadError(m)} />
                <button className="icon-btn" onClick={() => setCamera(true)} aria-label="Camera" title="Take a photo or video with the camera">
                  <Camera size={17} aria-hidden="true" />
                </button>
                <button className="icon-btn" onClick={() => update((n) => ({ ...n, pinned: !n.pinned }), true)} aria-pressed={shown.pinned} aria-label={shown.pinned ? 'Unpin' : 'Pin'} title={shown.pinned ? 'Unpin' : 'Pin to the top'}>
                  {shown.pinned ? <PinOff size={17} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />}
                </button>
                <button className="icon-btn" onClick={() => (playing ? stopSpeech.current?.() : play())} aria-pressed={playing} aria-label={playing ? 'Stop reading' : 'Read aloud'} title="Read aloud" disabled={!hasText && !playing}>
                  <Volume2 size={17} aria-hidden="true" />
                </button>
                <button className={`icon-btn ${numbered ? 'on' : ''}`} onClick={toggleNumbers} aria-pressed={numbered} aria-label="Line numbers" title={numbered ? 'Hide line numbers' : 'Show line numbers'}>
                  <ListOrdered size={17} aria-hidden="true" />
                </button>
                <button className="icon-btn" onClick={() => void copyText()} aria-label="Copy the note as text" title="Copy as text" disabled={!hasText}>
                  <Copy size={17} aria-hidden="true" />
                </button>
                <button className="icon-btn" onClick={() => update((n) => ({ ...n, archived: !n.archived }), true)} aria-label={shown.archived ? 'Unarchive' : 'Archive'} title={shown.archived ? 'Unarchive' : 'Archive'}>
                  {shown.archived ? <ArchiveRestore size={17} aria-hidden="true" /> : <Archive size={17} aria-hidden="true" />}
                </button>
                <button className="icon-btn" onClick={() => setConfirmDelete(true)} aria-label="Delete note" title="Delete">
                  <Trash2 size={17} aria-hidden="true" />
                </button>
                <button className="icon-btn np-tools-toggle" onClick={toggleSide} aria-pressed={sideBySide ? sideOpen : toolsOpen} aria-label="AI tools and Read aloud" title="AI tools and Read aloud (Ctrl+Shift+\)">
                  <PanelRight size={17} aria-hidden="true" />
                </button>
              </span>
            </div>
            {confirmDelete && (
              <div className="np-confirm" role="alertdialog" aria-label="Delete this note">
                <span>Delete this note, its photos and videos, and its earlier versions for good?</span>
                <button className="btn btn-small btn-danger" onClick={() => void remove()}>
                  Delete
                </button>
                <button className="btn btn-small" onClick={() => setConfirmDelete(false)} autoFocus>
                  Keep it
                </button>
              </div>
            )}
            {shown.archived && <p className="np-archived small muted">This note is archived. It stays out of the list until you unarchive it.</p>}
            <textarea ref={titleRef} className="np-title" rows={1} placeholder="Untitled" aria-label="Title" value={shown.title} maxLength={200} onChange={(e) => update((n) => ({ ...n, title: e.target.value.replace(/\n/g, ' ') }))} onKeyDown={onTitleKey} />
            <div className="np-tags" aria-label="Tags">
              {shown.tags.map((t) => (
                <span key={t} className="np-tag">
                  #{t}
                  <button className="np-tag-x" aria-label={`Remove tag ${t}`} onClick={() => update((n) => ({ ...n, tags: n.tags.filter((x) => x !== t) }))}>
                    <X size={11} aria-hidden="true" />
                  </button>
                </span>
              ))}
              {tagDraft === null ? (
                <button className="np-tag add" onClick={() => setTagDraft('')}>
                  <Plus size={12} aria-hidden="true" /> tag
                </button>
              ) : (
                <input
                  className="np-tag-input"
                  aria-label="New tag"
                  placeholder="tag"
                  autoFocus
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onBlur={() => {
                    if (tagDraft.trim()) addTag(tagDraft);
                    setTagDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      if (tagDraft.trim()) addTag(tagDraft);
                      setTagDraft('');
                    } else if (e.key === 'Escape') setTagDraft(null);
                  }}
                />
              )}
            </div>
            {mode === 'live' ? (
              <div className={`np-sheet live ${margin ? 'margin' : ''} ${numbered ? 'numbered' : ''}`}>
              <BlockEditorView
                docKey={shown.id}
                initial={shown.blocks}
                editorRef={editorRef}
                placeholder="Start typing, or tap the mic and just talk…"
                onChange={(blocks) => update((n) => ({ ...n, blocks }))}
                onFocusType={(t, id) => {
                  setEditorType(t);
                  setFocusLine(id);
                }}
                onFiles={(files) => void addMedia(files)}
                onOpenBoard={(id) => onNavigate({ name: 'boards', id })}
                numbered={numbered}
              />
              </div>
            ) : mode === 'source' ? (
              <div className={`np-sheet ${margin ? 'margin' : ''} numbered`}>
                <SourceEditor value={sourceText} onChange={onSource} numbered />
              </div>
            ) : (
              <div className="np-split">
                <div className={`np-sheet ${margin ? 'margin' : ''} numbered`}>
                  <SourceEditor value={sourceText} onChange={onSource} numbered />
                </div>
                <div className="np-split-preview" aria-label="Preview">
                  <NotePreview blocks={shown.blocks} />
                </div>
              </div>
            )}
            {camera && (
              <CameraDialog
                onClose={() => setCamera(false)}
                onCapture={(file) => {
                  setCamera(false);
                  void addMedia([file]);
                }}
              />
            )}
            {aiRun && (
              <AiResultCard
                run={aiRun}
                onApply={(how) => void applyAi(how)}
                onPickTitle={(title) => applyChange((x) => ({ ...x, title }), `Title set to “${title}”.`, aiRun.label)}
                onAddTags={(tags) => applyChange((x) => ({ ...x, tags: cleanTags([...x.tags, ...tags]) }), `Added ${tags.map((t) => `#${t}`).join(' ')}.`, aiRun.label)}
                onUndo={undoAi}
                onStop={() => void window.paroh.localAi.cancel()}
                onDismiss={() => setAiRun(null)}
              />
            )}
            <VersionsPanel
              original={shown.original}
              history={shown.history}
              current={shown.blocks}
              onRestore={(blocks, title, label) => {
                const n = noteRef.current;
                if (!n) return;
                const kept: NoteVersion = { at: new Date().toISOString(), label, title: n.title, blocks: cloneBlocks(n.blocks) };
                const copy = cloneBlocks(blocks).map((b) => ({ ...b, id: newBlock().id }));
                editorRef.current?.setBlocks(copy, true);
                update((x) => ({ ...x, blocks: copy, title: title ?? x.title, history: [kept, ...x.history] }), true);
                flash('Restored. The version before is kept too.');
              }}
            />
          </div>
          </>
        ) : (
          <div className="np-blank">
            {loadError ? (
              <p className="error-text" role="alert">
                {loadError}
              </p>
            ) : notes.items && notes.items.length === 0 ? (
              <>
                <p className="np-blank-title">A quiet page.</p>
                <p className="muted">Type it, or tap the mic and just talk. Lists, checkboxes and headings come from the dock while you speak.</p>
                <div className="np-blank-actions">
                  <button className="btn btn-primary btn-large" onClick={() => void newNote()}>
                    <Plus size={18} aria-hidden="true" /> New note
                  </button>
                  <button className="btn btn-large" onClick={() => void startDictation()}>
                    <Mic size={18} aria-hidden="true" /> Dictate
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">{notes.items ? 'Pick a note, or start a new one.' : 'Opening…'}</p>
            )}
          </div>
        )}

        {!boardOpen && (
          <DictationBar
            folded={(!dictOpen || focusMode) && !recording}
            onFold={(folded) => setDictOpen(!folded)}
            live={live}
            error={dictError}
            editorType={editorType}
            nextNumber={nextListNumber(shown?.blocks ?? [], focusLine)}
            language={language}
            onLanguage={(l) => {
              setLanguage(l);
              try {
                localStorage.setItem(LANG_KEY, l);
              } catch {
                // Kept for this session only.
              }
            }}
            onStart={() => void startDictation()}
            onStop={() => void stopDictation()}
            onPause={() => dictRef.current?.pause()}
            onResume={() => dictRef.current?.resume()}
            onDiscard={discardDictation}
            onTap={tap}
            onFormat={(t) => (t === 'undo' ? editorRef.current?.undo() : editorRef.current?.setType(t))}
          />
        )}
        {toast && (
          <div className="np-toast" role="status">
            {toast}
          </div>
        )}
      </section>

      <aside className="np-side" aria-label="AI tools and Read aloud" onKeyDown={(e) => e.key === 'Escape' && setToolsOpen(false)}>
        <button className="icon-btn np-side-close" onClick={() => setToolsOpen(false)} aria-label="Close AI tools and Read aloud">
          <X size={17} aria-hidden="true" />
        </button>
        <AiToolsPanel
          status={ai.status}
          model={ai.model}
          busy={aiRun?.state === 'running' || recording}
          hasText={hasText}
          onEnable={() => openRoomSettings({ focus: 'notepad-ai' })}
          onRefresh={() => void ai.refresh()}
          onChooseModel={ai.chooseModel}
          onRun={(tool, tone) => void runTool(tool, tone)}
        />
        <ReadAloudCard
          playing={playing}
          hasText={hasText}
          settings={voice}
          engine={reader.engine}
          voiceOn={reader.voiceOn}
          voiceModel={reader.voiceModel}
          loading={voiceLoading}
          error={voiceError}
          onSettings={(v) => {
            setVoice(v);
            setVoiceError(null);
          }}
          onPlay={play}
          onStop={() => stopSpeech.current?.()}
        />
        <QuickNoteHint shortcut={shortcut} />
      </aside>
      </>
      )}
    </div>
  );
}

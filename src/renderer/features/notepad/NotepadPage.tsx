import { Archive, ArchiveRestore, ChevronLeft, Copy, Mic, PanelRight, Pin, PinOff, Plus, Trash2, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { cleanTags, cloneBlocks, newBlock, plainText, wordCount } from '../../../shared/noteBlocks';
import { NOTE_TONES, NOTE_TOOLS, toolInput, type NoteTone, type NoteToolId } from '../../../shared/noteTools';
import type { Block, BlockType, Note, NoteVersion } from '../../../shared/types/Note';
import { appendBlocks, prependBlocks } from '../../domain/noteEditing';
import type { DockAction } from '../../domain/dictation';
import { transcribeAudio } from '../transcription/transcribe';
import { AiResultCard, AiToolsPanel, type AiApply, type AiRun } from './AiTools';
import { BlockEditorView } from './BlockEditorView';
import type { BlockEditor } from './blockEditor';
import { DictationBar, dockActionForKey } from './DictationBar';
import { agoShort, noteMeta } from './format';
import { LiveDictation, openMicrophone, type DictationState } from './liveDictation';
import { NoteListPane } from './NoteListPane';
import pcmTapUrl from './pcm.worklet.ts?worker&url';
import { speak } from './readAloud';
import { speakNeural } from '../voice/neuralVoice';
import { QuickNoteHint, ReadAloudCard, readVoiceSettings, useReadAloudEngine, VersionsPanel } from './SideCards';
import { filterNotes, useNotes, type NoteFilter } from './useNotes';
import { useLocalAi } from './useLocalAi';

interface Props {
  /** The note to show; without one the newest note opens. */
  openId?: string;
  onOpen: (id: string | undefined) => void;
}

type SaveState = { state: 'saved'; at?: string } | { state: 'pending' } | { state: 'saving' } | { state: 'error'; message: string };

interface Snapshot {
  title: string;
  tags: string[];
  blocks: Block[];
  history: NoteVersion[];
}

const LANG_KEY = 'paroh.dictation.lang';
const SAVE_DELAY_MS = 700;

function readLang(): string {
  try {
    return localStorage.getItem(LANG_KEY) ?? 'en';
  } catch {
    return 'en';
  }
}

/** The text the person said in this dictation: lines that are new, or that changed. */
function spokenLines(before: readonly Block[], after: readonly Block[]): Block[] {
  const old = new Map(before.map((b) => [b.id, b.text]));
  return after.filter((b) => b.text.trim() && old.get(b.id) !== b.text).map((b) => ({ ...b }));
}

/**
 * The Notepad (Make side): quick, voice-first notes. A list on the left, the page in the middle with
 * the dictation bar under it, and the AI tools and Read aloud on the right. Every change saves itself.
 */
export function NotepadPage({ openId, onOpen }: Props) {
  const notes = useNotes();
  const { patch: patchList, drop: dropFromList } = notes;
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState<Note | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ state: 'saved' });
  const [editorType, setEditorType] = useState<BlockType | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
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
  const shownBlocks = useRef('');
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
  const fallbackId = notes.items ? filterNotes(notes.items, filter, query)[0]?.id : undefined;
  const activeId = openId ?? fallbackId;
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
      // Leaving mid-dictation keeps what was said.
      if (d)
        void d.stop().then(({ blocks, seconds }) => {
          const n = noteRef.current;
          if (!n) return;
          void window.paroh.notes.save({ ...n, blocks: blocks.length ? blocks : n.blocks, original: [...n.original, ...spokenLines(beforeDictation.current, blocks)], spokenSeconds: n.spokenSeconds + seconds });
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

  const newNote = useCallback(async () => {
    await persist();
    const r = await window.paroh.notes.create();
    if (!r.ok) return setLoadError(r.error);
    setFilter((f) => (f === 'archived' ? 'all' : f));
    focusNext.current = true;
    adopt(r.value);
  }, [persist, adopt]);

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

  // ---------- dictation ----------

  const onDictation = useCallback(
    (s: DictationState) => {
      setLive(s);
      const editor = editorRef.current;
      const key = JSON.stringify(s.blocks.map((b) => [b.type, b.text, b.checked]));
      if (key !== shownBlocks.current) {
        shownBlocks.current = key;
        editor?.setBlocks(s.blocks);
        update((n) => ({ ...n, blocks: s.blocks }));
      }
      editor?.setLive(s.stage === 'listening' && s.hearing ? 'hearing' : s.pending > 0 ? 'writing' : null);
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
    const editor = editorRef.current;
    editor?.checkpoint();
    editor?.setReadOnly(true);
    beforeDictation.current = cloneBlocks(n.blocks);
    shownBlocks.current = '';
    const lang = language;
    const d = new LiveDictation(
      n.blocks,
      {
        openMic: () => openMicrophone(pcmTapUrl),
        transcribe: (audio, onLoading) => transcribeAudio(audio, { language: lang, onProgress: (p) => p.stage === 'loading' && onLoading(p.percent) }),
      },
      onDictation,
    );
    dictRef.current = d;
    const r = await d.start();
    // Space and Enter belong to the dictation now, not to whichever button was clicked last.
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (!r.ok) {
      dictRef.current = null;
      editorRef.current?.setReadOnly(false);
      setLive(null);
      setDictError(r.error);
    }
  }, [adopt, language, onDictation]);

  const stopDictation = useCallback(async () => {
    const d = dictRef.current;
    if (!d) return;
    const { blocks, seconds } = await d.stop();
    const problem = d.state().error;
    dictRef.current = null;
    const editor = editorRef.current;
    editor?.setLive(null);
    editor?.setReadOnly(false);
    const final = blocks.length ? blocks : beforeDictation.current;
    const said = spokenLines(beforeDictation.current, blocks);
    editor?.setBlocks(final);
    // Only time that turned into words makes this a voice note.
    update((n) => ({ ...n, blocks: final, original: [...n.original, ...said].slice(-5000), spokenSeconds: n.spokenSeconds + (said.length ? seconds : 0) }), true);
    setLive(null);
    setDictError(problem);
    editor?.focusEnd();
  }, [update]);

  const discardDictation = useCallback(() => {
    if (!discardArmed) {
      setDiscardArmed(true);
      window.setTimeout(() => setDiscardArmed(false), 3000);
      flash('Press discard again to throw this dictation away');
      return;
    }
    setDiscardArmed(false);
    dictRef.current?.cancel();
    dictRef.current = null;
    const editor = editorRef.current;
    editor?.setLive(null);
    editor?.setReadOnly(false);
    editor?.setBlocks(beforeDictation.current);
    update((n) => ({ ...n, blocks: beforeDictation.current }), true);
    setLive(null);
  }, [discardArmed, update]);

  const tap = useCallback((a: DockAction) => dictRef.current?.tap(a), []);

  // While dictating, the keyboard is the dock: . , ? ! Enter 1 - [ H Q P Backspace, Space pauses, Esc stops.
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const d = dictRef.current;
      if (!d) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        void stopDictation();
      } else if (e.key === ' ') {
        e.preventDefault();
        const st = d.state().stage;
        if (st === 'paused') d.resume();
        else d.pause();
      } else {
        const a = dockActionForKey(e.key);
        if (a && !t.closest('button')) {
          e.preventDefault();
          d.tap(a);
        }
      }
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
      if (how === 'replace') applyChange((x) => ({ ...x, blocks: result.blocks, history: [keep(`Before: ${label}`), ...x.history] }), 'Replaced. The version before is kept under “Original and earlier versions”.', label);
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
      } else if (how === 'replace') applyChange((x) => ({ ...x, blocks: todos, history: [keep(`Before: ${label}`), ...x.history] }), 'Your note is now a checklist. The version before is kept below.', label);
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

  const onTitleKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      editorRef.current?.focusStart();
    }
  };

  const onNewNote = useCallback(() => void newNote(), [newNote]);
  const hasText = !!shown && wordCount(shown.blocks) > 0;
  const recording = live !== null;

  return (
    <div className={`notepad ${toolsOpen ? 'tools-open' : ''} ${shown || openId ? 'has-note' : ''}`}>
      <NoteListPane items={notes.items} error={notes.error} selectedId={activeId ?? null} filter={filter} query={query} onFilter={setFilter} onQuery={setQuery} onSelect={select} onNew={onNewNote} />

      <section className="np-main" aria-label="Note">
        {shown ? (
          <div className="np-page">
            <div className="np-head">
              <button className="icon-btn np-back" onClick={() => onOpen(undefined)} aria-label="Back to the list">
                <ChevronLeft size={19} aria-hidden="true" />
              </button>
              <span className="np-meta">{noteMeta(shown.createdAt, shown.spokenSeconds)}</span>
              <span className={`np-save ${save.state}`} role="status">
                {save.state === 'saved' ? `● Saved ${save.at ? agoShort(save.at) : ''}` : save.state === 'error' ? `Not saved: ${save.message}` : '○ Saving…'}
              </span>
              <span className="np-head-actions">
                <button className="icon-btn" onClick={() => update((n) => ({ ...n, pinned: !n.pinned }), true)} aria-pressed={shown.pinned} aria-label={shown.pinned ? 'Unpin' : 'Pin'} title={shown.pinned ? 'Unpin' : 'Pin to the top'}>
                  {shown.pinned ? <PinOff size={17} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />}
                </button>
                <button className="icon-btn" onClick={() => (playing ? stopSpeech.current?.() : play())} aria-pressed={playing} aria-label={playing ? 'Stop reading' : 'Read aloud'} title="Read aloud" disabled={!hasText && !playing}>
                  <Volume2 size={17} aria-hidden="true" />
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
                <button className="icon-btn np-tools-toggle" onClick={() => setToolsOpen((o) => !o)} aria-pressed={toolsOpen} aria-label="AI tools and Read aloud" title="AI tools and Read aloud">
                  <PanelRight size={17} aria-hidden="true" />
                </button>
              </span>
            </div>
            {confirmDelete && (
              <div className="np-confirm" role="alertdialog" aria-label="Delete this note">
                <span>Delete this note and its earlier versions for good?</span>
                <button className="btn btn-small btn-danger" onClick={() => void remove()}>
                  Delete
                </button>
                <button className="btn btn-small" onClick={() => setConfirmDelete(false)} autoFocus>
                  Keep it
                </button>
              </div>
            )}
            {shown.archived && <p className="np-archived small muted">This note is archived. It stays out of the list until you unarchive it.</p>}
            <textarea className="np-title" rows={1} placeholder="Untitled" aria-label="Title" value={shown.title} maxLength={200} onChange={(e) => update((n) => ({ ...n, title: e.target.value.replace(/\n/g, ' ') }))} onKeyDown={onTitleKey} />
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
            <BlockEditorView
              docKey={shown.id}
              initial={shown.blocks}
              editorRef={editorRef}
              placeholder="Start typing, or tap the mic and just talk…"
              onChange={(blocks) => update((n) => ({ ...n, blocks }))}
              onFocusType={setEditorType}
            />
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

        <DictationBar
          live={live}
          error={dictError}
          editorType={recording ? null : editorType}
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
          onEnable={() => void ai.enable()}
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
    </div>
  );
}

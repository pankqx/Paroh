import { Check, Mic, Square, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { newBlock, wordCount } from '../../../shared/noteBlocks';
import type { Block, Note } from '../../../shared/types/Note';
import { BrandMark } from '../../components/BrandMark';
import { useAiFeature, useSpeechModel } from '../../hooks/useAiStatus';
import { transcribeAudio } from '../transcription/transcribe';
import { BlockEditorView } from './BlockEditorView';
import type { BlockEditor } from './blockEditor';
import { CaretDictation } from '../../domain/dictation';
import { LiveDictation, openMicrophone, type DictationState } from './liveDictation';
import pcmTapUrl from './pcm.worklet.ts?worker&url';

const SAVE_DELAY_MS = 500;

/**
 * The floating quick note (Ctrl+Alt+N): a small always-on-top page that saves into the Notepad as you
 * type. Nothing is created until you write a word, and closing never loses what you wrote.
 */
export function QuickNote() {
  const editorRef = useRef<BlockEditor | null>(null);
  const note = useRef<Note | null>(null);
  const pending = useRef<Block[] | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const [status, setStatus] = useState('Saves into your Notepad as you type');
  const [live, setLive] = useState<DictationState | null>(null);
  const dict = useRef<LiveDictation | null>(null);
  const spoken = useRef(0);
  const dictationOn = useAiFeature('transcription');
  const model = useSpeechModel();
  const canDictate = dictationOn === true && model?.state === 'ready';

  // Saves run one after another, so the first save (which creates the note) always finishes first.
  const flush = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    const blocks = pending.current;
    pending.current = null;
    if (!blocks) return chain.current;
    chain.current = chain.current.then(async () => {
      if (!note.current) {
        if (!wordCount(blocks)) return;
        const r = await window.paroh.notes.create({ blocks, spokenSeconds: spoken.current });
        if (r.ok) note.current = r.value;
        setStatus(r.ok ? 'Saved to your Notepad' : `Not saved: ${r.error}`);
        return;
      }
      const r = await window.paroh.notes.save({ ...note.current, blocks, spokenSeconds: spoken.current });
      if (r.ok) note.current = r.value;
      setStatus(r.ok ? 'Saved to your Notepad' : `Not saved: ${r.error}`);
    });
    return chain.current;
  }, []);

  const changed = useCallback(
    (blocks: Block[]) => {
      pending.current = blocks;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  const close = useCallback(async () => {
    if (dict.current) {
      // The words are already in the note (and on their way to disk); only the spoken time is added.
      const { phrases, seconds } = await dict.current.stop();
      dict.current = null;
      if (phrases.length) spoken.current += seconds;
      const ed = editorRef.current;
      if (ed) pending.current = ed.getBlocks();
    }
    await flush();
    await window.paroh.quickNote.close();
  }, [flush]);

  useEffect(() => {
    document.title = 'Quick note — Paroh';
    editorRef.current?.focusEnd();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        e.preventDefault();
        void close();
      }
    };
    const onLeave = () => void flush();
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [close, flush]);

  // Like the Notepad: the note stays editable, and what you say is written where the cursor is.
  async function toggleDictation() {
    const editor = editorRef.current;
    if (dict.current) {
      const { phrases, seconds } = await dict.current.stop();
      dict.current = null;
      if (phrases.length) spoken.current += seconds;
      editor?.setLive(null);
      setLive(null);
      if (editor && !editor.hasFocus()) editor.focusAt(editor.insertionPoint());
      return;
    }
    editor?.checkpoint();
    const cd = new CaretDictation();
    const write = (edit: ReturnType<CaretDictation['phrase']>) => {
      if (edit) editorRef.current?.applyEdit(edit);
    };
    const d = new LiveDictation(
      {
        phrase: (t) => {
          const ed = editorRef.current;
          if (ed) write(cd.phrase(ed.getBlocks(), ed.insertionPoint(), t));
        },
        action: (a) => {
          const ed = editorRef.current;
          if (!ed) return;
          if (a.kind === 'undo') ed.undo();
          else write(cd.action(ed.getBlocks(), ed.insertionPoint(), a));
        },
      },
      { openMic: () => openMicrophone(pcmTapUrl), transcribe: (audio) => transcribeAudio(audio, { language: localStorage.getItem('paroh.dictation.lang') ?? 'en' }) },
      (s) => {
        setLive(s);
        editorRef.current?.setLive(s.hearing ? 'hearing' : s.pending ? 'writing' : null);
      },
    );
    dict.current = d;
    if (!(await d.start()).ok) {
      dict.current = null;
      return;
    }
    if (editor) editor.focusAt(editor.insertionPoint());
  }


  return (
    <div className="quick-note">
      <header className="qn-bar">
        <BrandMark size={22} />
        <span className="qn-title">Quick note</span>
        <button className="icon-btn qn-close" onClick={() => void close()} aria-label="Save and close" title="Save and close (Esc)">
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      <main className="qn-body">
        <BlockEditorView docKey="quick" initial={[newBlock('p')]} editorRef={editorRef} placeholder="Write it down. It saves as you type." onChange={changed} label="Quick note" />
      </main>
      <footer className="qn-foot">
        <button
          className={`qn-mic ${live ? 'on' : ''}`}
          onClick={() => void toggleDictation()}
          disabled={!canDictate && !live}
          aria-label={live ? 'Stop dictating' : 'Dictate'}
          title={canDictate ? 'Dictate' : 'Turn on dictation in the Notepad first'}
        >
          {live ? <Square size={14} fill="currentColor" aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
        </button>
        <span className="qn-status small muted" role="status">
          {live ? (live.error ?? (live.pending ? 'Writing…' : live.hearing ? 'Listening…' : 'Talk any time')) : status}
        </span>
        <button className="btn btn-primary btn-small" onClick={() => void close()}>
          <Check size={14} aria-hidden="true" /> Done
        </button>
      </footer>
    </div>
  );
}

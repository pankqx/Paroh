import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cleanTranscript } from '../../domain/dictation';
import { useAiFeature, useSpeechModel } from '../../hooks/useAiStatus';
import { openRoomSettings } from '../../app/roomSettingsMenu';
import { LiveDictation, openMicrophone, type DictationState } from '../notepad/liveDictation';
import pcmTapUrl from '../notepad/pcm.worklet.ts?worker&url';
import { transcribeAudio } from '../transcription/transcribe';

/** Spoken words that start a new paragraph instead of being written. */
const NEW_PARAGRAPH = /\b(new paragraph|next paragraph|new line|next line)\b[\s,.!?;:]*/gi;

/**
 * Turns one finished phrase into what goes into the page: the words, with a space before them when the
 * cursor sits right after a word, and a new paragraph wherever you said "new paragraph" or "new line".
 * Exported for tests.
 */
export function phraseParts(raw: string, before: string): { text: string; breakBefore: boolean }[] {
  const said = cleanTranscript(raw);
  if (!said) return [];
  const parts: { text: string; breakBefore: boolean }[] = [];
  let last = 0;
  let breakNext = false;
  let prev = before;
  NEW_PARAGRAPH.lastIndex = 0;
  const push = (chunk: string) => {
    const words = chunk.trim();
    if (!words) return;
    const lead = !breakNext && prev && !/\s$/.test(prev) ? ' ' : '';
    // A new sentence or paragraph starts with a capital, whatever the model wrote.
    const startsSentence = breakNext || !prev.trim() || /[.!?]\s*$/.test(prev);
    const text = startsSentence ? words[0].toUpperCase() + words.slice(1) : words;
    parts.push({ text: lead + text, breakBefore: breakNext });
    prev = text;
    breakNext = false;
  };
  let m: RegExpExecArray | null;
  while ((m = NEW_PARAGRAPH.exec(said))) {
    push(said.slice(last, m.index));
    breakNext = true;
    last = m.index + m[0].length;
  }
  push(said.slice(last));
  if (breakNext) parts.push({ text: '', breakBefore: true });
  return parts;
}

export interface JournalDictation {
  /** Null when not listening. */
  state: DictationState | null;
  /** Dictation is switched on and the speech model is downloaded. */
  ready: boolean;
  toggle: () => Promise<void>;
}

/**
 * Voice typing for the journal: speak, and your words are written at the cursor as you pause, on this
 * computer with the same Whisper model as the Notepad. If dictation is not set up yet, the first press
 * opens the setting that turns it on.
 */
export function useJournalDictation(editor: Editor | null): JournalDictation {
  const [state, setState] = useState<DictationState | null>(null);
  const live = useRef<LiveDictation | null>(null);
  const on = useAiFeature('transcription');
  const model = useSpeechModel();
  const ready = on === true && model?.state === 'ready';
  const editorRef = useRef(editor);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const write = useCallback((raw: string) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const { from } = ed.state.selection;
    const before = ed.state.doc.textBetween(Math.max(0, from - 2), from, '\n', '\n');
    let chain = ed.chain().focus();
    for (const part of phraseParts(raw, before)) {
      if (part.breakBefore) chain = chain.splitBlock();
      if (part.text) chain = chain.insertContent(part.text);
    }
    chain.scrollIntoView().run();
  }, []);

  const toggle = useCallback(async () => {
    if (live.current) {
      const d = live.current;
      live.current = null;
      await d.stop();
      setState(null);
      return;
    }
    if (!ready) {
      openRoomSettings({ focus: 'transcription' });
      return;
    }
    const d = new LiveDictation(
      { phrase: write, action: () => {} },
      { openMic: () => openMicrophone(pcmTapUrl), transcribe: (audio) => transcribeAudio(audio, { language: localStorage.getItem('paroh.dictation.lang') ?? 'en' }) },
      (s) => setState(live.current === d ? s : null),
    );
    live.current = d;
    editorRef.current?.commands.focus();
    if (!(await d.start()).ok) {
      live.current = null;
      setState(d.state());
    }
  }, [ready, write]);

  // Leaving the page stops listening; whatever was already said has been written.
  useEffect(
    () => () => {
      live.current?.cancel();
      live.current = null;
    },
    [],
  );

  return { state, ready, toggle };
}

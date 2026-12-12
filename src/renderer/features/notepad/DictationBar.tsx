import { Mic, Pause, Play, Square, X } from 'lucide-react';
import { useState } from 'react';
import { SPEECH_MODEL } from '../../../shared/speechModel';
import type { BlockType } from '../../../shared/types/Note';
import type { DockAction } from '../../domain/dictation';
import { AI_CHANGED, formatMegabytes, useAiFeature, useSpeechModel } from '../../hooks/useAiStatus';
import { clock } from './format';
import type { DictationState } from './liveDictation';

export const DICTATION_LANGUAGES: { id: string; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'Hindi' },
  { id: 'kn', label: 'Kannada' },
  { id: 'ta', label: 'Tamil' },
  { id: 'te', label: 'Telugu' },
  { id: 'ml', label: 'Malayalam' },
  { id: 'mr', label: 'Marathi' },
  { id: 'bn', label: 'Bengali' },
  { id: 'ja', label: 'Japanese' },
  { id: 'es', label: 'Spanish' },
  { id: 'fr', label: 'French' },
  { id: 'de', label: 'German' },
];

interface Key {
  glyph: string;
  label: string;
  /** What it does while dictating. */
  live: DockAction;
  /** What it does to the line you are on while typing, if anything. */
  format?: BlockType | 'undo';
  /** The keyboard key that does the same while dictating. */
  kbd: string;
}

export const DOCK_KEYS: Key[] = [
  { glyph: '.', label: 'Full stop', live: { kind: 'punct', value: '.' }, kbd: '.' },
  { glyph: ',', label: 'Comma', live: { kind: 'punct', value: ',' }, kbd: ',' },
  { glyph: '?', label: 'Question mark', live: { kind: 'punct', value: '?' }, kbd: '?' },
  { glyph: '!', label: 'Exclamation mark', live: { kind: 'punct', value: '!' }, kbd: '!' },
  { glyph: '↵', label: 'New line', live: { kind: 'act', value: 'line' }, kbd: 'Enter' },
  { glyph: '¶', label: 'New paragraph', live: { kind: 'act', value: 'para' }, format: 'p', kbd: 'P' },
  { glyph: '1.', label: 'Numbered list', live: { kind: 'act', value: 'ol' }, format: 'ol', kbd: '1' },
  { glyph: '•', label: 'Bullet', live: { kind: 'act', value: 'ul' }, format: 'ul', kbd: '-' },
  { glyph: '☐', label: 'Checkbox', live: { kind: 'act', value: 'todo' }, format: 'todo', kbd: '[' },
  { glyph: 'H', label: 'Heading', live: { kind: 'act', value: 'h' }, format: 'h', kbd: 'H' },
  { glyph: '“', label: 'Quote', live: { kind: 'act', value: 'quote' }, format: 'quote', kbd: 'Q' },
  { glyph: '⌫', label: 'Undo', live: { kind: 'undo' }, format: 'undo', kbd: 'Backspace' },
];

/** Maps a key pressed while dictating to its dock action. */
export function dockActionForKey(key: string): DockAction | null {
  const k = key.length === 1 ? key.toLowerCase() : key;
  const map: Record<string, DockAction> = {
    '.': { kind: 'punct', value: '.' },
    ',': { kind: 'punct', value: ',' },
    '?': { kind: 'punct', value: '?' },
    '!': { kind: 'punct', value: '!' },
    Enter: { kind: 'act', value: 'line' },
    p: { kind: 'act', value: 'para' },
    '1': { kind: 'act', value: 'ol' },
    '-': { kind: 'act', value: 'ul' },
    '[': { kind: 'act', value: 'todo' },
    h: { kind: 'act', value: 'h' },
    q: { kind: 'act', value: 'quote' },
    Backspace: { kind: 'undo' },
  };
  return map[k] ?? null;
}

interface Props {
  live: DictationState | null;
  /** What went wrong with the last dictation, shown after it stopped. */
  error?: string | null;
  /** The style of the line the caret is in, while typing. */
  editorType: BlockType | null;
  language: string;
  onLanguage: (lang: string) => void;
  onStart: () => void;
  onStop: () => void;
  onPause: () => void;
  onResume: () => void;
  onDiscard: () => void;
  onTap: (a: DockAction) => void;
  onFormat: (t: BlockType | 'undo') => void;
}

/** The bottom of the Notepad: record, the dot waveform, the clock, and the symbol dock. */
export function DictationBar({ live, error = null, editorType, language, onLanguage, onStart, onStop, onPause, onResume, onDiscard, onTap, onFormat }: Props) {
  const enabled = useAiFeature('transcription');
  const model = useSpeechModel();
  const [setupError, setSetupError] = useState<string | null>(null);
  const recording = live !== null && live.stage !== 'done';
  const ready = enabled === true && model?.state === 'ready';

  async function setUp() {
    setSetupError(null);
    if (!enabled) {
      const on = await window.paroh.settings.setAiFeature('transcription', true);
      if (!on.ok) return setSetupError(on.error);
      window.dispatchEvent(new Event(AI_CHANGED));
    }
    if (model?.state === 'ready') return;
    const r = await window.paroh.ai.model.download();
    if (!r.ok) setSetupError(r.error);
  }

  const stage = live?.stage ?? 'idle';
  const writing = (live?.pending ?? 0) > 0 || stage === 'finishing';
  const chips = [
    { label: 'Listening', on: stage === 'listening' && !writing, hot: live?.hearing },
    { label: live?.loadingPercent != null ? `Loading speech model ${live.loadingPercent}%` : 'Writing', on: writing },
    { label: stage === 'paused' ? 'Paused' : 'Ready', on: !recording || stage === 'paused' },
  ];
  const levels = live?.levels ?? Array.from({ length: 48 }, () => 0);

  return (
    <section className={`np-dict ${recording ? 'recording' : ''} ${stage === 'paused' ? 'paused' : ''}`} aria-label="Dictation">
      {!ready && !recording ? (
        <div className="np-setup">
          <span className="np-setup-icon" aria-hidden="true">
            <Mic size={22} />
          </span>
          <div className="np-setup-text">
            <p className="np-setup-title">Talk, and Paroh writes it down</p>
            {model?.state === 'downloading' ? (
              <>
                <p className="small muted">
                  Getting the speech model ready… {formatMegabytes(model.receivedBytes)} of about {SPEECH_MODEL.approxMegabytes} MB
                </p>
                <progress max={SPEECH_MODEL.approxMegabytes * 1_000_000} value={model.receivedBytes} aria-label="Speech model download" />
              </>
            ) : (
              <p className="small muted">Dictation runs on this computer with Whisper. The model (about {SPEECH_MODEL.approxMegabytes} MB) downloads once; after that nothing you say leaves this laptop.</p>
            )}
            {(setupError ?? (model?.state === 'error' ? model.message : null)) && (
              <p className="error-text small" role="alert">
                {setupError ?? (model?.state === 'error' ? model.message : '')}
              </p>
            )}
          </div>
          {model?.state !== 'downloading' && (
            <button className="btn btn-primary" onClick={() => void setUp()}>
              {enabled ? 'Download the speech model' : 'Turn on dictation'}
            </button>
          )}
        </div>
      ) : (
        <div className="np-dict-row">
          <button className="np-rec" onClick={recording ? onStop : onStart} aria-label={recording ? 'Stop dictating' : 'Start dictating'} title={recording ? 'Stop (Esc)' : 'Dictate'} disabled={stage === 'starting' || stage === 'finishing'}>
            {recording ? <Square size={18} fill="currentColor" aria-hidden="true" /> : <Mic size={24} strokeWidth={1.9} aria-hidden="true" />}
          </button>
          <div className="np-wave" aria-hidden="true">
            {levels.map((l, i) => (
              <span key={i} className="np-wave-col">
                {[0, 1, 2, 3, 4].map((d) => (
                  <i key={d} className={recording && Math.abs(d - 2) < l * 3 + 0.5 && (d === 2 ? l > 0.04 : true) ? 'on' : ''} />
                ))}
              </span>
            ))}
          </div>
          <span className="np-clock" aria-live="off">
            {clock(live?.seconds ?? 0)}
          </span>
          {recording && (
            <span className="np-rec-side">
              <button className="icon-btn" onClick={stage === 'paused' ? onResume : onPause} aria-label={stage === 'paused' ? 'Resume' : 'Pause'} title={stage === 'paused' ? 'Resume (Space)' : 'Pause (Space)'}>
                {stage === 'paused' ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              </button>
              <button className="icon-btn" onClick={onDiscard} aria-label="Discard this dictation" title="Discard">
                <X size={18} aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
      )}

      <div className="np-dict-status">
        <span className="np-stages" aria-live="polite">
          {chips.map((c) => (
            <span key={c.label} className={`np-stage ${c.on ? 'on' : ''} ${c.hot ? 'hot' : ''}`}>
              {c.label}
            </span>
          ))}
        </span>
        <span className="np-whisper">
          On-device Whisper · nothing leaves this laptop
          <select className="np-lang" aria-label="Dictation language" value={language} onChange={(e) => onLanguage(e.target.value)} disabled={recording}>
            {DICTATION_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </span>
      </div>
      {(live?.error ?? error) && (
        <p className="error-text small" role="alert">
          {live?.error ?? error}
        </p>
      )}

      <div role="toolbar" aria-label={recording ? 'Symbol dock' : 'Format'} className="np-keys">
        {DOCK_KEYS.map((k) => {
          const active = recording ? k.live.kind === 'act' && k.live.value !== 'line' && k.live.value !== 'para' && live?.currentType === k.live.value : !!k.format && k.format !== 'p' && k.format === editorType;
          const glyph = k.glyph === '1.' && recording ? `${live?.nextNumber ?? 1}.` : k.glyph;
          const usable = recording ? stage !== 'finishing' : !!k.format;
          return (
            <button
              key={k.label}
              className={`np-key ${active ? 'on' : ''}`}
              aria-label={k.label}
              aria-pressed={k.format && k.format !== 'undo' ? !!active : undefined}
              title={recording ? `${k.label} (${k.kbd})` : k.format ? k.label : `${k.label}, while dictating`}
              disabled={!usable}
              // Keeps the caret in the note: the line you are on is the one that changes.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (recording ? onTap(k.live) : k.format && onFormat(k.format))}
            >
              {glyph}
            </button>
          );
        })}
      </div>
    </section>
  );
}

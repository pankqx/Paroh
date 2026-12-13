import { Download, Keyboard, Play, RotateCcw, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { plainText } from '../../../shared/noteBlocks';
import type { Block, NoteVersion } from '../../../shared/types/Note';
import { listTime } from './format';
import type { SpeechModelStatus } from '../../../shared/speechModel';
import { VOICE_MODEL, VOICES, type VoiceId } from '../../../shared/voiceModel';
import { AI_CHANGED, formatMegabytes, useAiFeature, useVoiceModel } from '../../hooks/useAiStatus';
import { loadVoices, speechAvailable } from './readAloud';

const VOICE_KEY = 'paroh.readAloud';

export type VoiceEngine = 'neural' | 'system';

export interface VoiceSettings {
  /** `null` until chosen: the neural voice once it is downloaded, the system voice before that. */
  engine: VoiceEngine | null;
  voiceURI: string | null;
  rate: number;
  pitch: number;
  neuralVoice: VoiceId;
  /** 0–1: how soft the neural voice sounds. */
  warmth: number;
}

export function readVoiceSettings(): VoiceSettings {
  const fallback: VoiceSettings = { engine: null, voiceURI: null, rate: 0.95, pitch: 1, neuralVoice: 'af_heart', warmth: 0.6 };
  try {
    const v = JSON.parse(localStorage.getItem(VOICE_KEY) ?? '{}') as Partial<VoiceSettings>;
    return {
      engine: v.engine === 'neural' || v.engine === 'system' ? v.engine : null,
      voiceURI: typeof v.voiceURI === 'string' ? v.voiceURI : null,
      rate: clampNum(v.rate, 0.6, 1.6, fallback.rate),
      pitch: clampNum(v.pitch, 0.6, 1.4, fallback.pitch),
      neuralVoice: VOICES.some((x) => x.id === v.neuralVoice) ? (v.neuralVoice as VoiceId) : fallback.neuralVoice,
      warmth: clampNum(v.warmth, 0, 1, fallback.warmth),
    };
  } catch {
    return fallback;
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function saveVoiceSettings(v: VoiceSettings): void {
  try {
    localStorage.setItem(VOICE_KEY, JSON.stringify(v));
  } catch {
    // Kept for this session only.
  }
}

/** Which voice Play uses: the one chosen, or the neural voice once it is on and downloaded. */
export function useReadAloudEngine(settings: VoiceSettings): { engine: VoiceEngine; voiceOn: boolean | null; voiceModel: SpeechModelStatus | null } {
  const voiceOn = useAiFeature('read-aloud');
  const voiceModel = useVoiceModel();
  const ready = voiceOn === true && voiceModel?.state === 'ready';
  return { engine: settings.engine ?? (ready ? 'neural' : 'system'), voiceOn, voiceModel };
}

interface ReadAloudProps {
  playing: boolean;
  hasText: boolean;
  settings: VoiceSettings;
  engine: VoiceEngine;
  voiceOn: boolean | null;
  voiceModel: SpeechModelStatus | null;
  /** While the neural voice loads: a percentage, or 0 before the first number. */
  loading: number | null;
  error: string | null;
  onSettings: (v: VoiceSettings) => void;
  onPlay: () => void;
  onStop: () => void;
}

/** Read aloud: a soft neural voice made on this laptop, or the system's own voices, with the line being read lit up. */
export function ReadAloudCard({ playing, hasText, settings, engine, voiceOn, voiceModel, loading, error, onSettings, onPlay, onStop }: ReadAloudProps) {
  const set = (patch: Partial<VoiceSettings>) => {
    const next = { ...settings, ...patch };
    saveVoiceSettings(next);
    onSettings(next);
  };
  const neuralReady = voiceOn === true && voiceModel?.state === 'ready';
  return (
    <section className="np-side-card" aria-labelledby="np-read-title">
      <h2 className="np-side-title" id="np-read-title">
        Read aloud
      </h2>
      <div className="segmented np-engine" role="group" aria-label="Voice">
        <button className={`seg-btn ${engine === 'neural' ? 'on' : ''}`} aria-pressed={engine === 'neural'} onClick={() => set({ engine: 'neural' })} disabled={playing}>
          Neural · soft
        </button>
        <button className={`seg-btn ${engine === 'system' ? 'on' : ''}`} aria-pressed={engine === 'system'} onClick={() => set({ engine: 'system' })} disabled={playing}>
          System
        </button>
      </div>
      {engine === 'neural' && !neuralReady ? (
        <NeuralVoiceSetup voiceOn={voiceOn} status={voiceModel} />
      ) : (
        <>
          {engine === 'neural' ? (
            <label className="np-field">
              <span>Voice</span>
              <select value={settings.neuralVoice} onChange={(e) => set({ neuralVoice: e.target.value as VoiceId })} disabled={playing}>
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} · {v.note}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <SystemVoicePicker settings={settings} set={set} />
          )}
          <label className="np-field">
            <span>
              Speed <output>{settings.rate.toFixed(2)}×</output>
            </span>
            <input type="range" min={0.6} max={1.6} step={0.05} value={settings.rate} onChange={(e) => set({ rate: Number(e.target.value) })} disabled={playing && engine === 'neural'} />
          </label>
          {engine === 'neural' ? (
            <label className="np-field">
              <span>
                Warmth <output>{Math.round(settings.warmth * 100)}</output>
              </span>
              <input type="range" min={0} max={1} step={0.05} value={settings.warmth} onChange={(e) => set({ warmth: Number(e.target.value) })} disabled={playing} />
            </label>
          ) : (
            <label className="np-field">
              <span>
                Pitch <output>{settings.pitch.toFixed(2)}</output>
              </span>
              <input type="range" min={0.6} max={1.4} step={0.05} value={settings.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} />
            </label>
          )}
          <button className={`btn ${playing ? '' : 'btn-primary'} np-play`} onClick={playing ? onStop : onPlay} disabled={!playing && !hasText}>
            {playing ? <Square size={14} fill="currentColor" aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
            {playing ? 'Stop reading' : 'Play this note'}
          </button>
          {playing && loading !== null && (
            <p className="micro muted" role="status">
              Warming up the voice{loading > 0 ? ` · ${loading}%` : '…'}
            </p>
          )}
        </>
      )}
      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function SystemVoicePicker({ settings, set }: { settings: VoiceSettings; set: (patch: Partial<VoiceSettings>) => void }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadVoices().then((v) => live && setVoices(v));
    return () => {
      live = false;
    };
  }, []);
  if (voices !== null && (!speechAvailable() || voices.length === 0)) {
    return (
      <p className="small muted">
        No system voices were found. On Ubuntu, install them with <code>sudo apt install speech-dispatcher espeak-ng</code>, then restart Paroh.
      </p>
    );
  }
  return (
    <label className="np-field">
      <span>Voice</span>
      <select value={settings.voiceURI ?? ''} onChange={(e) => set({ voiceURI: e.target.value || null })} disabled={!voices}>
        <option value="">System default</option>
        {(voices ?? []).map((v) => (
          <option key={v.voiceURI} value={v.voiceURI}>
            {v.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The one-time download, asked for right where the voice is used. Clicking is the consent: it also turns the switch on. */
function NeuralVoiceSetup({ voiceOn, status }: { voiceOn: boolean | null; status: SpeechModelStatus | null }) {
  const [error, setError] = useState<string | null>(null);
  async function download() {
    setError(null);
    if (!voiceOn) {
      const r = await window.paroh.settings.setAiFeature('read-aloud', true);
      if (!r.ok) return setError(r.error);
      window.dispatchEvent(new Event(AI_CHANGED));
    }
    const r = await window.paroh.ai.voice.download();
    if (!r.ok) setError(r.error);
  }
  const message = error ?? (status?.state === 'error' ? status.message : null);
  return (
    <div className="np-voice-setup" aria-live="polite">
      <p className="small">A soft, natural voice made on this laptop. Your notes never leave it.</p>
      {status?.state === 'downloading' ? (
        <div className="model-progress">
          <span className="micro muted">
            Downloading the voice… {formatMegabytes(status.receivedBytes)} of about {VOICE_MODEL.approxMegabytes} MB
          </span>
          <progress max={VOICE_MODEL.approxMegabytes * 1_000_000} value={status.receivedBytes} aria-label="Voice download" />
        </div>
      ) : (
        <>
          <button className="btn btn-primary np-play" onClick={() => void download()} disabled={voiceOn === null}>
            <Download size={15} aria-hidden="true" /> Get the voice · about {VOICE_MODEL.approxMegabytes} MB
          </button>
          <p className="micro muted">Kokoro, downloaded once from Hugging Face, with word lists from GitHub. After that it works offline.</p>
        </>
      )}
      {message && (
        <p className="error-text small" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

/** How to reach the floating quick note, and what to do where the desktop won't share the key. */
export function QuickNoteHint({ shortcut }: { shortcut: boolean | null }) {
  return (
    <section className="np-side-card np-hint" aria-label="Quick note">
      <p className="small">
        <Keyboard size={15} aria-hidden="true" /> <kbd className="kbd">Ctrl</kbd> <kbd className="kbd">Alt</kbd> <kbd className="kbd">N</kbd> opens a small floating note from anywhere.
      </p>
      {shortcut === false && (
        <p className="micro muted">
          This desktop kept the key for itself. Add it in Ubuntu: Settings → Keyboard → Custom Shortcuts, with the command <code>paroh --quick-note</code>.
        </p>
      )}
      <button className="btn btn-small" onClick={() => void window.paroh.quickNote.open()}>
        Open a quick note
      </button>
    </section>
  );
}

interface VersionsProps {
  original: Block[];
  history: NoteVersion[];
  current: Block[];
  onRestore: (blocks: Block[], title: string | null, label: string) => void;
}

/** Under the note: exactly what you said, and every version an AI tool or a restore replaced. */
export function VersionsPanel({ original, history, current, onRestore }: VersionsProps) {
  if (!original.length && !history.length) return null;
  const said = plainText(original);
  return (
    <details className="np-versions">
      <summary>
        <RotateCcw size={14} aria-hidden="true" /> Original and earlier versions
        <span className="muted"> · {history.length + (original.length ? 1 : 0)}</span>
      </summary>
      {original.length > 0 && (
        <div className="np-version">
          <div className="np-version-head">
            <b>As you said it</b>
            {plainText(current) !== said && (
              <button className="btn btn-small" onClick={() => onRestore(original, null, 'Before restoring the original')}>
                Restore original
              </button>
            )}
          </div>
          <p className="np-version-text">{said}</p>
        </div>
      )}
      {history.map((v, i) => (
        <div key={`${v.at}-${i}`} className="np-version">
          <div className="np-version-head">
            <span>
              <b>{v.label}</b> <span className="muted">· {listTime(v.at)}</span>
            </span>
            <button className="btn btn-small" onClick={() => onRestore(v.blocks, v.title, 'Before restoring an earlier version')}>
              Restore
            </button>
          </div>
          <p className="np-version-text">{plainText(v.blocks).slice(0, 400)}</p>
        </div>
      ))}
    </details>
  );
}

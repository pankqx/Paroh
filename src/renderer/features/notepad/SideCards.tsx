import { Keyboard, Play, RotateCcw, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { plainText } from '../../../shared/noteBlocks';
import type { Block, NoteVersion } from '../../../shared/types/Note';
import { listTime } from './format';
import { loadVoices, speechAvailable } from './readAloud';

const VOICE_KEY = 'paroh.readAloud';

export interface VoiceSettings {
  voiceURI: string | null;
  rate: number;
  pitch: number;
}

export function readVoiceSettings(): VoiceSettings {
  try {
    const v = JSON.parse(localStorage.getItem(VOICE_KEY) ?? '{}') as Partial<VoiceSettings>;
    return { voiceURI: typeof v.voiceURI === 'string' ? v.voiceURI : null, rate: clampNum(v.rate, 0.6, 1.6, 0.95), pitch: clampNum(v.pitch, 0.6, 1.4, 1) };
  } catch {
    return { voiceURI: null, rate: 0.95, pitch: 1 };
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

interface ReadAloudProps {
  playing: boolean;
  hasText: boolean;
  settings: VoiceSettings;
  onSettings: (v: VoiceSettings) => void;
  onPlay: () => void;
  onStop: () => void;
}

/** Read aloud: the system's voices, at your speed, with the line being read lit up in the note. */
export function ReadAloudCard({ playing, hasText, settings, onSettings, onPlay, onStop }: ReadAloudProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadVoices().then((v) => live && setVoices(v));
    return () => {
      live = false;
    };
  }, []);
  const set = (patch: Partial<VoiceSettings>) => {
    const next = { ...settings, ...patch };
    saveVoiceSettings(next);
    onSettings(next);
  };
  const none = voices !== null && (!speechAvailable() || voices.length === 0);
  return (
    <section className="np-side-card" aria-labelledby="np-read-title">
      <h2 className="np-side-title" id="np-read-title">
        Read aloud
      </h2>
      {none ? (
        <p className="small muted">
          No system voices were found. On Ubuntu, install them with <code>sudo apt install speech-dispatcher espeak-ng</code>, then restart Paroh.
        </p>
      ) : (
        <>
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
          <label className="np-field">
            <span>
              Speed <output>{settings.rate.toFixed(2)}×</output>
            </span>
            <input type="range" min={0.6} max={1.6} step={0.05} value={settings.rate} onChange={(e) => set({ rate: Number(e.target.value) })} />
          </label>
          <label className="np-field">
            <span>
              Pitch <output>{settings.pitch.toFixed(2)}</output>
            </span>
            <input type="range" min={0.6} max={1.4} step={0.05} value={settings.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} />
          </label>
          <button className={`btn ${playing ? '' : 'btn-primary'} np-play`} onClick={playing ? onStop : onPlay} disabled={!playing && !hasText}>
            {playing ? <Square size={14} fill="currentColor" aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
            {playing ? 'Stop reading' : 'Play this note'}
          </button>
        </>
      )}
    </section>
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

import { useCallback, useEffect, useState } from 'react';
import { AI_FEATURES, type AiFeatureId } from '../../../shared/aiFeatures';
import type { SettingsView } from '../../../shared/ipc-contract';
import { AI_CHANGED } from '../../hooks/useAiStatus';
import { ApiKeyField, AskIndexPanel, LocalAiPanel, SpeechModelPanel, VoiceModelPanel } from './AiFeatureDetails';

/** The settings as main has them, read again whenever an AI switch changes anywhere in the window. */
export function useSettingsView(): [SettingsView | null, () => Promise<void>] {
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const load = useCallback(async () => {
    setSettings(await window.paroh.settings.get());
  }, []);
  useEffect(() => {
    let live = true;
    const read = () => void window.paroh.settings.get().then((s) => live && setSettings(s));
    read();
    window.addEventListener(AI_CHANGED, read);
    return () => {
      live = false;
      window.removeEventListener(AI_CHANGED, read);
    };
  }, []);
  return [settings, load];
}

/** One AI feature: its switch, what (if anything) leaves the computer, and its setup (downloads, key, Ollama) once on. */
export function AiFeatureRow({ id, settings, onChanged }: { id: AiFeatureId; settings: SettingsView | null; onChanged: () => void }) {
  const f = AI_FEATURES.find((x) => x.id === id)!;
  const saved = settings?.aiFeatures[id] === true;
  // The switch moves at once; the saved value takes over again when the settings are read back.
  const [flipped, setFlipped] = useState<{ to: boolean; from: boolean } | null>(null);
  const on = flipped && flipped.from === saved ? flipped.to : saved;
  const [error, setError] = useState<string | null>(null);

  async function toggle(next: boolean) {
    setFlipped({ to: next, from: saved });
    const r = await window.paroh.settings.setAiFeature(id, next);
    setError(r.ok ? null : r.error);
    if (!r.ok) setFlipped(null);
    // Every open reader of this switch (the Notepad's dock, the gear panel, Settings) reads it again.
    window.dispatchEvent(new Event(AI_CHANGED));
    onChanged();
  }

  return (
    <li className="ai-row" data-feature={id}>
      <label className="switch-label">
        <input type="checkbox" role="switch" checked={on} onChange={(e) => void toggle(e.target.checked)} aria-describedby={`ai-${id}-desc`} />
        <span className="ai-name">{f.label}</span>
      </label>
      <p className="small muted" id={`ai-${id}-desc`}>
        {f.leavesDevice}
      </p>
      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}
      {on && settings && id === 'editors-note' && <ApiKeyField settings={settings} onChanged={onChanged} />}
      {on && id === 'transcription' && <SpeechModelPanel />}
      {on && id === 'notepad-ai' && <LocalAiPanel />}
      {on && id === 'read-aloud' && <VoiceModelPanel />}
      {on && id === 'ask-notes' && <AskIndexPanel />}
    </li>
  );
}

/** The daily reminder's time, with Save and Turn off. */
export function ReminderField({ settings, onChanged }: { settings: SettingsView | null; onChanged: () => void }) {
  const [time, setTime] = useState(settings?.reminderTime ?? '');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const saved = settings?.reminderTime ?? '';
  // When the saved time arrives or changes elsewhere, the field follows it.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setTime(saved);
  }

  async function save(next: string | null) {
    const r = await window.paroh.settings.setReminder(next);
    if (!r.ok) return setMessage({ error: true, text: r.error });
    setMessage({ error: false, text: next ? `A gentle reminder will appear at ${next} each day.` : 'Daily reminder turned off.' });
    onChanged();
  }

  return (
    <>
      <div className="settings-actions">
        <label className="field inline-field">
          <span>Time</span>
          <input className="filter-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <button className="btn" onClick={() => void save(time || null)} disabled={!settings || time === saved}>
          Save
        </button>
        {saved && (
          <button className="btn" onClick={() => void save(null)}>
            Turn off
          </button>
        )}
      </div>
      {message && (
        <p className={message.error ? 'error-text small' : 'small muted'} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
    </>
  );
}

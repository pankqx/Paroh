import { useEffect, useState } from 'react';
import { SPEECH_MODEL } from '../../../shared/speechModel';
import type { SettingsView } from '../../../shared/ipc-contract';
import { VOICE_MODEL } from '../../../shared/voiceModel';
import { formatMegabytes, useSpeechModel, useVoiceModel } from '../../hooks/useAiStatus';
import { MODEL_ROLES, type IndexStatus, type ModelRole } from '../../../shared/localAi';
import { AI_CHANGED } from '../../hooks/useAiStatus';
import { useLocalModels } from '../ask/useLocalModels';
import { useLocalAi } from '../notepad/useLocalAi';

/** The Anthropic API key for Editor's Note. The key goes to main once and never comes back. */
export function ApiKeyField({ settings, onChanged }: { settings: SettingsView; onChanged: () => void }) {
  const [key, setKey] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(value: string | null) {
    const r = await window.paroh.ai.setApiKey(value);
    if (!r.ok) return setError(r.error);
    setError(null);
    setKey('');
    setReplacing(false);
    onChanged();
  }

  return (
    <div className="ai-details">
      {settings.hasApiKey && !replacing ? (
        <div className="settings-actions">
          <span className="small">Your Anthropic API key is saved{settings.apiKeyEncrypted ? ', encrypted with this computer’s keyring' : ''}.</span>
          <button className="btn" onClick={() => setReplacing(true)}>
            Replace key
          </button>
          <button className="btn" onClick={() => void save(null)}>
            Forget key
          </button>
        </div>
      ) : (
        <form
          className="settings-actions"
          onSubmit={(e) => {
            e.preventDefault();
            void save(key);
          }}
        >
          <label className="field inline-field">
            <span>Anthropic API key</span>
            <input className="filter-input api-key-input" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit" disabled={!key.trim()}>
            Save key
          </button>
          {replacing && (
            <button className="btn" type="button" onClick={() => setReplacing(false)}>
              Cancel
            </button>
          )}
        </form>
      )}
      <p className="micro muted">
        Get a key at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">console.anthropic.com</a>. Anthropic bills that key directly; one note usually costs a few cents.
        {settings.hasApiKey && !settings.apiKeyEncrypted && ' This computer has no keyring, so the key is stored obscured rather than encrypted, readable only by your user account.'}
      </p>
      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Download, progress and removal of the on-device speech model. */
export function SpeechModelPanel() {
  return <DownloadedModelPanel kind="speech" />;
}

/** The same for the Kokoro voice that Read aloud uses. */
export function VoiceModelPanel() {
  return <DownloadedModelPanel kind="voice" />;
}

const MODEL_TEXT = {
  speech: {
    name: 'speech model',
    size: SPEECH_MODEL.approxMegabytes,
    ready: 'Transcribe any recording from Audio Logs.',
    source: 'Whisper base, from Hugging Face. Downloaded once, used offline.',
  },
  voice: {
    name: 'voice',
    size: VOICE_MODEL.approxMegabytes,
    ready: 'Choose “Neural · soft” in the Notepad’s Read aloud card.',
    source: 'Kokoro-82M from Hugging Face, with misaki word lists from GitHub. Downloaded once, used offline.',
  },
};

function DownloadedModelPanel({ kind }: { kind: 'speech' | 'voice' }) {
  const speech = useSpeechModel();
  const voice = useVoiceModel();
  const status = kind === 'voice' ? voice : speech;
  const text = MODEL_TEXT[kind];
  const api = () => (kind === 'voice' ? window.paroh.ai.voice : window.paroh.ai.model);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    const r = await api().download();
    if (!r.ok) setError(r.error);
  }

  async function remove() {
    const r = await api().remove();
    if (!r.ok) setError(r.error);
  }

  return (
    <div className="ai-details" aria-live="polite">
      {status?.state === 'ready' && (
        <div className="settings-actions">
          <span className="small">
            {kind === 'voice' ? 'Voice' : 'Speech model'} ready ({formatMegabytes(status.bytes)}). {text.ready}
          </span>
          <button className="btn" onClick={() => void remove()}>
            Remove {kind === 'voice' ? 'voice' : 'model'}
          </button>
        </div>
      )}
      {status?.state === 'downloading' && (
        <div className="model-progress">
          <span className="small">
            Downloading the {text.name}… {formatMegabytes(status.receivedBytes)} of about {text.size} MB
          </span>
          <progress max={text.size * 1_000_000} value={status.receivedBytes} aria-label={`${kind === 'voice' ? 'Voice' : 'Speech model'} download`} />
        </div>
      )}
      {(status?.state === 'missing' || status?.state === 'error') && (
        <div className="settings-actions">
          <button className="btn btn-primary" onClick={() => void download()}>
            Download {kind === 'voice' ? 'the voice' : 'speech model'} (about {text.size} MB)
          </button>
          <span className="micro muted">{text.source}</span>
        </div>
      )}
      {(error ?? (status?.state === 'error' ? status.message : null)) && (
        <p className="error-text small" role="alert">
          {error ?? (status?.state === 'error' ? status.message : '')}
        </p>
      )}
    </div>
  );
}

/** Whether Ollama is running here and which model the Notepad's tools will use. */
export function LocalAiPanel() {
  const { status, refresh } = useLocalAi();
  return (
    <div className="ai-details" aria-live="polite">
      {status === null && <span className="small muted">Looking for Ollama…</span>}
      {status && status.reachable && status.model && (
        <span className="small">
          Ollama is running. Notes and the journal write with <b>{status.model}</b>; change it under “Models on this laptop” below.
        </span>
      )}
      {status && (!status.reachable || !status.model) && (
        <div className="settings-actions">
          <span className="small">{status.error}</span>
          <button className="btn" onClick={() => void refresh()}>
            Check again
          </button>
        </div>
      )}
      <p className="micro muted">
        Get Ollama from <a href="https://ollama.com/download" target="_blank" rel="noreferrer">ollama.com</a>, then run “ollama pull qwen3.5:4b”. Paroh only ever talks to Ollama on this computer.
      </p>
    </div>
  );
}

/** Which Ollama model does which job. "Automatic" lets Paroh pick the best one installed. */
export function LocalModelsPanel() {
  const { view, refresh } = useLocalModels();
  async function pick(role: ModelRole, name: string) {
    await window.paroh.localAi.setModel(role, name || null);
    window.dispatchEvent(new Event(AI_CHANGED));
    await refresh();
  }
  if (!view) return <p className="small muted">Looking for Ollama…</p>;
  if (!view.reachable) {
    return (
      <div className="settings-actions">
        <span className="small">{view.error ?? 'Ollama is not running on this computer.'}</span>
        <button className="btn" onClick={() => void refresh()}>
          Check again
        </button>
      </div>
    );
  }
  return (
    <div className="ai-roles">
      {MODEL_ROLES.map((role) => {
        const choices = view.installed.filter((m) => m.embedding === role.embedding);
        const using = view.roles[role.id];
        return (
          <label key={role.id} className="ai-role">
            <span className="ai-role-label">
              {role.label}
              {!using && <span className="micro muted">Nothing installed yet · ollama pull {role.suggested}</span>}
            </span>
            <select value={view.picked[role.id] ?? ''} onChange={(e) => void pick(role.id, e.target.value)}>
              <option value="">Automatic{using && !view.picked[role.id] ? ` (${using})` : ''}</option>
              {choices.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <p className="micro muted">Suggested: {MODEL_ROLES.map((r) => r.suggested).join(', ')}. Pull them with “ollama pull &lt;name&gt;”.</p>
    </div>
  );
}

/** The meaning index behind Ask Paroh: how big it is, and a way to delete it. It is rebuilt from your files when needed. */
export function AskIndexPanel() {
  const [status, setStatus] = useState<IndexStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void window.paroh.localAi.index.status().then((s) => live && setStatus(s));
    const off = window.paroh.localAi.index.onChanged(setStatus);
    return () => {
      live = false;
      off();
    };
  }, []);

  async function forget() {
    const r = await window.paroh.localAi.index.forget();
    setMessage(r.ok ? 'Forgotten. Paroh reads your notes again the next time you ask.' : r.error);
    setStatus(await window.paroh.localAi.index.status());
  }

  const text =
    status === null
      ? 'Reading the index…'
      : status.state === 'indexing'
        ? `Reading your notes… ${status.done} of ${status.total}`
        : status.passages > 0
          ? `${status.passages} passages indexed${status.model ? ` with ${status.model}` : ''}, kept in Paroh’s app folder, not your vault.`
          : 'Nothing indexed yet. Paroh reads your notes the first time you ask.';
  return (
    <div className="ai-details" aria-live="polite">
      <div className="settings-actions">
        <span className="small">{text}</span>
        <button className="btn" onClick={() => void forget()} disabled={!status || status.passages === 0 || status.state === 'indexing'}>
          Forget the index
        </button>
      </div>
      {message && <p className="micro muted">{message}</p>}
    </div>
  );
}

import { ChevronDown, Copy, ListChecks, RefreshCw, Square, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NOTE_TONES, NOTE_TOOLS, type LocalAiStatus, type NoteTone, type NoteToolId, type NoteToolResult } from '../../../shared/noteTools';

/** One AI tool's life in the note: thinking, a preview to keep or discard, then done with Undo. */
export type AiRun =
  | { state: 'running'; tool: NoteToolId; label: string }
  | { state: 'result'; tool: NoteToolId; label: string; result: NoteToolResult }
  | { state: 'applied'; tool: NoteToolId; label: string; message: string; canUndo: boolean }
  | { state: 'error'; tool: NoteToolId; label: string; message: string };

export type AiApply = 'replace' | 'append' | 'top' | 'tasks' | 'copy';

interface PanelProps {
  status: LocalAiStatus | null;
  model: string | null;
  busy: boolean;
  hasText: boolean;
  onEnable: () => void;
  onRefresh: () => void;
  onChooseModel: (name: string) => void;
  onRun: (tool: NoteToolId, tone?: NoteTone) => void;
}

/** The right column's AI tools: what runs, where, and one button per tool. */
export function AiToolsPanel({ status, model, busy, hasText, onEnable, onRefresh, onChooseModel, onRun }: PanelProps) {
  const [tones, setTones] = useState(false);
  const ready = !!status?.enabled && !!status.reachable && !!status.model;
  return (
    <section className="np-side-card np-ai" aria-labelledby="np-ai-title">
      <h2 className="np-side-title" id="np-ai-title">
        AI tools · local
      </h2>
      {status === null && <p className="small muted">Looking for Ollama…</p>}
      {status && !status.enabled && (
        <>
          <p className="small muted">Clean up, summarise or turn a note into a checklist with a model running on this computer. Off until you turn it on.</p>
          <button className="btn btn-primary btn-small" onClick={onEnable}>
            Turn on in settings
          </button>
        </>
      )}
      {status?.enabled && !ready && (
        <>
          <p className="small muted">{status.error ?? 'Ollama is not ready.'}</p>
          <button className="btn btn-small" onClick={onRefresh}>
            <RefreshCw size={14} aria-hidden="true" /> Check again
          </button>
        </>
      )}
      {ready && (
        <>
          <p className="small muted">
            {status.models.length > 1 ? (
              <label className="np-model">
                <span className="visually-hidden">Model</span>
                <select value={model ?? ''} onChange={(e) => onChooseModel(e.target.value)} aria-label="Model">
                  {status.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} aria-hidden="true" />
              </label>
            ) : (
              <b>{model}</b>
            )}{' '}
            on this laptop. Every change is marked ✦ and can be undone.
          </p>
          <div className="np-tools">
            {NOTE_TOOLS.map((t) => (
              <div key={t.id} className="np-tool-wrap">
                <button
                  className="np-tool"
                  disabled={busy || !hasText}
                  title={hasText ? t.hint : 'Write or dictate something first'}
                  aria-expanded={t.id === 'tone' ? tones : undefined}
                  onClick={() => (t.id === 'tone' ? setTones((o) => !o) : onRun(t.id))}
                >
                  <span className="np-star" aria-hidden="true">
                    ✦
                  </span>
                  <span className="np-tool-label">{t.label}</span>
                </button>
                {t.id === 'tone' && tones && (
                  <div className="np-tones" role="group" aria-label="Tone">
                    {NOTE_TONES.map((tone) => (
                      <button
                        key={tone.id}
                        className="np-filter"
                        disabled={busy || !hasText}
                        onClick={() => {
                          setTones(false);
                          onRun('tone', tone.id);
                        }}
                      >
                        {tone.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

interface CardProps {
  run: AiRun;
  onApply: (how: AiApply) => void;
  onPickTitle: (title: string) => void;
  onAddTags: (tags: string[]) => void;
  onUndo: () => void;
  onStop: () => void;
  onDismiss: () => void;
}

/** Below the note: the tool's answer to preview, then a short "done" with Undo. Nothing changes until you choose. */
export function AiResultCard({ run, onApply, onPickTitle, onAddTags, onUndo, onStop, onDismiss }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  // The answer appears under the note; bring it into view so it is never missed below the fold.
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [run.state]);
  return (
    <div ref={ref} className={`np-ai-card is-${run.state}`} role="region" aria-label={`AI: ${run.label}`} aria-live="polite">
      <span className="np-star big" aria-hidden="true">
        ✦
      </span>
      <div className="np-ai-body">
        <p className="np-ai-head">
          <b>{run.label}</b>
          {run.state === 'result' && <span className="muted"> · {run.result.model}</span>}
        </p>
        {run.state === 'running' && (
          <p className="np-thinking">
            <span className="np-thinking-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Reading your note on this laptop…
          </p>
        )}
        {run.state === 'error' && <p className="error-text small">{run.message}</p>}
        {run.state === 'applied' && <p className="small">{run.message}</p>}
        {run.state === 'result' && <ResultPreview result={run.result} onPickTitle={onPickTitle} onAddTags={onAddTags} />}
        {run.state === 'result' && <ResultActions tool={run.tool} result={run.result} onApply={onApply} />}
      </div>
      <div className="np-ai-side">
        {run.state === 'running' && (
          <button className="btn btn-small" onClick={onStop}>
            <Square size={12} fill="currentColor" aria-hidden="true" /> Stop
          </button>
        )}
        {run.state === 'applied' && run.canUndo && (
          <button className="btn btn-small" onClick={onUndo}>
            <Undo2 size={14} aria-hidden="true" /> Undo
          </button>
        )}
        {run.state !== 'running' && (
          <button className="icon-btn small" onClick={onDismiss} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function ResultPreview({ result, onPickTitle, onAddTags }: { result: NoteToolResult; onPickTitle: (t: string) => void; onAddTags: (tags: string[]) => void }) {
  if (result.kind === 'blocks')
    return (
      <div className="np-ai-preview">
        {result.blocks.slice(0, 40).map((b) => (
          <p key={b.id} className={`np-prev t-${b.type}`}>
            {b.type === 'todo' ? '☐ ' : b.type === 'ul' ? '• ' : ''}
            {b.text}
          </p>
        ))}
      </div>
    );
  if (result.kind === 'summary')
    return (
      <div className="np-ai-preview">
        <p>{result.text}</p>
        {result.points.length > 0 && (
          <ul>
            {result.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    );
  if (result.kind === 'items')
    return result.items.length ? (
      <ul className="np-ai-preview np-ai-items">
        {result.items.map((i) => (
          <li key={i}>☐ {i}</li>
        ))}
      </ul>
    ) : (
      <p className="small muted">Nothing in this note needs doing.</p>
    );
  return (
    <div className="np-ai-preview">
      {result.titles.length > 0 && <p className="micro muted">Pick a title</p>}
      <div className="np-picks">
        {result.titles.map((t) => (
          <button key={t} className="np-pick" onClick={() => onPickTitle(t)}>
            {t}
          </button>
        ))}
      </div>
      {result.tags.length > 0 && (
        <>
          <p className="micro muted">Tags</p>
          <div className="np-picks">
            {result.tags.map((t) => (
              <button key={t} className="np-pick tag" onClick={() => onAddTags([t])}>
                + #{t}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ResultActions({ tool, result, onApply }: { tool: NoteToolId; result: NoteToolResult; onApply: (how: AiApply) => void }) {
  const copy = (
    <button className="btn btn-small btn-ghost" onClick={() => onApply('copy')}>
      <Copy size={14} aria-hidden="true" /> Copy
    </button>
  );
  if (result.kind === 'blocks')
    return (
      <div className="np-ai-actions">
        <button className="btn btn-small btn-primary" onClick={() => onApply('replace')}>
          Replace note
        </button>
        <button className="btn btn-small" onClick={() => onApply('append')}>
          Add below
        </button>
        {copy}
      </div>
    );
  if (result.kind === 'summary')
    return (
      <div className="np-ai-actions">
        <button className="btn btn-small btn-primary" onClick={() => onApply('top')}>
          Add at the top
        </button>
        {copy}
      </div>
    );
  if (result.kind === 'items')
    return result.items.length ? (
      <div className="np-ai-actions">
        <button className="btn btn-small btn-primary" onClick={() => onApply('append')}>
          Add to note
        </button>
        <button className="btn btn-small" onClick={() => onApply('tasks')}>
          <ListChecks size={14} aria-hidden="true" /> Send to Tasks
        </button>
        {tool === 'checklist' && (
          <button className="btn btn-small" onClick={() => onApply('replace')}>
            Replace note
          </button>
        )}
        {copy}
      </div>
    ) : null;
  return result.tags.length > 1 ? (
    <div className="np-ai-actions">
      <button className="btn btn-small" onClick={() => onApply('append')}>
        Add all tags
      </button>
    </div>
  ) : null;
}

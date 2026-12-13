import { ArrowUp, BookOpen, FileText, NotebookPen, RotateCcw, Sparkles, Square, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AI_FEATURES } from '../../../shared/aiFeatures';
import { AI_LIMITS, MODEL_ROLES, type AskEvent, type IndexStatus, type SourceRef } from '../../../shared/localAi';
import type { Navigate } from '../../app/App';
import { formatLongDate } from '../../domain/dates';
import { AI_CHANGED, useAiFeature } from '../../hooks/useAiStatus';
import type { AskStart } from './askContext';
import { AnswerText } from './AnswerText';
import { useLocalModels } from './useLocalModels';

type Source = SourceRef & { n: number };
interface Turn {
  id: string;
  kind: 'ask' | 'week';
  question: string;
  answer: string;
  sources: Source[] | null;
  state: 'streaming' | 'done' | 'error';
  error?: string;
  model?: string;
}

const KIND = { entry: { label: 'Journal', Icon: BookOpen }, note: { label: 'Notepad', Icon: NotebookPen }, page: { label: 'Pages', Icon: FileText } } as const;
const SUGGESTIONS = ['What did I decide this week?', 'What is still open on my projects?', 'When did I last feel really good, and why?'];

export function sourceLabel(s: SourceRef): string {
  if (s.kind === 'entry') return formatLongDate(s.id);
  return s.title;
}

export function openSource(s: SourceRef, onNavigate: Navigate): void {
  if (s.kind === 'entry') onNavigate({ name: 'editor', date: s.id });
  else if (s.kind === 'note') onNavigate({ name: 'notepad', id: s.id });
  else onNavigate({ name: 'pages', id: s.id });
}

/**
 * Ask Paroh: questions about your own journal, notes and pages, answered by a local model from the
 * passages that match, with each claim pointing at where it came from.
 */
export function AskPanel({ start, onClose, onNavigate }: { start?: AskStart; onClose: () => void; onNavigate: Navigate }) {
  const switchOn = useAiFeature('ask-notes');
  const [turnedOn, setTurnedOn] = useState(false);
  const enabled = switchOn === true || turnedOn;
  const { view, refresh } = useLocalModels(true);
  const [index, setIndex] = useState<IndexStatus | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const started = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const busy = turns.some((t) => t.state === 'streaming');

  // Answers arrive as events, matched to their turn by id.
  useEffect(
    () =>
      window.paroh.localAi.onAsk((e: AskEvent) =>
        setTurns((all) =>
          all.map((t) => {
            if (t.id !== e.askId) return t;
            if (e.type === 'sources') return { ...t, sources: e.sources };
            if (e.type === 'token') return { ...t, answer: t.answer + e.text };
            if (e.type === 'done') return { ...t, state: 'done', model: e.model };
            return { ...t, state: 'error', error: e.message };
          }),
        ),
      ),
    [],
  );
  useEffect(() => {
    let live = true;
    void window.paroh.localAi.index.status().then((s) => live && setIndex(s));
    const stop = window.paroh.localAi.index.onChanged(setIndex);
    return () => {
      live = false;
      stop();
    };
  }, [enabled]);
  useEffect(() => {
    // A block body on purpose: scrollIntoView returns a promise in newer Chromium, and an effect must not return one.
    void end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [turns]);

  /** Starts an answer; the new turn is added once main has given it an id. */
  async function begin(kind: 'ask' | 'week', question: string, done: Turn[]): Promise<Turn> {
    const history = done.filter((t) => t.kind === 'ask' && t.state === 'done').map((t) => ({ question: t.question, answer: t.answer }));
    const r = kind === 'week' ? await window.paroh.localAi.summariseWeek() : await window.paroh.localAi.ask(question, history);
    return { id: r.ok ? r.value : `err-${done.length}-${question.length}`, kind, question, answer: '', sources: null, state: r.ok ? 'streaming' : 'error', error: r.ok ? undefined : r.error };
  }
  const send = (kind: 'ask' | 'week', question: string) => void begin(kind, question, turns).then((t) => setTurns((all) => [...all, t]));
  const ask = (q = text) => {
    const question = q.trim();
    if (!question || busy) return;
    setText('');
    send('ask', question);
  };

  // Opened from Ctrl K with something to do: do it once.
  useEffect(() => {
    if (started.current || !enabled || !start) return;
    started.current = true;
    const first = start.kind === 'week' ? begin('week', 'Summarise my week', []) : start.question ? begin('ask', start.question, []) : null;
    void first?.then((t) => setTurns((all) => [...all, t]));
  }, [enabled, start]);
  useEffect(() => {
    if (enabled) input.current?.focus();
  }, [enabled]);

  async function turnOn() {
    const r = await window.paroh.settings.setAiFeature('ask-notes', true);
    if (r.ok) {
      setTurnedOn(true);
      window.dispatchEvent(new Event(AI_CHANGED));
    }
  }

  const feature = AI_FEATURES.find((f) => f.id === 'ask-notes')!;
  const missing = view?.reachable ? MODEL_ROLES.filter((r) => (r.id === 'chat' || r.id === 'embed') && !view.roles[r.id]) : [];
  const indexLine = useMemo(() => {
    if (!index || index.state === 'off') return null;
    if (index.state === 'indexing') return `Reading your notes… ${index.done} of ${index.total}`;
    if (index.passages) return `${index.passages.toLocaleString()} passages ready to search`;
    return 'Your notes are read the first time you ask.';
  }, [index]);

  return (
    <aside className="ask-panel" aria-label="Ask Paroh" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header className="ask-head">
        <Sparkles size={18} aria-hidden="true" className="ask-spark" />
        <h2 className="ask-title">Ask Paroh</h2>
        <button className="icon-btn" aria-label="Close Ask Paroh" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <section className="ask-models" aria-label="Local models">
        <div className="ask-models-head">
          <span className={`ask-dot ${view?.reachable ? 'on' : view ? 'off' : ''}`} aria-hidden="true" />
          {view === null ? 'Looking for Ollama…' : view.reachable ? 'On this laptop · Ollama' : 'Ollama is not running'}
        </div>
        {view?.reachable && (
          <ul className="ask-model-list">
            {MODEL_ROLES.map((r) => (
              <li key={r.id}>
                <span className={`ask-model-name ${view.roles[r.id] ? '' : 'missing'}`}>{view.roles[r.id] ?? `${r.suggested} (not installed)`}</span>
                <span className="ask-model-role">{r.label}</span>
              </li>
            ))}
          </ul>
        )}
        {view && !view.reachable && (
          <div className="ask-problem">
            <p>{view.error}</p>
            <button className="btn btn-small" onClick={() => void refresh()}>
              Check again
            </button>
          </div>
        )}
        {missing.length > 0 && (
          <p className="ask-problem">
            To ask your notes, run {missing.map((m, i) => <code key={m.id}>{`${i ? ' and ' : ''}ollama pull ${m.suggested}`}</code>)} in a terminal.
          </p>
        )}
        {enabled && indexLine && (
          <p className="ask-index" role="status">
            {indexLine}
          </p>
        )}
      </section>

      <div className="ask-body">
        {!enabled && switchOn !== null ? (
          <div className="ask-off">
            <p className="ask-off-title">Ask questions about everything you’ve written.</p>
            <p>{feature.leavesDevice}</p>
            <button className="btn btn-primary" onClick={() => void turnOn()}>
              Turn on Ask Paroh
            </button>
          </div>
        ) : turns.length === 0 ? (
          <div className="ask-empty">
            <p>Ask about your journal, notes and pages. Answers point to the notes they came from.</p>
            <div className="ask-suggest">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="ask-chip" onClick={() => ask(s)}>
                  {s}
                </button>
              ))}
              <button className="ask-chip" onClick={() => send('week', 'Summarise my week')}>
                Summarise this week
              </button>
            </div>
          </div>
        ) : (
          <ol className="ask-turns">
            {turns.map((t) => {
              const cited = new Set((t.sources ?? []).map((s) => s.n));
              const openN = (n: number) => {
                const s = t.sources?.find((x) => x.n === n);
                if (s) openSource(s, onNavigate);
              };
              return (
                <li key={t.id} className="ask-turn">
                  <p className="ask-q">{t.question}</p>
                  <div className={`ask-a ${t.state}`} aria-live={t.state === 'streaming' ? 'polite' : undefined} aria-busy={t.state === 'streaming'}>
                    {t.state === 'error' ? (
                      <div className="ask-problem">
                        <p>{t.error}</p>
                        {t.kind === 'ask' && (
                          <button className="btn btn-small" onClick={() => send('ask', t.question)}>
                            <RotateCcw size={13} aria-hidden="true" /> Try again
                          </button>
                        )}
                      </div>
                    ) : t.answer ? (
                      <AnswerText text={t.answer} onCite={openN} cited={cited} />
                    ) : (
                      <p className="ask-wait">{t.sources === null ? (t.kind === 'week' ? 'Gathering the week…' : 'Looking through your notes…') : 'Writing…'}</p>
                    )}
                  </div>
                  {t.sources && t.sources.length > 0 && (
                    <ul className="ask-sources" aria-label="Sources">
                      {t.sources.map((s) => {
                        const K = KIND[s.kind];
                        return (
                          <li key={`${s.n}-${s.id}`}>
                            <button className="ask-source" title={s.snippet} onClick={() => openSource(s, onNavigate)}>
                              <span className="ask-source-n">{s.n}</span>
                              <K.Icon size={13} aria-hidden="true" />
                              <span>
                                {K.label} › {sourceLabel(s)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {t.state === 'done' && t.model && <p className="ask-meta">Answered by {t.model} on this laptop</p>}
                </li>
              );
            })}
          </ol>
        )}
        <div ref={end} />
      </div>

      {enabled && (
        <form
          className="ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
        >
          <textarea
            ref={input}
            className="ask-input"
            rows={2}
            maxLength={AI_LIMITS.question}
            placeholder="Ask about your notes…"
            aria-label="Your question"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                ask();
              }
            }}
          />
          {busy ? (
            <button type="button" className="ask-send" aria-label="Stop" onClick={() => void window.paroh.localAi.stop()}>
              <Square size={14} aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" className="ask-send" aria-label="Ask" disabled={!text.trim()}>
              <ArrowUp size={17} aria-hidden="true" />
            </button>
          )}
        </form>
      )}
    </aside>
  );
}

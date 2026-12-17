import type { Editor } from '@tiptap/react';
import { Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AskEvent, CodeFix } from '../../../shared/localAi';
import { AnswerText } from '../ask/AnswerText';
import { codeContext } from './editor/codeGhost';

/** The code block the cursor is in: its whole text, language and where it sits in the document. */
function currentBlock(editor: Editor): { code: string; language: string; from: number; to: number } | null {
  const { $from } = editor.state.selection;
  if ($from.parent.type.name !== 'codeBlock') return null;
  const start = $from.before($from.depth);
  return { code: $from.parent.textContent, language: String($from.parent.attrs.language ?? ''), from: start + 1, to: start + $from.parent.nodeSize - 1 };
}

/**
 * Help with the code block under the cursor, from local coder models: an explanation (streamed), a fix
 * to look at before it replaces anything, and a suggestion at the cursor (Ctrl+Space, Tab to take it).
 */
export function CodeHelpBar({ editor, enabled, onTurnOn, onSuggest }: { editor: Editor; enabled: boolean | null; onTurnOn: () => void; onSuggest: () => void }) {
  const [explain, setExplain] = useState<{ askId: string; text: string; state: 'streaming' | 'done' | 'error'; error?: string } | null>(null);
  const [fix, setFix] = useState<{ loading: true } | { result: CodeFix } | { error: string } | null>(null);

  useEffect(() => {
    if (!explain || explain.state !== 'streaming') return;
    const id = explain.askId;
    return window.paroh.localAi.onAsk((e: AskEvent) => {
      if (e.askId !== id) return;
      setExplain((x) => {
        if (!x || x.askId !== id) return x;
        if (e.type === 'token') return { ...x, text: x.text + e.text };
        if (e.type === 'done') return { ...x, state: 'done' };
        if (e.type === 'error') return { ...x, state: 'error', error: e.message };
        return x;
      });
    });
  }, [explain]);

  async function runExplain() {
    const block = currentBlock(editor);
    if (!block) return;
    setFix(null);
    const r = await window.paroh.localAi.code.explain(block.code, block.language);
    setExplain(r.ok ? { askId: r.value, text: '', state: 'streaming' } : { askId: '', text: '', state: 'error', error: r.error });
  }
  async function runFix() {
    const block = currentBlock(editor);
    if (!block) return;
    setExplain(null);
    setFix({ loading: true });
    const r = await window.paroh.localAi.code.fix(block.code, block.language);
    setFix(r.ok ? { result: r.value } : { error: r.error });
  }
  function replace(code: string) {
    const block = currentBlock(editor);
    if (!block) return setFix({ error: 'Put the cursor back in the code block, then choose Replace again.' });
    editor
      .chain()
      .focus()
      .command(({ tr, state }) => {
        if (code) tr.replaceWith(block.from, block.to, state.schema.text(code));
        else tr.delete(block.from, block.to);
        return true;
      })
      .run();
    setFix(null);
  }

  const language = codeContext(editor)?.language || currentBlock(editor)?.language;
  return (
    <div className="pg-codebar" role="group" aria-label="Code help" onMouseDown={(e) => e.target instanceof HTMLButtonElement && e.preventDefault()}>
      <div className="pg-codebar-row">
        <span className="pg-codebar-lang">{language || 'Code'}</span>
        {enabled === false ? (
          <>
            <span className="pg-codebar-hint">Local coder models can explain, fix and continue this code.</span>
            <button className="btn btn-small" onClick={onTurnOn}>
              Turn on in settings
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-small" onClick={() => void runExplain()} disabled={explain?.state === 'streaming'}>
              <Sparkles size={13} aria-hidden="true" /> Explain
            </button>
            <button className="btn btn-small" onClick={() => void runFix()} disabled={!!fix && 'loading' in fix}>
              <Sparkles size={13} aria-hidden="true" /> Fix
            </button>
            <button className="btn btn-small" onClick={onSuggest} title="Ctrl+Space in the code, then Tab to take it">
              <Sparkles size={13} aria-hidden="true" /> Suggest next
            </button>
            <span className="pg-codebar-hint">Ctrl+Space suggests at the cursor · Tab takes it</span>
          </>
        )}
      </div>
      {explain && (
        <div className="pg-codebar-out" aria-live="polite">
          <button className="icon-btn small pg-codebar-x" aria-label="Close the explanation" onClick={() => setExplain(null)}>
            <X size={13} aria-hidden="true" />
          </button>
          {explain.state === 'error' ? <p className="error-text">{explain.error}</p> : explain.text ? <AnswerText text={explain.text} /> : <p className="muted">Reading the code…</p>}
        </div>
      )}
      {fix && (
        <div className="pg-codebar-out">
          <button className="icon-btn small pg-codebar-x" aria-label="Close the fix" onClick={() => setFix(null)}>
            <X size={13} aria-hidden="true" />
          </button>
          {'loading' in fix && <p className="muted">Looking for problems…</p>}
          {'error' in fix && <p className="error-text">{fix.error}</p>}
          {'result' in fix && (
            <>
              {fix.result.changes.length ? (
                <ul className="pg-codebar-changes">
                  {fix.result.changes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Nothing needed fixing.</p>
              )}
              {fix.result.changes.length > 0 && (
                <>
                  <pre className="pg-codebar-code">{fix.result.code}</pre>
                  <div className="pg-codebar-actions">
                    <button className="btn btn-small btn-primary" onClick={() => replace(fix.result.code)}>
                      Replace the code
                    </button>
                    <button className="btn btn-small" onClick={() => setFix(null)}>
                      Keep mine
                    </button>
                    <span className="muted small">From {fix.result.model} on this laptop</span>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

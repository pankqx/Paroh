import { useEffect, useState } from 'react';
import { AI_CHANGED } from '../../hooks/useAiStatus';
import { useOpenAsk } from './askContext';
import { useLocalModels } from './useLocalModels';

const OLLAMA_FEATURES = ['notepad-ai', 'ask-notes', 'code-help', 'board-ai'];

/** "Local AI · Ollama running" in the top bar, shown once any Ollama feature is on. Opens Ask Paroh. */
export function LocalAiPill() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => void window.paroh.settings.get().then((s) => live && setOn(OLLAMA_FEATURES.some((f) => s.aiFeatures[f])));
    load();
    window.addEventListener(AI_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(AI_CHANGED, load);
    };
  }, []);
  const { view } = useLocalModels(on);
  const openAsk = useOpenAsk();
  if (!on || !view) return null;
  return (
    <button className={`ai-pill ${view.reachable ? 'on' : 'off'}`} onClick={() => openAsk()} title={view.reachable ? 'Ask Paroh' : view.error}>
      <span className="ai-pill-dot" aria-hidden="true" />
      <span className="ai-pill-text">Local AI · {view.reachable ? 'Ollama running' : 'Ollama off'}</span>
    </button>
  );
}

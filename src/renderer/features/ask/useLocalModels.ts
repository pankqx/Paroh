import { useCallback, useEffect, useState } from 'react';
import type { ModelsView } from '../../../shared/localAi';
import { AI_CHANGED } from '../../hooks/useAiStatus';

/**
 * What Ollama has on this computer and which model does which job. Read when shown, when the window
 * comes back into focus, and when a switch or a model choice changes.
 */
export function useLocalModels(active = true): { view: ModelsView | null; refresh: () => Promise<void> } {
  const [view, setView] = useState<ModelsView | null>(null);
  const refresh = useCallback(async () => setView(await window.paroh.localAi.models()), []);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const load = () => void window.paroh.localAi.models().then((v) => live && setView(v));
    load();
    window.addEventListener('focus', load);
    window.addEventListener(AI_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener('focus', load);
      window.removeEventListener(AI_CHANGED, load);
    };
  }, [active]);
  return { view, refresh };
}

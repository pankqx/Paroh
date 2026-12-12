import { useCallback, useEffect, useState } from 'react';
import type { LocalAiStatus } from '../../../shared/noteTools';
import { AI_CHANGED } from '../../hooks/useAiStatus';

const MODEL_KEY = 'paroh.localAi.model';

function readModel(): string | null {
  try {
    return localStorage.getItem(MODEL_KEY);
  } catch {
    return null;
  }
}

/** Ollama's state for the Notepad's AI panel: on or off, running or not, and which model. */
export function useLocalAi() {
  const [status, setStatus] = useState<LocalAiStatus | null>(null);
  const [wanted, setWanted] = useState<string | null>(readModel);

  const refresh = useCallback(async () => {
    setStatus(await window.paroh.localAi.status(readModel()));
  }, []);

  useEffect(() => {
    let live = true;
    void window.paroh.localAi.status(readModel()).then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, []);

  const chooseModel = useCallback(
    (name: string) => {
      setWanted(name);
      try {
        localStorage.setItem(MODEL_KEY, name);
      } catch {
        // Kept for this session only.
      }
      void refresh();
    },
    [refresh],
  );

  /** The switch in Settings, flipped from the panel so the tools are one click away. */
  const enable = useCallback(async () => {
    const r = await window.paroh.settings.setAiFeature('notepad-ai', true);
    window.dispatchEvent(new Event(AI_CHANGED));
    await refresh();
    return r;
  }, [refresh]);

  return { status, model: status?.model ?? wanted, refresh, chooseModel, enable };
}

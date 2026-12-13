import { useCallback, useEffect, useState } from 'react';
import type { LocalAiStatus } from '../../../shared/noteTools';
import { AI_CHANGED } from '../../hooks/useAiStatus';

/** Where the Notepad kept its model before Paroh 2; moved once into the shared "Writing & chat" choice. */
const LEGACY_MODEL_KEY = 'paroh.localAi.model';

/** The Notepad writes with the model picked for "Writing & chat" in Settings, shared with Ask Paroh. */
async function chatModel(): Promise<string | null> {
  let legacy: string | null = null;
  try {
    legacy = localStorage.getItem(LEGACY_MODEL_KEY);
    localStorage.removeItem(LEGACY_MODEL_KEY);
  } catch {
    // Nothing to move.
  }
  const view = await window.paroh.localAi.models();
  if (legacy && !view.picked.chat) {
    await window.paroh.localAi.setModel('chat', legacy);
    return legacy;
  }
  return view.picked.chat ?? null;
}

/** Ollama's state for the Notepad's AI panel: on or off, running or not, and which model. */
export function useLocalAi() {
  const [status, setStatus] = useState<LocalAiStatus | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const model = await chatModel();
    setWanted(model);
    setStatus(await window.paroh.localAi.status(model));
  }, []);

  useEffect(() => {
    let live = true;
    const read = () =>
      void chatModel().then(async (model) => {
        const s = await window.paroh.localAi.status(model);
        if (!live) return;
        setWanted(model);
        setStatus(s);
      });
    read();
    // A model picked in Settings or another page applies here too.
    window.addEventListener(AI_CHANGED, read);
    return () => {
      live = false;
      window.removeEventListener(AI_CHANGED, read);
    };
  }, []);

  const chooseModel = useCallback(
    (name: string) => {
      setWanted(name);
      void window.paroh.localAi.setModel('chat', name).then(() => {
        window.dispatchEvent(new Event(AI_CHANGED));
      });
    },
    [],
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

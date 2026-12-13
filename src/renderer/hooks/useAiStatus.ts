import { useEffect, useState } from 'react';
import type { AiFeatureId } from '../../shared/aiFeatures';
import type { SpeechModelStatus } from '../../shared/speechModel';

/** Fired on `window` after a page switches an AI feature on or off. */
export const AI_CHANGED = 'paroh:ai-changed';

/** Whether an AI feature is switched on, read when the page opens. Main checks again on every request. */
export function useAiFeature(id: AiFeatureId): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    const read = () =>
      void window.paroh.settings.get().then((s) => {
        if (!cancelled) setOn(s.aiFeatures[id] === true);
      });
    read();
    // A switch flipped from inside a page (the Notepad's "Turn on") tells the other readers.
    window.addEventListener(AI_CHANGED, read);
    return () => {
      cancelled = true;
      window.removeEventListener(AI_CHANGED, read);
    };
  }, [id]);
  return on;
}

/** The speech model's state, kept live while a download runs. */
export function useSpeechModel(): SpeechModelStatus | null {
  return useDownloadedModel('speech');
}

/** The same for the Kokoro voice used by Read aloud. */
export function useVoiceModel(): SpeechModelStatus | null {
  return useDownloadedModel('voice');
}

function useDownloadedModel(kind: 'speech' | 'voice'): SpeechModelStatus | null {
  const [status, setStatus] = useState<SpeechModelStatus | null>(null);
  useEffect(() => {
    const api = kind === 'voice' ? window.paroh.ai.voice : window.paroh.ai.model;
    let cancelled = false;
    void api.status().then((s) => {
      if (!cancelled) setStatus(s);
    });
    const off = api.onChanged(setStatus);
    return () => {
      cancelled = true;
      off();
    };
  }, [kind]);
  return status;
}

export function formatMegabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
}

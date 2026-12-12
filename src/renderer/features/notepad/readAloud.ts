/**
 * Read aloud with the system's own voices (speech-dispatcher on Ubuntu, the built-in voices elsewhere).
 * Each line is its own utterance, so the line being read can be highlighted and Stop is instant.
 */
export interface ReadAloudLine {
  id: string;
  text: string;
}

export interface ReadAloudOptions {
  voiceURI?: string | null;
  rate?: number;
  pitch?: number;
  onLine?: (id: string | null) => void;
  onEnd?: () => void;
}

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Voices load late on Linux; this waits a moment for them. */
export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!speechAvailable()) return Promise.resolve([]);
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', done);
    window.setTimeout(done, timeoutMs);
  });
}

/** Splits long lines at sentence ends, so a long paragraph doesn't stall the speech service. */
export function speakableChunks(lines: readonly ReadAloudLine[]): ReadAloudLine[] {
  const out: ReadAloudLine[] = [];
  for (const line of lines) {
    const text = line.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const sentences = text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [text];
    let chunk = '';
    for (const s of sentences) {
      if ((chunk + s).length > 220 && chunk) {
        out.push({ id: line.id, text: chunk.trim() });
        chunk = '';
      }
      chunk += s;
    }
    if (chunk.trim()) out.push({ id: line.id, text: chunk.trim() });
  }
  return out;
}

let session = 0;

export function speak(lines: readonly ReadAloudLine[], options: ReadAloudOptions = {}): () => void {
  if (!speechAvailable()) {
    options.onEnd?.();
    return () => {};
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const mine = ++session;
  const chunks = speakableChunks(lines);
  const voice = options.voiceURI ? synth.getVoices().find((v) => v.voiceURI === options.voiceURI) : undefined;
  let i = 0;
  const next = () => {
    if (mine !== session) return;
    const chunk = chunks[i++];
    if (!chunk) {
      options.onLine?.(null);
      options.onEnd?.();
      return;
    }
    const u = new SpeechSynthesisUtterance(chunk.text);
    if (voice) u.voice = voice;
    u.rate = options.rate ?? 1;
    u.pitch = options.pitch ?? 1;
    u.onstart = () => mine === session && options.onLine?.(chunk.id);
    u.onend = next;
    u.onerror = next;
    synth.speak(u);
  };
  next();
  return () => {
    if (mine !== session) return;
    session++;
    synth.cancel();
    options.onLine?.(null);
    options.onEnd?.();
  };
}

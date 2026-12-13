/**
 * Read aloud with Kokoro, on this laptop. Sentences are made by one or two workers and played in order
 * through Web Audio, with a gentle "warmth" filter (a little more body, a little less hiss). While one
 * sentence plays the next ones are being made, so a long note reads without stopping.
 */
import { VOICE_SAMPLE_RATE } from '../../../shared/voiceModel';
import type { ReadAloudLine } from '../notepad/readAloud';
import type { VoiceRequest, VoiceResponse } from './protocol';

export interface NeuralOptions {
  voice: string;
  /** 0.6–1.6; Kokoro changes its pace itself, so the pitch stays natural. */
  speed: number;
  /** 0–1. */
  warmth: number;
  onLine?: (id: string | null) => void;
  onEnd?: () => void;
  /** A percentage while the voice loads into memory, then `null`. */
  onLoading?: (percent: number | null) => void;
  onError?: (message: string) => void;
}

/** How far ahead of the sentence being played the workers may run. */
const AHEAD = 4;
const GAP_SENTENCE = 0.16;
const GAP_LINE = 0.34;

/** One sentence per piece; the first is kept short so the voice starts quickly. */
export function neuralChunks(lines: readonly ReadAloudLine[]): ReadAloudLine[] {
  const out: ReadAloudLine[] = [];
  for (const line of lines) {
    const text = line.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    for (const raw of text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [text]) {
      let s = raw.trim();
      // A very long sentence is read in parts, cut at a comma where there is one.
      while (s.length > 240) {
        const comma = s.lastIndexOf(', ', 220);
        const space = s.lastIndexOf(' ', 220);
        const at = comma > 80 ? comma + 1 : space > 0 ? space : 220;
        out.push({ id: line.id, text: s.slice(0, at).trim() });
        s = s.slice(at).trim();
      }
      if (s) out.push({ id: line.id, text: s });
    }
  }
  const first = out[0];
  if (first && first.text.length > 90) {
    const comma = first.text.indexOf(', ', 24);
    if (comma > 0 && comma < 90) out.splice(0, 1, { id: first.id, text: first.text.slice(0, comma + 1) }, { id: first.id, text: first.text.slice(comma + 2) });
  }
  return out;
}

/** The voice in plain words, from a worker's error. */
export function describeVoiceError(message: string): string {
  if (/404|not found|could not locate file|failed to fetch/i.test(message)) return 'The neural voice isn’t downloaded yet, or a file is missing. Download it below, or switch to the System voice.';
  if (/protobuf|invalid model|failed to load model|onnx|session/i.test(message)) return `The neural voice could not be loaded. Removing it in Settings and downloading it again usually fixes this. (${message})`;
  return `The neural voice stopped: ${message}`;
}

let workers: Worker[] = [];
let idle: number | undefined;

function pool(): Worker[] {
  window.clearTimeout(idle);
  if (!workers.length) {
    // Each worker is single-threaded (the page isn't cross-origin isolated); two keep up with speech on most laptops.
    const size = (navigator.hardwareConcurrency ?? 2) >= 6 ? 2 : 1;
    workers = Array.from({ length: size }, (_, i) => new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module', name: `paroh-voice-${i + 1}` }));
  }
  return workers;
}

/** The voice takes a few hundred MB while loaded; it is let go two minutes after the last sentence. */
function release(): void {
  window.clearTimeout(idle);
  idle = window.setTimeout(() => {
    for (const w of workers) w.terminate();
    workers = [];
  }, 120_000);
}

let sessions = 0;
let stopCurrent: (() => void) | null = null;

export function speakNeural(lines: readonly ReadAloudLine[], options: NeuralOptions): () => void {
  stopCurrent?.();
  const session = ++sessions;
  const chunks = neuralChunks(lines);
  if (!chunks.length) {
    options.onEnd?.();
    return () => {};
  }
  const ws = pool();
  const ctx = new AudioContext();
  // Warmth: a little more low body, a little less high edge.
  const body = ctx.createBiquadFilter();
  body.type = 'lowshelf';
  body.frequency.value = 280;
  body.gain.value = options.warmth * 5;
  const soften = ctx.createBiquadFilter();
  soften.type = 'highshelf';
  soften.frequency.value = 4200;
  soften.gain.value = -options.warmth * 8;
  body.connect(soften).connect(ctx.destination);

  const ready = new Map<number, Float32Array<ArrayBuffer>>();
  const sources: AudioBufferSourceNode[] = [];
  const timers: number[] = [];
  let sent = 0;
  let next = 0;
  let playAt = 0;
  let loading = true;
  let stopped = false;

  const send = () => {
    while (sent < chunks.length && sent < next + AHEAD) {
      const req: VoiceRequest = { type: 'speak', session, index: sent, text: chunks[sent].text, voice: options.voice, speed: options.speed };
      ws[sent % ws.length].postMessage(req);
      sent++;
    }
  };

  const play = () => {
    while (ready.has(next)) {
      const samples = ready.get(next)!;
      ready.delete(next);
      const chunk = chunks[next];
      const buffer = ctx.createBuffer(1, Math.max(1, samples.length), VOICE_SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(body);
      const start = Math.max(ctx.currentTime + 0.05, playAt);
      src.start(start);
      sources.push(src);
      const gap = chunks[next + 1] && chunks[next + 1].id !== chunk.id ? GAP_LINE : GAP_SENTENCE;
      playAt = start + buffer.duration + gap;
      timers.push(window.setTimeout(() => !stopped && options.onLine?.(chunk.id), Math.max(0, (start - ctx.currentTime) * 1000)));
      if (next === chunks.length - 1) src.onended = () => stop();
      next++;
    }
    send();
  };

  const onMessage = (event: MessageEvent<VoiceResponse>) => {
    const msg = event.data;
    if (msg.session !== session || stopped) return;
    if (msg.type === 'loading') {
      options.onLoading?.(msg.percent);
    } else if (msg.type === 'audio') {
      if (loading) {
        loading = false;
        options.onLoading?.(null);
      }
      ready.set(msg.index, msg.samples);
      play();
    } else {
      options.onError?.(describeVoiceError(msg.message));
      stop();
    }
  };
  const onCrash = (event: ErrorEvent) => {
    if (stopped) return;
    options.onError?.(describeVoiceError(event.message || 'the voice worker stopped'));
    stop();
  };

  function stop() {
    if (stopped) return;
    stopped = true;
    if (stopCurrent === stop) stopCurrent = null;
    for (const w of ws) {
      w.postMessage({ type: 'cancel', session } satisfies VoiceRequest);
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onCrash);
    }
    for (const t of timers) window.clearTimeout(t);
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        // Already finished.
      }
    }
    void ctx.close().catch(() => undefined);
    if (loading) options.onLoading?.(null);
    options.onLine?.(null);
    options.onEnd?.();
    release();
  }

  for (const w of ws) {
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onCrash);
  }
  stopCurrent = stop;
  options.onLoading?.(0);
  send();
  return stop;
}

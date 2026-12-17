import type { Result } from '../../../shared/types/Result';
import { cleanTranscript, type DockAction } from '../../domain/dictation';
import { Resampler, Segmenter } from './segmenter';

/**
 * Live dictation for the Notepad. The microphone is cut into phrases at your pauses; each phrase goes
 * to the on-device Whisper model, in order, and is handed to the page, which writes it at the cursor of
 * a note you can keep editing. Taps on the symbol dock wait their turn behind the words you said before
 * them, so a comma always lands after those words. Nothing leaves this computer.
 */
export type DictationStage = 'idle' | 'starting' | 'listening' | 'paused' | 'finishing' | 'done';

export interface DictationState {
  stage: DictationStage;
  /** Speech is being heard right now. */
  hearing: boolean;
  /** Phrases still being turned into text. */
  pending: number;
  seconds: number;
  /** Recent loudness, 0–1, oldest first, for the dot waveform. */
  levels: number[];
  /** Set while the speech model loads for the first time in this session. */
  loadingPercent: number | null;
  error: string | null;
}

/** Where finished phrases and dock taps go, in the order they were said and tapped. */
export interface DictationSink {
  phrase(text: string): void;
  action(a: DockAction): void;
}

export interface MicSource {
  sampleRate: number;
  onSamples(listener: (samples: Float32Array) => void): void;
  stop(): void;
}

export interface DictationDeps {
  transcribe: (audio: Float32Array, onLoading: (percent: number) => void) => Promise<Result<string>>;
  openMic: () => Promise<MicSource>;
  now?: () => number;
}

const LEVELS = 48;

export class LiveDictation {
  private phrases: string[] = [];
  private seg = new Segmenter();
  private resampler: Resampler | null = null;
  private mic: MicSource | null = null;
  private chain: Promise<void> = Promise.resolve();
  private stage: DictationStage = 'idle';
  private pending = 0;
  private levels: number[] = Array.from({ length: LEVELS }, () => 0);
  private loadingPercent: number | null = null;
  private error: string | null = null;
  private elapsedMs = 0;
  private startedAt = 0;
  private readonly now: () => number;

  constructor(
    private sink: DictationSink,
    private deps: DictationDeps,
    private onUpdate: (state: DictationState) => void,
  ) {
    this.now = deps.now ?? (() => performance.now());
  }

  state(): DictationState {
    return {
      stage: this.stage,
      hearing: this.seg.speaking,
      pending: this.pending,
      seconds: Math.floor((this.elapsedMs + (this.stage === 'listening' ? this.now() - this.startedAt : 0)) / 1000),
      levels: [...this.levels],
      loadingPercent: this.loadingPercent,
      error: this.error,
    };
  }

  async start(): Promise<Result<void>> {
    if (this.stage !== 'idle') return { ok: true, value: undefined };
    this.stage = 'starting';
    this.emit();
    try {
      this.mic = await this.deps.openMic();
    } catch (e) {
      this.stage = 'idle';
      const name = (e as Error).name;
      this.error =
        name === 'NotAllowedError'
          ? 'Paroh is not allowed to use the microphone. Allow it in your system settings, then try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Plug one in, then try again.'
            : `The microphone could not start: ${(e as Error).message}`;
      this.emit();
      return { ok: false, error: this.error };
    }
    this.resampler = new Resampler(this.mic.sampleRate);
    this.mic.onSamples((s) => this.feed(s));
    this.stage = 'listening';
    this.startedAt = this.now();
    this.emit();
    return { ok: true, value: undefined };
  }

  pause(): void {
    if (this.stage !== 'listening') return;
    this.elapsedMs += this.now() - this.startedAt;
    this.cut();
    this.stage = 'paused';
    this.emit();
  }

  resume(): void {
    if (this.stage !== 'paused') return;
    this.startedAt = this.now();
    this.stage = 'listening';
    this.emit();
  }

  /** A symbol from the dock, the keyboard or Undo. */
  tap(action: DockAction): void {
    if (this.stage === 'idle' || this.stage === 'done') return;
    this.cut();
    this.enqueue(async () => {
      this.sink.action(action);
    });
    this.emit();
  }

  /** Stops listening, waits for the last phrases to be written, and returns what was said. */
  async stop(): Promise<{ phrases: string[]; seconds: number }> {
    if (this.stage === 'listening') this.elapsedMs += this.now() - this.startedAt;
    if (this.stage === 'idle' || this.stage === 'done') return { phrases: [...this.phrases], seconds: Math.round(this.elapsedMs / 1000) };
    this.cut();
    this.stage = 'finishing';
    this.closeMic();
    this.emit();
    await this.chain;
    this.stage = 'done';
    this.emit();
    return { phrases: [...this.phrases], seconds: Math.round(this.elapsedMs / 1000) };
  }

  /** Throws everything away (Discard). */
  cancel(): void {
    this.closeMic();
    this.stage = 'done';
    this.chain = Promise.resolve();
  }

  private feed(raw: Float32Array): void {
    if (this.stage !== 'listening' || !this.resampler) return;
    const samples = this.resampler.process(raw);
    const phrases = this.seg.push(samples);
    // Speech sits around 0.02–0.3 RMS; the square root spreads quiet voices out so the dots move.
    this.levels.push(Math.min(1, Math.sqrt(this.seg.level * 6)));
    if (this.levels.length > LEVELS) this.levels.splice(0, this.levels.length - LEVELS);
    for (const p of phrases) this.send(p);
    this.emit();
  }

  /** Ends the phrase being heard so it is written before whatever comes next. */
  private cut(): void {
    const phrase = this.seg.flush();
    if (phrase) this.send(phrase);
  }

  private send(audio: Float32Array): void {
    this.pending++;
    this.enqueue(async () => {
      const r = await this.deps.transcribe(audio, (percent) => {
        this.loadingPercent = percent;
        this.emit();
      });
      this.loadingPercent = null;
      this.pending--;
      if (r.ok) {
        const said = cleanTranscript(r.value);
        if (said) {
          this.phrases.push(said);
          this.sink.phrase(r.value);
        }
      }
      else if (!/no speech/i.test(r.error)) {
        // The model itself failed (missing, damaged): stop rather than keep losing what you say.
        this.error = r.error;
        if (this.stage === 'listening' || this.stage === 'paused') {
          if (this.stage === 'listening') this.elapsedMs += this.now() - this.startedAt;
          this.stage = 'paused';
          this.closeMic();
        }
      }
    });
  }

  private enqueue(job: () => Promise<void>): void {
    this.chain = this.chain
      .then(job)
      .catch((e: unknown) => {
        this.error = (e as Error).message;
      })
      .finally(() => this.emit());
  }

  private closeMic(): void {
    this.mic?.stop();
    this.mic = null;
  }

  private emit(): void {
    this.onUpdate(this.state());
  }
}

/** The real microphone: the browser's audio graph with a tiny tap that copies the samples out. */
export async function openMicrophone(workletUrl: string): Promise<MicSource> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const ctx = new AudioContext();
  try {
    await ctx.audioWorklet.addModule(workletUrl);
  } catch (e) {
    for (const t of stream.getTracks()) t.stop();
    void ctx.close();
    throw e;
  }
  const source = ctx.createMediaStreamSource(stream);
  const tap = new AudioWorkletNode(ctx, 'paroh-pcm-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
  // Connected to the speakers through silence: Chromium only runs audio nodes that lead somewhere.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(tap);
  tap.connect(mute);
  mute.connect(ctx.destination);
  let listener: ((s: Float32Array) => void) | null = null;
  tap.port.onmessage = (e: MessageEvent<Float32Array>) => listener?.(e.data);
  return {
    sampleRate: ctx.sampleRate,
    onSamples: (fn) => {
      listener = fn;
    },
    stop: () => {
      listener = null;
      tap.port.onmessage = null;
      source.disconnect();
      tap.disconnect();
      for (const t of stream.getTracks()) t.stop();
      void ctx.close();
    },
  };
}

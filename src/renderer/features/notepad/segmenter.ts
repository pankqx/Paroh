/**
 * Cuts live microphone audio into phrases at the pauses, so each phrase can go to the on-device speech
 * model while you keep talking. It works on 16 kHz mono samples in 20 ms frames and learns the room's
 * background level as it goes, so a fan or a quiet hum does not count as speech.
 */
export interface SegmenterOptions {
  sampleRate?: number;
  /** Speech shorter than this (a click, a cough) is dropped. */
  minSpeechMs?: number;
  /** A pause this long ends a phrase. */
  endSilenceMs?: number;
  /** A phrase longer than this is cut anyway, so words never wait too long. */
  maxPhraseMs?: number;
  /** Audio kept from just before speech starts, so the first sound of a word isn't clipped. */
  preRollMs?: number;
  /** The quietest level that can ever count as speech (RMS, 0–1). */
  minLevel?: number;
}

const FRAME_MS = 20;

export class Segmenter {
  /** The loudness of the last frame (RMS, 0–1), for the waveform. */
  level = 0;
  private readonly frame: number;
  private readonly opts: Required<SegmenterOptions>;
  private rest = new Float32Array(0);
  private floor: number | null = null;
  private preRoll: Float32Array[] = [];
  private phrase: Float32Array[] = [];
  private loudMs = 0;
  private quietMs = 0;
  private active = false;

  constructor(options: SegmenterOptions = {}) {
    this.opts = { sampleRate: 16_000, minSpeechMs: 220, endSilenceMs: 700, maxPhraseMs: 14_000, preRollMs: 240, minLevel: 0.008, ...options };
    this.frame = Math.round((this.opts.sampleRate * FRAME_MS) / 1000);
  }

  /** True while a phrase is being heard. */
  get speaking(): boolean {
    return this.active;
  }

  /** Feeds samples in; returns any phrases that finished. */
  push(samples: Float32Array): Float32Array[] {
    const done: Float32Array[] = [];
    const all = concat([this.rest, samples]);
    let at = 0;
    for (; at + this.frame <= all.length; at += this.frame) {
      const out = this.step(all.slice(at, at + this.frame));
      if (out) done.push(out);
    }
    this.rest = all.slice(at);
    return done;
  }

  /** Ends the phrase now (a symbol was tapped, or recording stopped). Returns it if it held speech. */
  flush(): Float32Array | null {
    if (!this.active) return null;
    if (this.rest.length) this.phrase.push(this.rest);
    this.rest = new Float32Array(0);
    return this.finish();
  }

  private step(frame: Float32Array): Float32Array | null {
    const rms = Math.sqrt(frame.reduce((s, x) => s + x * x, 0) / frame.length);
    this.level = rms;
    // The background level starts as a quiet room, follows quieter frames quickly and louder ones very
    // slowly, so someone who starts talking the moment recording starts is still heard as speech.
    if (this.floor === null) this.floor = this.opts.minLevel / 2;
    this.floor = rms < this.floor ? this.floor * 0.9 + rms * 0.1 : this.floor * 0.9995 + rms * 0.0005;
    const loud = rms > Math.max(this.opts.minLevel, this.floor * 3);

    if (!this.active) {
      this.preRoll.push(frame);
      const keep = Math.ceil(this.opts.preRollMs / FRAME_MS);
      if (this.preRoll.length > keep) this.preRoll.shift();
      if (!loud) return null;
      this.active = true;
      this.phrase = [...this.preRoll];
      this.preRoll = [];
      this.loudMs = FRAME_MS;
      this.quietMs = 0;
      return null;
    }

    this.phrase.push(frame);
    if (loud) {
      this.loudMs += FRAME_MS;
      this.quietMs = 0;
    } else this.quietMs += FRAME_MS;

    const lengthMs = this.phrase.length * FRAME_MS;
    if (this.quietMs >= this.opts.endSilenceMs || lengthMs >= this.opts.maxPhraseMs) return this.finish();
    return null;
  }

  private finish(): Float32Array | null {
    const audio = concat(this.phrase);
    const heard = this.loudMs >= this.opts.minSpeechMs;
    this.active = false;
    this.phrase = [];
    this.loudMs = 0;
    this.quietMs = 0;
    return heard ? audio : null;
  }
}

export function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * Straight-line resampling from the microphone's rate to Whisper's 16 kHz, plenty for speech. It keeps
 * its place between chunks, so chunk edges leave no clicks or gaps.
 */
export class Resampler {
  private carry = new Float32Array(0);
  private phase = 0;
  private readonly ratio: number;

  constructor(from: number, to = 16_000) {
    this.ratio = from / to;
  }

  process(input: Float32Array): Float32Array {
    if (this.ratio === 1) return input;
    const buf = concat([this.carry, input]);
    const out: number[] = [];
    let x = this.phase;
    while (x + 1 < buf.length) {
      const j = Math.floor(x);
      const t = x - j;
      out.push(buf[j] * (1 - t) + buf[j + 1] * t);
      x += this.ratio;
    }
    const used = Math.floor(x);
    this.carry = buf.slice(Math.min(used, buf.length));
    this.phase = x - used;
    return Float32Array.from(out);
  }
}

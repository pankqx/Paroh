import { describe, expect, it } from 'vitest';
import { LiveDictation, type MicSource } from '../../src/renderer/features/notepad/liveDictation';
import { Resampler, Segmenter } from '../../src/renderer/features/notepad/segmenter';
import { ok } from '../../src/shared/types/Result';

const RATE = 16_000;
/** Quiet room noise, or a voice-loud tone, for `ms` milliseconds. */
function sound(ms: number, loud: boolean, rate = RATE): Float32Array {
  const out = new Float32Array(Math.round((rate * ms) / 1000));
  for (let i = 0; i < out.length; i++) out[i] = loud ? 0.2 * Math.sin((2 * Math.PI * 220 * i) / rate) : (Math.random() - 0.5) * 0.002;
  return out;
}

describe('phrase segmenter', () => {
  it('cuts speech at pauses and ignores the room', () => {
    const seg = new Segmenter();
    const phrases = [...seg.push(sound(800, false)), ...seg.push(sound(1000, true)), ...seg.push(sound(900, false)), ...seg.push(sound(600, true)), ...seg.push(sound(900, false))];
    expect(phrases).toHaveLength(2);
    // Each phrase carries a little audio from before the voice started.
    expect(phrases[0].length / RATE).toBeGreaterThan(1.1);
    expect(seg.speaking).toBe(false);
  });

  it('drops clicks too short to be words', () => {
    const seg = new Segmenter();
    expect([...seg.push(sound(500, false)), ...seg.push(sound(60, true)), ...seg.push(sound(900, false))]).toHaveLength(0);
  });

  it('cuts very long phrases so words never wait too long', () => {
    const seg = new Segmenter({ maxPhraseMs: 2000 });
    expect(seg.push(sound(5000, true)).length).toBe(2);
  });

  it('hands over the phrase in progress when asked', () => {
    const seg = new Segmenter();
    seg.push(sound(300, false));
    seg.push(sound(700, true));
    expect(seg.speaking).toBe(true);
    expect(seg.flush()).not.toBeNull();
    expect(seg.flush()).toBeNull();
  });
});

describe('resampler', () => {
  it('turns 48 kHz into 16 kHz across chunk edges', () => {
    const r = new Resampler(48_000);
    const total = [r.process(new Float32Array(4800)), r.process(new Float32Array(4801)), r.process(new Float32Array(4799))].reduce((n, c) => n + c.length, 0);
    expect(Math.abs(total - 4800)).toBeLessThanOrEqual(1);
    const odd = new Resampler(44_100);
    const n = [odd.process(new Float32Array(44_100)), odd.process(new Float32Array(44_100))].reduce((s, c) => s + c.length, 0);
    expect(Math.abs(n - 32_000)).toBeLessThanOrEqual(1);
  });
});

function fakeMic(): MicSource & { feed: (s: Float32Array) => void; stopped: boolean } {
  let listener: ((s: Float32Array) => void) | null = null;
  return {
    sampleRate: RATE,
    stopped: false,
    onSamples(fn) {
      listener = fn;
    },
    stop() {
      this.stopped = true;
    },
    feed(s) {
      listener?.(s);
    },
  };
}

describe('live dictation', () => {
  it('writes each phrase in order and puts a tapped symbol after the words before it', async () => {
    const mic = fakeMic();
    const said = ['Finish the demo.', 'and call the lab.'];
    let n = 0;
    const live = new LiveDictation(
      [],
      {
        openMic: async () => mic,
        // The first phrase takes longer than the second: order must still hold.
        transcribe: () => new Promise((resolve) => setTimeout(() => resolve(ok(said[n++])), n === 0 ? 30 : 1)),
      },
      () => {},
    );
    expect((await live.start()).ok).toBe(true);
    mic.feed(sound(400, false));
    mic.feed(sound(900, true));
    live.tap({ kind: 'punct', value: ',' });
    mic.feed(sound(800, true));
    mic.feed(sound(900, false));
    const { blocks } = await live.stop();
    expect(blocks.map((b) => b.text)).toEqual(['Finish the demo, and call the lab.']);
    expect(mic.stopped).toBe(true);
  });

  it('pauses on a broken model instead of losing what you say', async () => {
    const mic = fakeMic();
    let state = { error: null as string | null, stage: '' };
    const live = new LiveDictation([], { openMic: async () => mic, transcribe: async () => ({ ok: false, error: 'The speech model is missing' }) }, (s) => (state = s));
    await live.start();
    mic.feed(sound(300, false));
    mic.feed(sound(700, true));
    mic.feed(sound(900, false));
    await live.stop();
    expect(state.error).toMatch(/missing/);
  });

  it('explains a blocked microphone in plain words', async () => {
    const live = new LiveDictation([], { openMic: async () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })), transcribe: async () => ok('') }, () => {});
    const r = await live.start();
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toMatch(/not allowed to use the microphone/);
  });
});

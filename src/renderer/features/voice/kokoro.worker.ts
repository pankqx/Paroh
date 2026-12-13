/// <reference lib="webworker" />
import { AutoTokenizer, env, StyleTextToSpeech2Model, Tensor, type PreTrainedModel, type PreTrainedTokenizer } from '@huggingface/transformers';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { MODEL_BASE_URL } from '../../../shared/speechModel';
import { VOICE_MODEL, VOICE_STYLE_DIM } from '../../../shared/voiceModel';
import { G2P, Lexicon, splitPhonemes, type Dictionary } from './g2p';
import type { VoiceRequest, VoiceResponse } from './protocol';

// Everything is local: the voice comes from the app's config folder (paroh-model://), the runtime from the app bundle.
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = MODEL_BASE_URL;
env.useBrowserCache = false;
env.useWasmCache = false;
const wasm = env.backends.onnx.wasm;
if (wasm) {
  wasm.wasmPaths = { mjs: new URL(ortMjs, self.location.href).href, wasm: new URL(ortWasm, self.location.href).href };
  // The page is not cross-origin isolated, so each worker runs one thread; the page runs two workers on bigger machines.
  wasm.numThreads = 1;
}

interface Engine {
  model: PreTrainedModel;
  tokenizer: PreTrainedTokenizer;
  g2p: G2P;
}

const root = `${MODEL_BASE_URL}${VOICE_MODEL.id}/`;
let engine: Promise<Engine> | null = null;
const styles = new Map<string, Promise<Float32Array>>();
const cancelled = new Set<number>();

function post(message: VoiceResponse, transfer: Transferable[] = []): void {
  self.postMessage(message, transfer);
}

async function file(path: string): Promise<Response> {
  const res = await fetch(root + path);
  if (!res.ok) throw new Error(`${path} not found (HTTP ${res.status})`);
  return res;
}

function load(session: number): Promise<Engine> {
  engine ??= (async () => {
    const [model, tokenizer, gold, silver] = await Promise.all([
      StyleTextToSpeech2Model.from_pretrained(VOICE_MODEL.id, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (p: { status: string; progress?: number }) => {
          if (p.status === 'progress' && typeof p.progress === 'number') post({ type: 'loading', session, percent: Math.round(p.progress) });
        },
      }),
      AutoTokenizer.from_pretrained(VOICE_MODEL.id),
      file('misaki/us_gold.json').then((r) => r.json() as Promise<Dictionary>),
      file('misaki/us_silver.json').then((r) => r.json() as Promise<Dictionary>),
    ]);
    return { model, tokenizer, g2p: new G2P(new Lexicon(gold, silver)) };
  })().catch((e: unknown) => {
    engine = null;
    throw e;
  });
  return engine;
}

function style(voice: string): Promise<Float32Array> {
  if (!/^[a-z]{2}_[a-z]+$/.test(voice)) return Promise.reject(new Error(`Unknown voice ${voice}`));
  let s = styles.get(voice);
  if (!s) {
    s = file(`voices/${voice}.bin`).then(async (r) => new Float32Array(await r.arrayBuffer()));
    s.catch(() => styles.delete(voice));
    styles.set(voice, s);
  }
  return s;
}

/** One sentence: words → Kokoro phonemes → token ids → waveform, as kokoro-js does it. */
async function speak(req: Extract<VoiceRequest, { type: 'speak' }>): Promise<void> {
  if (cancelled.has(req.session)) return;
  try {
    const { model, tokenizer, g2p } = await load(req.session);
    const voice = await style(req.voice);
    const parts: Float32Array[] = [];
    for (const ps of splitPhonemes(g2p.phonemize(req.text))) {
      if (cancelled.has(req.session)) return;
      const { input_ids } = tokenizer(ps, { truncation: true }) as { input_ids: Tensor };
      // The voice holds one style row per input length: Kokoro reads short and long sentences differently.
      const at = Math.min(Math.max((input_ids.dims.at(-1) ?? 2) - 2, 0), 509) * VOICE_STYLE_DIM;
      const out = (await (model as unknown as (inputs: Record<string, Tensor>) => Promise<{ waveform: Tensor }>)({
        input_ids,
        style: new Tensor('float32', voice.slice(at, at + VOICE_STYLE_DIM), [1, VOICE_STYLE_DIM]),
        speed: new Tensor('float32', Float32Array.of(req.speed), [1]),
      })) as { waveform: Tensor };
      parts.push(out.waveform.data as Float32Array);
    }
    const samples = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of parts) {
      samples.set(p, offset);
      offset += p.length;
    }
    if (!cancelled.has(req.session)) post({ type: 'audio', session: req.session, index: req.index, samples }, [samples.buffer]);
  } catch (e) {
    post({ type: 'error', session: req.session, index: req.index, message: (e as Error).message ?? String(e) });
  }
}

// Sentences are made one at a time, in the order they arrive.
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<VoiceRequest>) => {
  const req = event.data;
  if (req.type === 'cancel') {
    cancelled.add(req.session);
    return;
  }
  queue = queue.then(() => speak(req));
};

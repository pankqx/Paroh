/**
 * The neural voice for Read aloud: Kokoro-82M (Apache-2.0), run by Transformers.js on ONNX Runtime Web
 * inside the app. Words become sounds through misaki's pronunciation dictionaries (Apache-2.0, by
 * Kokoro's author) rather than espeak-ng, so nothing GPL ships with Paroh. Downloaded once by the main
 * process into the app's config folder, never the vault, and served to the renderer read-only.
 */
const MISAKI_COMMIT = 'fba1236595f2d2bf21d414ba6e57d25256afada3';
const misaki = (name: string) => `https://raw.githubusercontent.com/hexgrad/misaki/${MISAKI_COMMIT}/misaki/data/${name}.json`;

export const VOICES = [
  { id: 'af_heart', label: 'Heart', note: 'warm and clear' },
  { id: 'af_nicole', label: 'Nicole', note: 'soft and close' },
  { id: 'af_bella', label: 'Bella', note: 'bright' },
  { id: 'am_michael', label: 'Michael', note: 'calm, lower' },
] as const;

export type VoiceId = (typeof VOICES)[number]['id'];

export interface ModelFile {
  path: string;
  required: boolean;
  /** Where to fetch it when it isn't in the model's own repository. */
  url?: string;
  /** Checked after download, for files from outside the model repository. */
  sha256?: string;
}

export interface ModelSpec {
  id: string;
  revision: string;
  approxMegabytes: number;
  /** "speech model", "voice": used in messages. */
  label: string;
  files: readonly ModelFile[];
}

export const VOICE_MODEL: ModelSpec = {
  id: 'onnx-community/Kokoro-82M-v1.0-ONNX',
  revision: 'main',
  approxMegabytes: 100,
  label: 'voice',
  files: [
    { path: 'config.json', required: true },
    { path: 'tokenizer.json', required: true },
    { path: 'tokenizer_config.json', required: true },
    { path: 'onnx/model_quantized.onnx', required: true },
    ...VOICES.map((v) => ({ path: `voices/${v.id}.bin`, required: true })),
    { path: 'misaki/us_gold.json', required: true, url: misaki('us_gold'), sha256: 'dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f' },
    { path: 'misaki/us_silver.json', required: true, url: misaki('us_silver'), sha256: 'de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475' },
  ],
};

/** Kokoro speaks at 24 kHz; each voice is a 510 × 256 table of styles, one row per input length. */
export const VOICE_SAMPLE_RATE = 24_000;
export const VOICE_STYLE_DIM = 256;

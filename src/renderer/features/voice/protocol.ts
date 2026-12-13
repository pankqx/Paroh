/** Messages between the page and a voice worker. Each request is one sentence; audio comes back as 24 kHz mono floats. */
export type VoiceRequest =
  | { type: 'speak'; session: number; index: number; text: string; voice: string; speed: number }
  | { type: 'cancel'; session: number };

export type VoiceResponse =
  | { type: 'loading'; session: number; percent: number }
  | { type: 'audio'; session: number; index: number; samples: Float32Array<ArrayBuffer> }
  | { type: 'error'; session: number; index: number; message: string };

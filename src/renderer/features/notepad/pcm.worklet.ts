/**
 * Runs in the audio thread: copies the microphone's samples out in small batches for the Notepad's
 * live dictation. It does no work of its own, so it can never make the audio stutter.
 */
interface ProcessorBase {
  readonly port: MessagePort;
}
const scope = globalThis as unknown as {
  AudioWorkletProcessor: new () => ProcessorBase;
  registerProcessor: (name: string, ctor: new () => ProcessorBase) => void;
};

const BATCH = 2048;

class PcmTap extends scope.AudioWorkletProcessor {
  private buf = new Float32Array(BATCH);
  private n = 0;

  process(inputs: Float32Array[][]): boolean {
    const ch = inputs[0]?.[0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === BATCH) {
        this.port.postMessage(this.buf, [this.buf.buffer]);
        this.buf = new Float32Array(BATCH);
        this.n = 0;
      }
    }
    return true;
  }
}

scope.registerProcessor('paroh-pcm-tap', PcmTap);

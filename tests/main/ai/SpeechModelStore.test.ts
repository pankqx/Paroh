import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SpeechModelStore } from '../../../src/main/ai/SpeechModelStore';
import { SPEECH_MODEL, type SpeechModelStatus } from '../../../src/shared/speechModel';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { ModelSpec } from '../../../src/shared/voiceModel';

let root: string;
let server: Server;
let host: string;
let missing: Set<string>;
const requests: string[] = [];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'paroh-models-'));
  missing = new Set(['added_tokens.json']);
  requests.length = 0;
  server = createServer((req, res) => {
    requests.push(req.url ?? '');
    const file = (req.url ?? '').split('/resolve/main/')[1] ?? (req.url?.startsWith('/other/') ? req.url.slice(1) : undefined);
    if (!file || missing.has(file)) {
      res.writeHead(404).end();
      return;
    }
    const body = Buffer.from(`contents of ${file}`.repeat(file.includes('gz') ? 500 : 1));
    // Like raw.githubusercontent.com: text sent gzipped, with Content-Length counting the compressed bytes.
    if (file.includes('gz')) {
      const packed = gzipSync(body);
      res.writeHead(200, { 'content-encoding': 'gzip', 'content-length': packed.length }).end(packed);
      return;
    }
    res.writeHead(200, { 'content-length': body.length }).end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise((r) => server.close(r));
  await rm(root, { recursive: true, force: true });
});

describe('SpeechModelStore', () => {
  it('downloads every model file once, skips optional files the repo lacks, and reports ready', async () => {
    const changes: SpeechModelStatus[] = [];
    const store = new SpeechModelStore({ root, fetch, host, onChange: (s) => changes.push(s) });
    expect(await store.status()).toEqual({ state: 'missing' });
    expect(await store.download()).toEqual({ ok: true, value: undefined });
    expect(requests.every((u) => u.startsWith(`/${SPEECH_MODEL.id}/resolve/main/`))).toBe(true);
    expect(await readFile(join(store.dir, 'onnx', 'encoder_model_quantized.onnx'), 'utf8')).toBe('contents of onnx/encoder_model_quantized.onnx');
    await expect(stat(join(store.dir, 'added_tokens.json'))).rejects.toThrow();
    const status = await store.status();
    expect(status.state).toBe('ready');
    await new Promise((r) => setTimeout(r, 10));
    expect(changes.at(-1)?.state).toBe('ready');
  });

  it('fails cleanly when a required file is missing, leaving nothing half-downloaded', async () => {
    missing.add('onnx/decoder_model_merged_quantized.onnx');
    const store = new SpeechModelStore({ root, fetch, host });
    const r = await store.download();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('onnx/decoder_model_merged_quantized.onnx');
    expect(await store.status()).toEqual({ state: 'missing' });
    await expect(stat(store.dir)).rejects.toThrow();
  });

  it('only serves files inside the models folder', async () => {
    const store = new SpeechModelStore({ root, fetch, host });
    expect(store.resolveFile(`${SPEECH_MODEL.id}/config.json`)).toBe(join(root, 'onnx-community', 'whisper-base', 'config.json'));
    expect(store.resolveFile('../settings.json')).toBeNull();
    expect(store.resolveFile('%2e%2e/secrets.json')).toBeNull();
    expect(store.resolveFile('onnx-community/../../x')).toBeNull();
  });

  it('removes a downloaded model', async () => {
    const store = new SpeechModelStore({ root, fetch, host });
    await store.download();
    expect((await store.remove()).ok).toBe(true);
    expect(await store.status()).toEqual({ state: 'missing' });
  });

  it('fetches files from outside the model repository and checks them against their checksum', async () => {
    const sum = (file: string) => createHash('sha256').update(`contents of ${file}`).digest('hex');
    const spec = (sha: string): ModelSpec => ({
      id: 'test/voice',
      revision: 'main',
      approxMegabytes: 1,
      label: 'voice',
      files: [
        { path: 'config.json', required: true },
        { path: 'misaki/us_gold.json', required: true, url: `${host}/other/us_gold.json`, sha256: sha },
      ],
    });
    const good = new SpeechModelStore({ root, fetch, host, model: spec(sum('other/us_gold.json')) });
    expect(good.dir).toBe(join(root, 'test', 'voice'));
    expect(await good.download()).toEqual({ ok: true, value: undefined });
    expect(requests).toContain('/other/us_gold.json');
    expect(await readFile(join(good.dir, 'misaki', 'us_gold.json'), 'utf8')).toBe('contents of other/us_gold.json');

    await good.remove();
    const tampered = new SpeechModelStore({ root, fetch, host, model: spec('0'.repeat(64)) });
    const r = await tampered.download();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toBe('Could not download the voice: misaki/us_gold.json did not match its checksum');
    expect(await tampered.status()).toEqual({ state: 'missing' });
  });

  it('accepts files sent compressed, which arrive bigger than their Content-Length', async () => {
    const text = 'contents of other/gz/us_gold.json'.repeat(500);
    const spec: ModelSpec = {
      id: 'test/voice',
      revision: 'main',
      approxMegabytes: 1,
      label: 'voice',
      files: [{ path: 'misaki/us_gold.json', required: true, url: `${host}/other/gz/us_gold.json`, sha256: createHash('sha256').update(text).digest('hex') }],
    };
    const store = new SpeechModelStore({ root, fetch, host, model: spec });
    expect(await store.download()).toEqual({ ok: true, value: undefined });
    expect(await readFile(join(store.dir, 'misaki', 'us_gold.json'), 'utf8')).toBe(text);
  });
});

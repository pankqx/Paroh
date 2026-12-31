import { describe, expect, it } from 'vitest';
import { readZip } from '../../src/main/vault/zip';
import { crc32 as nodeCrc32 } from 'node:zlib';
import { crc32, makeZip } from '../../src/shared/zipBytes';
import { recorderOptions, sniffAudioMime } from '../../src/shared/media';

const enc = new TextEncoder();

describe('the web app’s zip writer', () => {
  it('matches Node’s CRC-32', () => {
    const data = enc.encode('Tea on the balcony, then a long walk. ✨');
    expect(crc32(data)).toBe(nodeCrc32(data));
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('writes an archive the desktop import reads back byte for byte', () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 31) % 256);
    const zip = makeZip([
      { name: '2026-12/2026-12-31.md', data: enc.encode('---\ntitle: Last day\n---\nGoodbye, 2026.') },
      { name: 'audio/2026-12-31-174400.webm', data: bytes },
      { name: 'notes/ünïcode.md', data: enc.encode('names in UTF-8') },
    ]);
    const entries = readZip(Buffer.from(zip));
    expect(entries.map((e) => e.name)).toEqual(['2026-12/2026-12-31.md', 'audio/2026-12-31-174400.webm', 'notes/ünïcode.md']);
    expect(entries[0].data.toString('utf8')).toContain('Goodbye, 2026.');
    expect(new Uint8Array(entries[1].data)).toEqual(bytes);
  });

  it('writes a valid empty archive', () => {
    expect(readZip(Buffer.from(makeZip([])))).toEqual([]);
  });
});

describe('recordings on every browser', () => {
  it('reads a recording’s real format from its first bytes', () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2]);
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0]);
    expect(sniffAudioMime(mp4)).toBe('audio/mp4');
    expect(sniffAudioMime(webm)).toBe('audio/webm');
    expect(sniffAudioMime(ogg)).toBe('audio/ogg');
    expect(sniffAudioMime(new Uint8Array([1, 2]), 'audio/wav')).toBe('audio/wav');
  });

  it('records WebM where it can and falls back to MP4 on Safari', () => {
    expect(recorderOptions(() => true)).toEqual({ mimeType: 'audio/webm;codecs=opus' });
    expect(recorderOptions((t) => t === 'audio/mp4')).toEqual({ mimeType: 'audio/mp4' });
    expect(recorderOptions(() => false)).toBeUndefined();
  });
});

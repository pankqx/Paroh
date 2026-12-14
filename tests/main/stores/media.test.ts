import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MediaStore } from '../../../src/main/stores/MediaStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import { isMediaPath, mediaType, slugifyFileName } from '../../../src/shared/media';

let root: string;
let store: MediaStore;
const bytes = new Uint8Array([1, 2, 3, 4]);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'paroh-media-'));
  store = new MediaStore(new NodeVaultFs(root), () => new Date(2026, 9, 3, 9, 0));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('MediaStore', () => {
  it('copies a photo into media/YYYY-MM under a readable, unique name', async () => {
    const a = await store.save('Holiday Photo (1).JPG', bytes);
    const b = await store.save('Holiday Photo (1).JPG', bytes);
    expect(a.ok && a.value.path).toBe('media/2026-10/holiday-photo-1.jpg');
    expect(b.ok && b.value.path).toBe('media/2026-10/holiday-photo-1-2.jpg');
    expect([...(await readFile(join(root, 'media', '2026-10', 'holiday-photo-1.jpg')))]).toEqual([1, 2, 3, 4]);
  });

  it('reads back what it saved', async () => {
    const saved = await store.save('voice.weba', bytes);
    if (!saved.ok) throw new Error(saved.error);
    const read = await store.read(saved.value.path);
    expect(read.ok && [...read.value]).toEqual([1, 2, 3, 4]);
  });

  it('refuses unknown types, empty files, and paths outside media/', async () => {
    expect((await store.save('notes.exe', bytes)).ok).toBe(false);
    expect((await store.save('a.png', new Uint8Array())).ok).toBe(false);
    expect((await store.read('2026-10/2026-10-03.md')).ok).toBe(false);
    expect((await store.read('media/../secret.jpg')).ok).toBe(false);
  });
});

describe('media helpers', () => {
  it('knows each kind by extension', () => {
    expect(mediaType('a.MP4')?.kind).toBe('video');
    expect(mediaType('a.weba')?.kind).toBe('audio');
    expect(mediaType('a.webp')?.kind).toBe('image');
    expect(mediaType('a.txt')).toBeNull();
  });
  it('only accepts safe media paths', () => {
    expect(isMediaPath('media/2026-10/a.jpg')).toBe(true);
    expect(isMediaPath('media/2026-10/../../a.jpg')).toBe(false);
    expect(isMediaPath('audio/a.webm')).toBe(false);
  });
  it('slugifies file names', () => {
    expect(slugifyFileName('Café Night.jpeg')).toBe('cafe-night');
    expect(slugifyFileName('???.png')).toBe('media');
  });
});

describe('media kept with what it belongs to', () => {
  it('saves into the folder of a page, note, day or board', async () => {
    const page = await store.save('Sketch.png', bytes, { kind: 'page', id: '2026-12-12-230408-mj6c' });
    const note = await store.save('photo.jpg', bytes, { kind: 'note', id: 'n1' });
    const day = await store.save('clip.mp4', bytes, { kind: 'day', id: '2026-12-14' });
    const board = await store.save('wall.webp', bytes, { kind: 'board', id: 'b-7' });
    expect([page, note, day, board].map((r) => r.ok && r.value.path)).toEqual(['media/pages/2026-12-12-230408-mj6c/sketch.png', 'media/notes/n1/photo.jpg', 'media/journal/2026-12-14/clip.mp4', 'media/boards/b-7/wall.webp']);
    expect([page, note, day, board].every((r) => r.ok && isMediaPath(r.value.path))).toBe(true);
  });

  it('refuses an owner that could climb out of its folder', async () => {
    for (const owner of [{ kind: 'page', id: '../x' }, { kind: 'day', id: 'yesterday' }, { kind: 'shelf', id: 'a' }, { kind: 'note', id: '' }]) {
      const r = await store.save('a.png', bytes, owner as never);
      expect(r.ok).toBe(false);
    }
  });

  it('removes an owner’s folder with everything in it', async () => {
    const r = await store.save('a.png', bytes, { kind: 'note', id: 'gone' });
    expect(r.ok).toBe(true);
    await store.removeFolder({ kind: 'note', id: 'gone' });
    await expect(readFile(join(root, 'media', 'notes', 'gone', 'a.png'))).rejects.toThrow();
    // Fine when there is nothing to remove.
    await store.removeFolder({ kind: 'note', id: 'never' });
  });
});

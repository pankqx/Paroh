import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BoardStore } from '../../../src/main/stores/BoardStore';
import { MediaStore } from '../../../src/main/stores/MediaStore';
import { NoteStore } from '../../../src/main/stores/NoteStore';
import { PageStore } from '../../../src/main/stores/PageStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import { newBlock } from '../../../src/shared/noteBlocks';
import type { Result } from '../../../src/shared/types/Result';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );
const bytes = new Uint8Array([1, 2, 3]);

describe('deleting for good also removes its photos and videos', () => {
  let root: string;
  let fs: NodeVaultFs;
  let media: MediaStore;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-owned-'));
    fs = new NodeVaultFs(root);
    media = new MediaStore(fs);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('a note', async () => {
    const notes = new NoteStore(fs);
    const note = value(await notes.create({ title: 'Trip' }));
    const photo = value(await media.save('beach.jpg', bytes, { kind: 'note', id: note.id }));
    value(await notes.save({ ...note, blocks: [newBlock('media', 'The beach', { src: photo.path })] }));
    expect(await exists(join(root, photo.path))).toBe(true);
    value(await notes.remove(note.id));
    expect(await exists(join(root, 'media', 'notes', note.id))).toBe(false);
  });

  it('a page, unless a page that is left still shows its photos', async () => {
    const pages = new PageStore(fs);
    const page = value(await pages.create({ title: 'Garden' }));
    const photo = value(await media.save('roses.png', bytes, { kind: 'page', id: page.id }));
    const saved = value(await pages.save({ ...value(await pages.load(page.id)), body: `![](${photo.path})` }));
    const copy = value(await pages.duplicate(saved.id));
    value(await pages.trash(page.id));
    value(await pages.remove(page.id));
    // The copy still links to the original's folder, so it stays.
    expect(await exists(join(root, photo.path))).toBe(true);
    value(await pages.trash(copy.id));
    value(await pages.remove(copy.id));
  });

  it('a page whose photos nothing else shows', async () => {
    const pages = new PageStore(fs);
    const page = value(await pages.create({ title: 'Alone' }));
    const photo = value(await media.save('one.png', bytes, { kind: 'page', id: page.id }));
    value(await pages.save({ ...value(await pages.load(page.id)), body: `![](${photo.path})` }));
    value(await pages.trash(page.id));
    value(await pages.remove(page.id));
    expect(await exists(join(root, 'media', 'pages', page.id))).toBe(false);
  });

  it('a board', async () => {
    const boards = new BoardStore(fs);
    const board = value(await boards.create('Mood'));
    const photo = value(await media.save('wall.webp', bytes, { kind: 'board', id: board.id }));
    expect(await exists(join(root, photo.path))).toBe(true);
    value(await boards.remove(board.id));
    expect(await exists(join(root, 'media', 'boards', board.id))).toBe(false);
  });
});

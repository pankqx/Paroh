import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FolderCache } from '../../../src/main/stores/FolderCache';
import { NoteStore } from '../../../src/main/stores/NoteStore';
import { PageStore } from '../../../src/main/stores/PageStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import { newBlock } from '../../../src/shared/noteBlocks';
import type { Result } from '../../../src/shared/types/Result';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('FolderCache', () => {
  let root: string;
  let reads: string[];
  let cache: FolderCache<string>;
  const read = (fs: NodeVaultFs) => async (name: string) => {
    reads.push(name);
    const text = await fs.readText(`box/${name}`);
    if (text === 'broken') throw new Error('unreadable');
    return text;
  };
  let fs: NodeVaultFs;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-cache-'));
    await mkdir(join(root, 'box'));
    fs = new NodeVaultFs(root);
    cache = new FolderCache(fs, 'box', 2);
    reads = [];
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('reads each file once until it changes, and drops files that are gone', async () => {
    for (const n of ['a', 'b', 'c']) await writeFile(join(root, 'box', `${n}.md`), n);
    await writeFile(join(root, 'box', 'skip.txt'), 'x');
    const md = (n: string) => n.endsWith('.md');
    expect((await cache.all(md, read(fs))).sort()).toEqual(['a', 'b', 'c']);
    expect(reads.sort()).toEqual(['a.md', 'b.md', 'c.md']);

    reads = [];
    expect((await cache.all(md, read(fs))).sort()).toEqual(['a', 'b', 'c']);
    expect(reads).toEqual([]);

    // Same size, newer time: read again.
    await writeFile(join(root, 'box', 'b.md'), 'B');
    const later = new Date(Date.now() + 5000);
    await utimes(join(root, 'box', 'b.md'), later, later);
    await rm(join(root, 'box', 'c.md'));
    reads = [];
    expect((await cache.all(md, read(fs))).sort()).toEqual(['B', 'a']);
    expect(reads).toEqual(['b.md']);

    // forget() makes the next listing read the file even if nothing about it looks different.
    cache.forget('a.md');
    reads = [];
    await cache.all(md, read(fs));
    expect(reads).toEqual(['a.md']);
  });

  it('leaves out a file it cannot read, and an empty or missing folder lists nothing', async () => {
    await writeFile(join(root, 'box', 'ok.md'), 'fine');
    await writeFile(join(root, 'box', 'bad.md'), 'broken');
    expect(await cache.all(() => true, read(fs))).toEqual(['fine']);
    await rm(join(root, 'box'), { recursive: true });
    expect(await cache.all(() => true, read(fs))).toEqual([]);
  });
});

describe('stores keep their lists current', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-cache-stores-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('a saved, removed or outside-edited note shows up in the next list', async () => {
    const store = new NoteStore(new NodeVaultFs(root));
    const a = value(await store.create({ title: 'One', blocks: [newBlock('p', 'first')] }));
    expect(value(await store.list()).map((n) => n.title)).toEqual(['One']);
    // Same length on purpose: the store's own save must not be hidden by an unchanged size.
    value(await store.save({ ...a, title: 'Uno' }));
    expect(value(await store.list()).map((n) => n.title)).toEqual(['Uno']);
    const text = (await new NodeVaultFs(root).readText(`notes/${a.id}.md`)).replace('first', 'edited elsewhere');
    await writeFile(join(root, 'notes', `${a.id}.md`), text);
    expect(value(await store.list())[0].text).toContain('edited elsewhere');
    value(await store.remove(a.id));
    expect(value(await store.list())).toEqual([]);
  });

  it('a page moved, trashed or renamed shows up in the next list', async () => {
    const store = new PageStore(new NodeVaultFs(root));
    const a = value(await store.create({ title: 'Alpha' }));
    const b = value(await store.create({ title: 'Beta' }));
    expect(value(await store.list()).map((p) => p.title)).toEqual(['Alpha', 'Beta']);
    value(await store.move(b.id, null, 0));
    expect(value(await store.list()).map((p) => p.title)).toEqual(['Beta', 'Alpha']);
    value(await store.save({ ...value(await store.load(a.id)), title: 'Alpha two' }));
    value(await store.trash(b.id));
    const list = value(await store.list());
    expect(list.find((p) => p.id === a.id)?.title).toBe('Alpha two');
    expect(list.find((p) => p.id === b.id)?.trashedAt).not.toBeNull();
  });
});

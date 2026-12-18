import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectBacklinks } from '../../../src/main/pageLinks';
import { DatabaseStore } from '../../../src/main/stores/DatabaseStore';
import { HISTORY_GAP_MS, PageStore, parsePage, plainBody, serializePage } from '../../../src/main/stores/PageStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import type { Page } from '../../../src/shared/types/Page';
import type { Result } from '../../../src/shared/types/Result';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('PageStore', () => {
  let root: string;
  let store: PageStore;
  let clock: Date;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-pages-'));
    clock = new Date('2026-12-12T21:40:00');
    store = new PageStore(new NodeVaultFs(root), () => clock);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('creates pages as Markdown with readable frontmatter', async () => {
    const page = value(await store.create({ title: 'Semester project', body: '## Goals\n\nShip the demo. See [[Offline sync]].', properties: [{ name: 'Status', type: 'select', value: 'In progress', options: ['Not started', 'In progress', 'Done'] }] }));
    const file = await readFile(join(root, 'pages', `${page.id}.md`), 'utf8');
    expect(file).toContain('kind: page');
    expect(file).toContain('title: Semester project');
    expect(file).toContain('name: Status');
    expect(file.trimEnd().endsWith('See [[Offline sync]].')).toBe(true);
    const [summary] = value(await store.list());
    expect(summary).toMatchObject({ title: 'Semester project', parent: null, links: ['offline sync'] });
    expect(summary.text).toBe('Goals Ship the demo. See [[Offline sync]].');
  });

  it('nests pages, keeps sibling order and refuses a page inside its own child', async () => {
    const a = value(await store.create({ title: 'A' }));
    const b = value(await store.create({ title: 'B' }));
    const c = value(await store.create({ title: 'C', parent: a.id }));
    value(await store.move(b.id, null, 0));
    let list = value(await store.list());
    expect(list.filter((p) => p.parent === null).map((p) => p.title)).toEqual(['B', 'A']);
    expect(list.find((p) => p.id === c.id)?.parent).toBe(a.id);
    expect((await store.move(a.id, c.id, 0)).ok).toBe(false);
    value(await store.move(b.id, a.id, 0));
    list = value(await store.list());
    expect(list.filter((p) => p.parent === a.id).map((p) => p.title)).toEqual(['B', 'C']);
  });

  it('keeps a version only when the last one is older than the gap', async () => {
    const page = value(await store.create({ title: 'Notes', body: 'one' }));
    const saved = value(await store.save({ ...page, body: 'two' }));
    expect(saved.history.map((v) => v.body)).toEqual(['one']);
    clock = new Date(clock.getTime() + 60_000);
    const again = value(await store.save({ ...saved, body: 'three' }));
    expect(again.history.map((v) => v.body)).toEqual(['one']);
    clock = new Date(clock.getTime() + HISTORY_GAP_MS);
    const later = value(await store.save({ ...again, body: 'four' }));
    expect(later.history.map((v) => v.body)).toEqual(['three', 'one']);
    const restored = value(await store.restoreVersion(page.id, later.history[1].at));
    expect(restored.body).toBe('one');
    expect(restored.history[0].body).toBe('four');
  });

  it('keeps no version of a blank page', async () => {
    const page = value(await store.create({ title: 'Fresh' }));
    const saved = value(await store.save({ ...page, title: 'Fresh start', body: 'First words' }));
    expect(saved.history).toEqual([]);
  });

  it('ignores tree and trash fields in an autosave', async () => {
    const parent = value(await store.create({ title: 'Parent' }));
    const page = value(await store.create({ title: 'Child', parent: parent.id }));
    value(await store.save({ ...page, parent: null, trashedAt: 'x', order: 99 }));
    const loaded = value(await store.load(page.id));
    expect(loaded).toMatchObject({ parent: parent.id, trashedAt: null, order: 0 });
  });

  it('files a page in a Notes folder, keeps it through an autosave, and follows folder renames', async () => {
    const page = value(await store.create({ title: 'Plan' }));
    expect(value(await store.setFolder(page.id, ' Uni / Sem 3 ')).folder).toBe('Uni/Sem 3');
    expect(await readFile(join(root, 'pages', `${page.id}.md`), 'utf8')).toContain('folder: Uni/Sem 3');
    value(await store.save({ ...value(await store.load(page.id)), folder: undefined, body: 'Edited' }));
    expect(value(await store.load(page.id)).folder).toBe('Uni/Sem 3');
    expect(await store.folders()).toEqual(['Uni/Sem 3']);
    value(await store.refileFolders((f) => (f.startsWith('Uni') ? `College${f.slice(3)}` : f)));
    expect(value(await store.load(page.id)).folder).toBe('College/Sem 3');
    value(await store.setFolder(page.id, ''));
    expect(value(await store.load(page.id)).folder).toBeUndefined();
    expect(await readFile(join(root, 'pages', `${page.id}.md`), 'utf8')).not.toContain('folder:');
  });

  it('trashes a page with everything under it, restores it, and deletes only from the trash', async () => {
    const a = value(await store.create({ title: 'A' }));
    const b = value(await store.create({ title: 'B', parent: a.id }));
    expect((await store.remove(a.id)).ok).toBe(false);
    value(await store.trash(a.id));
    expect(value(await store.list()).every((p) => p.trashedAt)).toBe(true);
    value(await store.restore(a.id));
    expect(value(await store.list()).every((p) => !p.trashedAt)).toBe(true);
    value(await store.trash(b.id));
    value(await store.remove(b.id));
    expect(value(await store.list()).map((p) => p.title)).toEqual(['A']);
  });

  it('brings a page back to the top when its parent stayed in the trash', async () => {
    const a = value(await store.create({ title: 'A' }));
    const b = value(await store.create({ title: 'B', parent: a.id }));
    value(await store.trash(a.id));
    value(await store.restore(b.id));
    expect(value(await store.load(b.id))).toMatchObject({ parent: null, trashedAt: null });
  });

  it('duplicates pages and makes templates', async () => {
    const page = value(await store.create({ title: 'Weekly review', body: '- [ ] Inbox zero' }));
    const copy = value(await store.duplicate(page.id));
    const template = value(await store.duplicate(page.id, true));
    expect(copy.title).toBe('Weekly review (copy)');
    expect(template).toMatchObject({ title: 'Weekly review', template: true, body: '- [ ] Inbox zero' });
  });

  it('opens a page written by hand and refuses unsafe covers', async () => {
    await mkdir(join(root, 'pages'), { recursive: true });
    await writeFile(join(root, 'pages', 'by-hand.md'), '# Ideas\n\n- one\n');
    const page = value(await store.load('by-hand'));
    expect(page).toMatchObject({ title: '', body: '# Ideas\n\n- one', tint: 'pages' });
    expect((await store.save({ ...page, cover: '../../etc/passwd' })).ok).toBe(false);
    expect((await store.save({ ...page, cover: 'media/2026-12/sky.jpg' })).ok).toBe(true);
    expect((await store.load('../secret')).ok).toBe(false);
  });

  it('round-trips frontmatter', () => {
    const page: Page = {
      schema_version: 1,
      id: 'p1',
      title: 'Title: with colon',
      parent: 'p0',
      order: 2,
      favourite: true,
      tint: 'planner',
      cover: null,
      coverLabel: 'Semester 3',
      properties: [
        { name: 'Due', type: 'date', value: '2026-12-18' },
        { name: 'Tags', type: 'tags', value: ['mca', 'paroh'] },
      ],
      template: false,
      trashedAt: null,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T11:00:00.000Z',
      body: 'Hello',
      history: [],
    };
    expect(parsePage('p1', serializePage(page))).toEqual(page);
  });

  it('reads plain text out of rich Markdown', () => {
    expect(plainBody('## Heading\n\n> [!tip]\n> Demo on **Friday**\n\n<div data-database="db-1"></div>\n\n- [x] done\n\n$n / t$')).toBe('Heading Demo on Friday done n / t');
  });
});

describe('backlinks', () => {
  it('collects pages, notes and journal entries that link to a page by title or id', () => {
    const page = { id: 'p1', title: 'Semester project' };
    const s = (id: string, links: string[], extra = {}) => ({ id, title: id, parent: null, order: 0, favourite: false, tint: 'pages' as const, template: false, trashedAt: null, createdAt: '', updatedAt: '', links, databases: [], text: '', ...extra });
    const pages = [s('p1', []), s('p2', ['semester project']), s('p3', ['p1']), s('p4', ['semester project'], { trashedAt: 'x' }), s('p5', ['other'])];
    const notes = [{ id: 'n1', title: 'Plan for Friday', text: 'see [[Semester Project]]', tags: [], pinned: false, archived: false, createdAt: '', updatedAt: '', spokenSeconds: 0, words: 3 }];
    const out = collectBacklinks(page, pages, notes, [{ date: '2026-12-09', title: 'A long day' }]);
    expect(out.map((b) => `${b.kind}:${b.id}`)).toEqual(['page:p2', 'page:p3', 'note:n1', 'entry:2026-12-09']);
  });
});

describe('DatabaseStore', () => {
  let root: string;
  let store: DatabaseStore;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-db-'));
    store = new DatabaseStore(new NodeVaultFs(root), () => new Date('2026-12-12T10:00:00Z'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('starts a database with four views and the usual properties', async () => {
    const db = value(await store.create('Tasks'));
    expect(db.views.map((v) => v.type)).toEqual(['board', 'table', 'calendar', 'gallery']);
    expect(db.properties.map((p) => p.name)).toEqual(['Status', 'Due', 'Priority', 'Tags']);
    expect(value(await store.list())).toEqual([{ id: db.id, title: 'Tasks', rows: 0, updatedAt: db.updatedAt }]);
  });

  it('saves rows and refuses broken ones', async () => {
    const db = value(await store.create());
    const row = { id: 'r1', title: 'Write the demo script', values: { status: 'doing', due: '2026-12-16', tags: ['demo'] }, notes: '', createdAt: '', updatedAt: '' };
    value(await store.save({ ...db, rows: [row] }));
    expect(value(await store.load(db.id)).rows[0].values.status).toBe('doing');
    expect((await store.save({ ...db, rows: [{ ...row, values: { status: { evil: true } } }] } as never)).ok).toBe(false);
    expect((await store.save({ ...db, views: [] })).ok).toBe(false);
    value(await store.remove(db.id));
    expect((await store.save(db)).ok).toBe(false);
  });
});

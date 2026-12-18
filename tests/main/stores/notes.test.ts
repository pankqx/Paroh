import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PageStore } from '../../../src/main/stores/PageStore';
import { NoteStore, parseNote, serializeNote } from '../../../src/main/stores/NoteStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import { newBlock } from '../../../src/shared/noteBlocks';
import { blocksToMarkdown, markdownToBlocks } from '../../../src/shared/noteMarkdown';
import type { Block, Note } from '../../../src/shared/types/Note';
import type { Result } from '../../../src/shared/types/Result';

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
/** Blocks without their ids, which are not stored. */
const shape = (blocks: Block[]) => blocks.map(({ type, text, checked, ai }) => ({ type, text, ...(checked !== undefined ? { checked } : {}), ...(ai ? { ai } : {}) }));

describe('note Markdown', () => {
  const sample: Block[] = [
    newBlock('p', 'Finish the Paroh demo before the review.'),
    newBlock('h', 'This week'),
    newBlock('ol', 'Test the .deb on Ubuntu 22.04'),
    newBlock('ol', 'Record a walkthrough'),
    newBlock('todo', 'Book the lab', { checked: true }),
    newBlock('todo', 'Slides'),
    newBlock('ul', 'Coffee beans'),
    newBlock('quote', 'Speak freely.\nThink clearly.'),
    newBlock('p', 'Two lines\nin one paragraph'),
    newBlock('p', 'Cleaned up by the model', { ai: true }),
  ];

  it('writes plain, readable Markdown', () => {
    expect(blocksToMarkdown(sample)).toBe(
      [
        'Finish the Paroh demo before the review.',
        '',
        '## This week',
        '',
        '1. Test the .deb on Ubuntu 22.04',
        '2. Record a walkthrough',
        '',
        '- [x] Book the lab',
        '- [ ] Slides',
        '',
        '- Coffee beans',
        '',
        '> Speak freely.',
        '> Think clearly.',
        '',
        'Two lines',
        'in one paragraph',
        '',
        '✦ Cleaned up by the model',
      ].join('\n'),
    );
  });

  it('reads back exactly what it wrote', () => {
    expect(shape(markdownToBlocks(blocksToMarkdown(sample)))).toEqual(shape(sample));
  });

  it('keeps text that only looks like structure as text', () => {
    const tricky: Block[] = [
      newBlock('p', '- not a bullet'),
      newBlock('p', '1. not a number'),
      newBlock('p', '# not a heading'),
      newBlock('p', '✦ typed by me, not the model'),
      newBlock('p', '\\ a backslash'),
      newBlock('ul', '[ ] not a checkbox'),
      newBlock('p', 'first line\n- second line is still text'),
      newBlock('h', '✦ star in a heading'),
      newBlock('ol', '# hash inside a list', { ai: true }),
    ];
    expect(shape(markdownToBlocks(blocksToMarkdown(tricky)))).toEqual(shape(tricky));
  });

  it('opens Markdown written in another editor', () => {
    const md = ['# Trip', '', '* socks', '+ charger', '1) passport', '- [X] tickets', '', 'plain **bold** text', '> a quote'].join('\n');
    expect(shape(markdownToBlocks(md))).toEqual([
      { type: 'h', text: 'Trip' },
      { type: 'ul', text: 'socks' },
      { type: 'ul', text: 'charger' },
      { type: 'ol', text: 'passport' },
      { type: 'todo', text: 'tickets', checked: true },
      { type: 'p', text: 'plain **bold** text' },
      { type: 'quote', text: 'a quote' },
    ]);
  });

  it('keeps extra lines of a list item inside it', () => {
    const blocks = [newBlock('ul', 'milk\nthe oat one')];
    expect(blocksToMarkdown(blocks)).toBe('- milk\n   the oat one');
    expect(shape(markdownToBlocks(blocksToMarkdown(blocks)))).toEqual(shape(blocks));
  });
});

describe('NoteStore', () => {
  let root: string;
  let store: NoteStore;
  let clock = new Date('2026-12-12T16:41:05');

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'paroh-notes-'));
    clock = new Date('2026-12-12T16:41:05');
    store = new NoteStore(new NodeVaultFs(root), () => clock);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('lists nothing before the first note', async () => {
    expect(value(await store.list())).toEqual([]);
  });

  describe('folders', () => {
    it('files notes in folders and keeps the folder in the Markdown', async () => {
      const a = value(await store.create({ title: 'Lecture 1', folder: ' Uni / Semester 3 ' }));
      expect(a.folder).toBe('Uni/Semester 3');
      const md = await readFile(join(root, 'notes', `${a.id}.md`), 'utf8');
      expect(md).toContain('folder: Uni/Semester 3');
      expect(value(await store.folders())).toEqual(['Uni', 'Uni/Semester 3']);
      expect(value(await store.list())[0].folder).toBe('Uni/Semester 3');
    });

    it('keeps an empty folder until it is used', async () => {
      expect(value(await store.addFolder('Ideas'))).toEqual(['Ideas']);
      expect(value(await store.folders())).toEqual(['Ideas']);
      expect((await store.addFolder('  / ')).ok).toBe(false);
    });

    it('moves a note without changing its text or id', async () => {
      const a = value(await store.create({ title: 'Loose' }));
      const moved = value(await store.move(a.id, 'Inbox'));
      expect(moved.id).toBe(a.id);
      expect(value(await store.load(a.id)).folder).toBe('Inbox');
      // An editor still holding the copy from before the move saves it: the move stays.
      value(await store.save({ ...a, title: 'Loose, edited' }));
      expect(value(await store.load(a.id)).folder).toBe('Inbox');
      value(await store.move(a.id, ''));
      expect(value(await store.load(a.id)).folder).toBeUndefined();
    });

    it('renames a folder with everything inside it', async () => {
      const a = value(await store.create({ title: 'A', folder: 'Uni' }));
      const b = value(await store.create({ title: 'B', folder: 'Uni/Sem 3' }));
      const c = value(await store.create({ title: 'C', folder: 'University' }));
      value(await store.addFolder('Uni/Empty'));
      expect(value(await store.renameFolder('Uni', 'College'))).toEqual(['College', 'College/Empty', 'College/Sem 3', 'University']);
      expect(value(await store.load(a.id)).folder).toBe('College');
      expect(value(await store.load(b.id)).folder).toBe('College/Sem 3');
      expect(value(await store.load(c.id)).folder).toBe('University');
      expect((await store.renameFolder('College', 'College/Inner')).ok).toBe(false);
    });

    it('removes a folder without deleting any note', async () => {
      const a = value(await store.create({ title: 'A', folder: 'Uni' }));
      const b = value(await store.create({ title: 'B', folder: 'Uni/Sem 3' }));
      expect(value(await store.removeFolder('Uni'))).toEqual(['Sem 3']);
      expect(value(await store.load(a.id)).folder).toBeUndefined();
      expect(value(await store.load(b.id)).folder).toBe('Sem 3');
      expect(value(await store.list())).toHaveLength(2);
    });

    it('carries pages along: a folder of pages shows, and renaming or removing it refiles them', async () => {
      const fs = new NodeVaultFs(root);
      const pages = new PageStore(fs, () => clock);
      store.linkFolders(pages);
      const page = value(await pages.create({ title: 'Plan' }));
      value(await pages.setFolder(page.id, 'Projects/Paroh'));
      expect(value(await store.folders())).toEqual(['Projects', 'Projects/Paroh']);
      value(await store.renameFolder('Projects', 'Work'));
      expect(value(await pages.load(page.id)).folder).toBe('Work/Paroh');
      value(await store.removeFolder('Work/Paroh'));
      expect(value(await pages.load(page.id)).folder).toBe('Work');
    });
  });

  it('creates a note as Markdown with readable frontmatter', async () => {
    const note = value(await store.create({ title: 'Plan for Friday', tags: ['#Paroh', 'review', 'paroh'], blocks: [newBlock('todo', 'Book the lab')] }));
    expect(note.id).toMatch(/^2026-12-12-164105-[a-z0-9]{4}$/);
    expect(note.tags).toEqual(['paroh', 'review']);
    const file = await readFile(join(root, 'notes', `${note.id}.md`), 'utf8');
    expect(file).toContain('kind: note');
    expect(file).toContain('title: Plan for Friday');
    expect(file.trimEnd().endsWith('- [ ] Book the lab')).toBe(true);
  });

  it('keeps the original dictation and history beside the Markdown, not in it', async () => {
    const said = [newBlock('p', 'um so finish the demo')];
    const note = value(await store.create({ blocks: said, original: said, spokenSeconds: 12.4 }));
    const cleaned: Note = {
      ...note,
      blocks: [newBlock('p', 'Finish the demo.', { ai: true })],
      history: [{ at: clock.toISOString(), label: 'Before clean up', title: '', blocks: said }],
    };
    value(await store.save(cleaned));
    const loaded = value(await store.load(note.id));
    expect(loaded.spokenSeconds).toBe(12);
    expect(shape(loaded.original)).toEqual(shape(said));
    expect(loaded.history[0].label).toBe('Before clean up');
    expect(shape(loaded.blocks)).toEqual([{ type: 'p', text: 'Finish the demo.', ai: true }]);
    expect(await readFile(join(root, 'notes', `${note.id}.md`), 'utf8')).not.toContain('um so');
    expect(await readFile(join(root, '.paroh', 'notes', `${note.id}.json`), 'utf8')).toContain('um so');
  });

  it('lists notes newest first with their text for search', async () => {
    const a = value(await store.create({ blocks: [newBlock('p', 'first')] }));
    clock = new Date('2026-12-12T17:00:00');
    const b = value(await store.create({ blocks: [newBlock('ul', 'second')] }));
    clock = new Date('2026-12-12T18:00:00');
    value(await store.save({ ...a, pinned: true }));
    const list = value(await store.list());
    expect(list.map((n) => n.id)).toEqual([a.id, b.id]);
    expect(list[0]).toMatchObject({ pinned: true, text: 'first', words: 1 });
    expect(list[1].text).toBe('• second');
  });

  it('refuses to save a note that was deleted', async () => {
    const note = value(await store.create());
    value(await store.remove(note.id));
    const r = await store.save(note);
    expect(r.ok).toBe(false);
    expect(value(await store.list())).toEqual([]);
  });

  it('rejects ids that could leave the notes folder and malformed notes', async () => {
    expect((await store.load('../secrets')).ok).toBe(false);
    const note = value(await store.create());
    const broken = { ...note, blocks: [{ id: 'x', type: 'script', text: 'hi' }] } as unknown as Note;
    expect((await store.save(broken)).ok).toBe(false);
  });

  it('keeps at most twenty earlier versions', async () => {
    const note = value(await store.create());
    const history = Array.from({ length: 30 }, (_, i) => ({ at: clock.toISOString(), label: `v${i}`, title: '', blocks: [] }));
    value(await store.save({ ...note, history }));
    expect(value(await store.load(note.id)).history).toHaveLength(20);
  });

  it('opens a note someone wrote by hand without frontmatter', async () => {
    const { mkdir } = await import('node:fs/promises');
    await mkdir(join(root, 'notes'), { recursive: true });
    await writeFile(join(root, 'notes', 'by-hand.md'), '- [ ] call the lab\n\nthen rest\n');
    const note = value(await store.load('by-hand'));
    expect(shape(note.blocks)).toEqual([
      { type: 'todo', text: 'call the lab', checked: false },
      { type: 'p', text: 'then rest' },
    ]);
    expect(value(await store.list()).map((n) => n.id)).toEqual(['by-hand']);
  });

  it('round-trips through serialize and parse', () => {
    const note: Note = {
      schema_version: 1,
      id: 'abc',
      title: 'Title: with a colon',
      blocks: [newBlock('p', 'hello')],
      tags: ['a b'],
      pinned: true,
      archived: false,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T11:00:00.000Z',
      spokenSeconds: 3,
      original: [],
      history: [],
    };
    const back = parseNote('abc', serializeNote(note));
    expect({ ...back, blocks: shape(back.blocks) }).toEqual({ ...note, blocks: shape(note.blocks) });
  });
});

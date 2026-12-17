import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntryService } from '../../../src/main/EntryService';
import { BoardStore } from '../../../src/main/stores/BoardStore';
import { DemoStore, DEMO_FOLDER } from '../../../src/main/stores/DemoStore';
import { HabitStore } from '../../../src/main/stores/HabitStore';
import { NoteStore } from '../../../src/main/stores/NoteStore';
import { PageStore } from '../../../src/main/stores/PageStore';
import { TaskStore } from '../../../src/main/stores/TaskStore';
import type { Result } from '../../../src/shared/types/Result';

let root: string;
let service: EntryService;

const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'paroh-demo-'));
  service = await EntryService.open(root);
});
afterEach(async () => {
  service.close();
  await rm(root, { recursive: true, force: true });
});

function stores() {
  const fs = service.fs;
  const s = { fs, pages: new PageStore(fs), notes: new NoteStore(fs), tasks: new TaskStore(fs), habits: new HabitStore(service), boards: new BoardStore(fs) };
  return { ...s, demo: new DemoStore(s) };
}

describe('DemoStore', () => {
  it('adds the demo to an empty vault, once', async () => {
    const s = stores();
    expect(value(await s.demo.seedIfNew()).on).toBe(true);
    const pages = value(await s.pages.list());
    expect(pages.map((p) => p.title).sort()).toEqual(['Weekly review', 'Welcome to Paroh']);
    expect(pages.find((p) => p.title === 'Weekly review')?.parent).toBe(pages.find((p) => p.title === 'Welcome to Paroh')?.id);
    const notes = value(await s.notes.list());
    expect(notes).toHaveLength(1);
    expect(notes[0].folder).toBe(DEMO_FOLDER);
    expect(value(await s.tasks.list())).toHaveLength(3);
    expect(value(await s.habits.list()).map((h) => h.name)).toEqual(['Drink a glass of water']);
    const board = value(await s.boards.list())[0];
    expect(board.title).toBe('Paroh demo board');
    expect(board.itemCount).toBeGreaterThan(10);
    // Opening the vault again adds nothing more.
    expect(value(await stores().demo.seedIfNew()).on).toBe(true);
    expect(value(await s.pages.list())).toHaveLength(2);
  });

  it('leaves a vault with writing in it alone', async () => {
    const s = stores();
    value(await s.tasks.create({ text: 'My own task' }));
    expect(value(await s.demo.seedIfNew()).on).toBe(false);
    expect(value(await s.pages.list())).toHaveLength(0);
    expect(value(await s.tasks.list())).toHaveLength(1);
  });

  it('removes only what it added, and keeps a demo note you edited', async () => {
    const s = stores();
    value(await s.tasks.create({ text: 'My own task' }));
    value(await s.demo.setOn(true));
    const note = value(await s.notes.load(value(await s.notes.list())[0].id));
    await new Promise((r) => setTimeout(r, 2100));
    value(await s.notes.save({ ...note, title: 'My lecture notes' }));

    const off = value(await s.demo.setOn(false));
    expect(off).toEqual({ on: false, kept: 1 });
    expect(value(await s.tasks.list()).map((t) => t.text)).toEqual(['My own task']);
    expect(value(await s.pages.list()).every((p) => p.trashedAt)).toBe(true);
    expect(value(await s.notes.list()).map((n) => n.title)).toEqual(['My lecture notes']);
    expect(value(await s.habits.list()).every((h) => h.archived)).toBe(true);
    expect(value(await s.boards.list())).toHaveLength(0);
    expect(JSON.parse(await readFile(join(root, '.paroh/demo.json'), 'utf8')).on).toBe(false);

    // Back on: the same habit returns rather than a second one.
    value(await s.demo.setOn(true));
    const habits = value(await s.habits.list());
    expect(habits).toHaveLength(1);
    expect(habits[0].archived).toBeFalsy();
  });
});

import { mkdtemp, readdir, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanTree, LocalAiHub } from '../../../src/main/ai/LocalAiHub';
import { embedPrefix, MeaningIndex, passages, type MeaningSource } from '../../../src/main/ai/MeaningIndex';
import { ndjson, OllamaClient, pickModel } from '../../../src/main/ai/OllamaClient';
import { plainText, vaultSources } from '../../../src/main/ai/vaultSources';
import type { AiFeatureId } from '../../../src/shared/aiFeatures';
import type { AskEvent } from '../../../src/shared/localAi';
import { server } from '../../../tools/fake-ollama.mjs';

let base = '';
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const source = (key: string, title: string, text: string, stamp = '1'): MeaningSource => {
  const [kind, id] = key.split(':') as ['entry' | 'note' | 'page', string];
  return { key, kind, id, title, when: kind === 'entry' ? id : '2026-12-10T10:00:00Z', stamp, text: async () => text };
};

describe('Ollama client', () => {
  it('streams chat replies piece by piece and embeds many texts at once', async () => {
    const client = new OllamaClient(fetch, base);
    const pieces: string[] = [];
    const r = await client.chatStream({ model: 'qwen3.5:4b', messages: [{ role: 'user', content: 'hi' }], onToken: (t) => pieces.push(t) });
    expect(r.ok && r.value).toBe('Hello from the stand-in model.');
    expect(pieces.length).toBeGreaterThan(2);
    const e = await client.embed('nomic-embed-text:latest', ['a b c', 'd e f']);
    expect(e.ok && e.value.length).toBe(2);
    const bad = await client.embed('qwen3.5:4b', ['x']);
    expect(bad.ok).toBe(false);
    const fim = await client.generate({ model: 'qwen2.5-coder:1.5b', prompt: 'function add(a, b) {\n', suffix: '\n}' });
    expect(fim.ok && fim.value).toContain('return a + b');
  });

  it('reads newline-delimited JSON even when lines arrive split', async () => {
    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('{"a":1}\n{"b"'));
        c.enqueue(enc.encode(':2}\nnot json\n{"c":3}'));
        c.close();
      },
    });
    const got: unknown[] = [];
    for await (const x of ndjson(stream)) got.push(x);
    expect(got).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
  });

  it('picks a model for each job from what is installed', () => {
    const models = [
      { name: 'qwen3.5:4b', embedding: false, coder: false },
      { name: 'nomic-embed-text:latest', embedding: true, coder: false },
      { name: 'qwen2.5-coder:7b', embedding: false, coder: true },
      { name: 'qwen2.5-coder:1.5b', embedding: false, coder: true },
    ];
    expect(pickModel(models, 'chat')).toBe('qwen3.5:4b');
    expect(pickModel(models, 'embed')).toBe('nomic-embed-text:latest');
    expect(pickModel(models, 'quick')).toBe('qwen2.5-coder:1.5b');
    expect(pickModel(models, 'code')).toBe('qwen2.5-coder:7b');
    expect(pickModel(models, 'code', 'qwen3.5:4b')).toBe('qwen3.5:4b');
    expect(pickModel([models[0]], 'embed')).toBeNull();
    expect(pickModel([models[0]], 'code')).toBe('qwen3.5:4b');
  });
});

describe('meaning index', () => {
  let dir = '';
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'paroh-meaning-'));
  });

  it('splits text into passages on paragraph and sentence lines', () => {
    expect(passages('One.\n\nTwo.')).toEqual(['One. Two.']);
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
    const parts = passages(long, 200);
    expect(parts.length).toBeGreaterThan(4);
    expect(parts.every((p) => p.length <= 280)).toBe(true);
    expect(embedPrefix('nomic-embed-text:latest', 'query')).toBe('search_query: ');
  });

  it('reads only what changed, finds passages by meaning, and forgets on request', async () => {
    const client = new OllamaClient(fetch, base);
    const embedded: string[] = [];
    const counting = new OllamaClient(async (url, init) => {
      if (String(url).endsWith('/api/embed')) embedded.push(...(JSON.parse(String(init?.body)).input as string[]));
      return fetch(url, init);
    }, base);
    const index = new MeaningIndex({ root: () => dir, client: counting });
    let list = [
      source('entry:2026-12-10', 'Thursday', 'We decided the semester project will be offline first, with a demo on Friday.'),
      source('note:n1', 'Groceries', 'Milk, eggs, coffee beans and bread.'),
      source('page:p1', 'Slides', 'The slides for the semester project are still to do.'),
    ];
    expect((await index.refresh('nomic-embed-text:latest', async () => list)).ok).toBe(true);
    expect(embedded.length).toBe(3);
    const hits = await index.search('nomic-embed-text:latest', 'semester project demo offline', 2);
    expect(hits.ok && hits.value.map((h) => h.id)).toEqual(['2026-12-10', 'p1']);

    // A changed note and a removed page: only the note is read again.
    embedded.length = 0;
    list = [list[0], source('note:n1', 'Groceries', 'Milk, eggs, coffee beans, bread and rice.', '2')];
    await index.refresh('nomic-embed-text:latest', async () => list);
    expect(embedded).toHaveLength(1);
    expect(embedded[0]).toContain('rice');

    // A fresh index object reads the saved files and needs no new embeddings.
    embedded.length = 0;
    const again = new MeaningIndex({ root: () => dir, client: counting });
    await again.refresh('nomic-embed-text:latest', async () => list);
    expect(embedded).toHaveLength(0);
    const found = await again.search('nomic-embed-text:latest', 'coffee rice', 1);
    expect(found.ok && found.value[0].id).toBe('n1');
    expect(again.status('nomic-embed-text:latest').passages).toBe(2);

    expect((await again.forget()).ok).toBe(true);
    await expect(readdir(dir)).rejects.toThrow();
    void client;
  });

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });
});

describe('Ask Paroh', () => {
  const make = async (on: AiFeatureId[] = ['ask-notes', 'code-help', 'board-ai']) => {
    const dir = await mkdtemp(join(tmpdir(), 'paroh-ask-'));
    const client = new OllamaClient(fetch, base);
    const events: AskEvent[] = [];
    const sources = async () => [
      source('entry:2026-12-10', 'Thursday', 'We decided the semester project will be offline first, with a demo on Friday.'),
      source('page:p1', 'Semester project', 'The slides for the semester project demo are still to do.'),
      source('note:n2', 'Groceries', 'Milk, eggs and bread.'),
    ];
    const hub = new LocalAiHub({
      client,
      index: new MeaningIndex({ root: () => dir, client }),
      sources,
      enabled: async (id) => on.includes(id),
      picked: async () => ({}),
      setPicked: async () => {},
      send: (e) => events.push(e),
      now: () => new Date('2026-12-13T12:00:00'),
    });
    const finished = (askId: string) =>
      new Promise<AskEvent[]>((resolve) => {
        const t = setInterval(() => {
          const mine = events.filter((e) => e.askId === askId);
          if (mine.some((e) => e.type === 'done' || e.type === 'error')) {
            clearInterval(t);
            resolve(mine);
          }
        }, 10);
      });
    return { hub, finished };
  };

  it('answers from the passages that match, citing them, as a stream', async () => {
    const { hub, finished } = await make();
    const id = await hub.ask('What did I decide about the semester project demo?');
    expect(id.ok).toBe(true);
    if (!id.ok) return;
    const events = await finished(id.value);
    const sources = events.find((e) => e.type === 'sources');
    // Both passages about the project come back, numbered; the shopping list doesn't.
    expect(sources?.type === 'sources' && sources.sources.map((s) => s.title).sort()).toEqual(['Semester project', 'Thursday']);
    expect(sources?.type === 'sources' && sources.sources.map((s) => s.n)).toEqual([1, 2]);
    const text = events.flatMap((e) => (e.type === 'token' ? [e.text] : [])).join('');
    expect(text).toContain('[1]');
    expect(events.at(-1)).toMatchObject({ type: 'done', model: 'qwen3.5:4b' });
  });

  it('sums up the last seven days, and refuses everything when its switch is off', async () => {
    const { hub, finished } = await make();
    const id = await hub.summariseWeek();
    if (!id.ok) throw new Error(id.error);
    const events = await finished(id.value);
    expect(events.find((e) => e.type === 'sources')).toBeTruthy();
    expect(events.some((e) => e.type === 'token' && e.text.includes('week'))).toBe(true);

    const off = (await make([])).hub;
    expect(await off.ask('anything')).toMatchObject({ ok: false, error: expect.stringMatching(/Settings/) });
    expect(await off.search('anything')).toMatchObject({ ok: false });
    expect(await off.fixCode('x', 'js')).toMatchObject({ ok: false });
    expect(await off.mindMap('x')).toMatchObject({ ok: false });
    expect((await off.indexStatus()).state).toBe('off');
  });

  it('fixes and completes code with the coder models, and turns an idea into a mind map', async () => {
    const { hub } = await make();
    const fix = await hub.fixCode('function add(a, b) {\n  return a - b;\n}', 'javascript');
    expect(fix.ok && fix.value.code).toContain('a + b');
    expect(fix.ok && fix.value.model).toBe('qwen2.5-coder:7b');
    const next = await hub.suggestCode('function add(a, b) {\n', '\n}', 'javascript');
    expect(next.ok && next.value).toBe('  return a + b;');
    const tree = await hub.mindMap('Launch Paroh 2');
    expect(tree.ok && tree.value.children.length).toBe(4);
    expect(await hub.ask('x'.repeat(2001))).toMatchObject({ ok: false });
  });

  it('keeps a model’s mind map to the promised shape', () => {
    const t = cleanTree({ title: '  1. A very long title that goes on and on forever ', children: [{ title: '- One', children: ['a', { title: 'b' }, 3] }, { title: '' }, ...Array(9).fill({ title: 'More' })] }, 'idea');
    expect(t.title.split(' ').length).toBeLessThanOrEqual(8);
    expect(t.children[0]).toEqual({ title: 'One', children: [{ title: 'a' }, { title: 'b' }] });
    expect(t.children.length).toBe(6);
  });
});

describe('vault sources', () => {
  it('turns Markdown into the words, and lists entries, notes and pages but not trash or templates', async () => {
    expect(plainText('# Title\n\nSee [[Semester project|the plan]] and [docs](https://x.y).\n\n- [x] done\n![pic](media/a.png)')).toBe('Title\n\nSee the plan and docs.\n\ndone');
    const list = vaultSources(() => ({
      entries: { list: () => ({ ok: true, value: [{ date: '2026-12-10', title: 'Thu' }] }), mtimes: () => new Map([['2026-12-10', 5]]), load: async () => ({ ok: true, value: { title: 'Thu', body: '**Bold** day' } }) },
      notes: { list: async () => ({ ok: true, value: [{ id: 'n1', title: '', text: 'note', archived: false, updatedAt: 'u1' }, { id: 'n2', title: 'Old', text: 'x', archived: true, updatedAt: 'u2' }] }) },
      pages: {
        list: async () => ({
          ok: true,
          value: [
            { id: 'p1', title: 'Plan', trashedAt: null, template: false, updatedAt: 'u3' },
            { id: 'p2', title: 'Gone', trashedAt: 'x', template: false, updatedAt: 'u4' },
            { id: 'p3', title: 'Tpl', trashedAt: null, template: true, updatedAt: 'u5' },
          ],
        }),
        load: async () => ({ ok: true, value: { title: 'Plan', body: '> [!tip]\n> Keep it small' } }),
      },
    }));
    const sources = await list();
    expect(sources.map((s) => s.key)).toEqual(['entry:2026-12-10', 'note:n1', 'page:p1']);
    expect(await sources[0].text()).toBe('Thu\n\nBold day');
    expect(sources[1].title).toBe('Untitled note');
    expect(await sources[2].text()).toContain('Keep it small');
  });
});

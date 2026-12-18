import { describe, expect, it } from 'vitest';
import { LocalAiService } from '../../../src/main/ai/LocalAiService';
import { OllamaClient, ollamaBaseUrl, parseJsonReply, pickChatModel } from '../../../src/main/ai/OllamaClient';
import { buildPrompt, readReply } from '../../../src/main/ai/notepadTools';
import type { NoteToolInput } from '../../../src/shared/noteTools';

const TAGS = {
  models: [
    { name: 'qwen2.5-coder:7b', details: { family: 'qwen2' } },
    { name: 'nomic-embed-text:latest', details: { family: 'nomic-bert' } },
    { name: 'qwen3.5:4b', details: { family: 'qwen35' } },
    { name: 'qwen2.5-coder:1.5b', details: { family: 'qwen2' } },
  ],
};

type Call = { url: string; body?: Record<string, unknown> };
function fakeOllama(reply: (body: Record<string, unknown>, n: number) => { status?: number; json?: unknown; text?: string }) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/tags')) {
      calls.push({ url });
      return new Response(JSON.stringify(TAGS), { status: 200 });
    }
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url, body });
    const r = reply(body, calls.filter((c) => c.body).length);
    return new Response(r.text ?? JSON.stringify({ message: { content: JSON.stringify(r.json) } }), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { calls, client: new OllamaClient(fetchImpl, 'http://127.0.0.1:11434') };
}

const note: NoteToolInput = {
  title: '',
  blocks: [
    { type: 'p', text: 'um so finish the demo before the review' },
    { type: 'ol', text: 'test the deb' },
  ],
};

describe('Ollama on this computer', () => {
  it('only ever talks to loopback', () => {
    expect(ollamaBaseUrl({})).toBe('http://127.0.0.1:11434');
    expect(ollamaBaseUrl({ OLLAMA_HOST: '127.0.0.1:9999' })).toBe('http://127.0.0.1:9999');
    expect(ollamaBaseUrl({ OLLAMA_HOST: 'http://localhost' })).toBe('http://localhost:11434');
    expect(ollamaBaseUrl({ OLLAMA_HOST: 'http://example.com:11434' })).toBe('http://127.0.0.1:11434');
    expect(ollamaBaseUrl({ OLLAMA_HOST: '0.0.0.0' })).toBe('http://127.0.0.1:11434');
  });

  it('picks qwen3.5:4b for writing, never the embedding model, and honours a choice', async () => {
    const { client } = fakeOllama(() => ({ json: {} }));
    const models = await client.models();
    expect(models.ok && models.value.find((m) => m.name.startsWith('nomic'))?.embedding).toBe(true);
    if (!models.ok) throw new Error(models.error);
    expect(pickChatModel(models.value)).toBe('qwen3.5:4b');
    expect(pickChatModel(models.value, 'qwen2.5-coder:7b')).toBe('qwen2.5-coder:7b');
    expect(pickChatModel(models.value, 'nomic-embed-text:latest')).toBe('qwen3.5:4b');
    expect(pickChatModel([])).toBeNull();
  });

  it('says plainly when Ollama is not running', async () => {
    const client = new OllamaClient((async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch);
    const r = await client.models();
    expect(r.ok ? '' : r.error).toMatch(/not running/);
  });

  it('reads JSON even when a small model wraps it in a fence', () => {
    expect(parseJsonReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonReply('Sure! {"a":2} hope that helps')).toEqual({ a: 2 });
    expect(parseJsonReply('nope')).toBeNull();
  });

  it('asks without thinking and with a schema, and steps down for older Ollama', async () => {
    const { calls, client } = fakeOllama((body, n) => (n === 1 ? { status: 400, text: '{"error":"unknown field think"}' } : { json: { blocks: [{ type: 'p', text: 'Finish the demo before the review.' }] }, ...body }));
    const r = await client.chatJson<{ blocks: unknown[] }>({ model: 'qwen3.5:4b', system: 's', prompt: 'p', schema: { type: 'object' } });
    expect(r.ok).toBe(true);
    const chats = calls.filter((c) => c.body);
    expect(chats[0].body).toMatchObject({ think: false, stream: false, format: { type: 'object' } });
    expect(chats[1].body).not.toHaveProperty('think');
  });

  it('explains a missing model', async () => {
    const { client } = fakeOllama(() => ({ status: 404, text: '{"error":"model \\"x\\" not found, try pulling it first"}' }));
    const r = await client.chatJson({ model: 'x', system: 's', prompt: 'p', schema: {} });
    expect(r.ok ? '' : r.error).toMatch(/ollama pull x/);
  });
});

describe('Notepad tools', () => {
  it('builds prompts that carry only the note', () => {
    const p = buildPrompt('cleanup', note);
    expect(p.prompt).toContain('um so finish the demo');
    expect(p.temperature).toBeLessThan(0.3);
    expect(buildPrompt('tone', note, 'professional').prompt).toContain('professional');
    expect(buildPrompt('actions', note).prompt).toContain('2. test the deb'.replace('2', '1'));
  });

  it('asks for a story polish that keeps the facts and the first person', () => {
    const p = buildPrompt('polish', note, 'story');
    expect(p.prompt).toMatch(/first person/i);
    expect(p.prompt).toMatch(/never add new events/i);
    expect(p.prompt).toContain('finish the demo');
    expect(buildPrompt('polish', note, 'tidy').temperature).toBeLessThan(buildPrompt('polish', note, 'poetic').temperature!);
    const r = readReply('polish', { blocks: [{ type: 'p', text: 'I finished the demo before the review.' }] }, 'm');
    expect(r.ok).toBe(true);
  });

  it('marks rewritten text as AI and refuses empty replies', () => {
    const r = readReply('cleanup', { blocks: [{ type: 'p', text: 'Finish the demo.' }, { type: 'ol', text: '' }] }, 'qwen3.5:4b');
    expect(r.ok && r.value.kind === 'blocks' && r.value.blocks.map((b) => [b.type, b.text, b.ai])).toEqual([['p', 'Finish the demo.', true]]);
    expect(readReply('cleanup', { blocks: [] }, 'm').ok).toBe(false);
  });

  it('cleans list markers and duplicates out of items, and tidies titles and tags', () => {
    const items = readReply('actions', { items: ['- Book the lab, Friday', '1. Book the lab, Friday', { text: '[ ] Make slides' }] }, 'm');
    expect(items.ok && items.value.kind === 'items' && items.value.items).toEqual(['Book the lab, Friday', 'Make slides']);
    const t = readReply('title', { titles: ['"Plan for Friday"'], tags: ['#Paroh', 'paroh', 'Review'] }, 'm');
    expect(t.ok && t.value.kind === 'title' && [t.value.titles, t.value.tags]).toEqual([['Plan for Friday'], ['paroh', 'review']]);
  });

  it('runs only with its switch on', async () => {
    const { client } = fakeOllama(() => ({ json: { summary: 'Finish the demo.', points: ['demo'] } }));
    let on = false;
    const service = new LocalAiService(client, async () => on);
    expect((await service.run('summary', note)).ok).toBe(false);
    on = true;
    const r = await service.run('summary', note);
    expect(r.ok && r.value.kind === 'summary' && r.value.model).toBe('qwen3.5:4b');
    expect((await service.run('summary', { title: '', blocks: [] })).ok).toBe(false);
    expect((await service.run('nope' as never, note)).ok).toBe(false);
  });

  it('reports what Ollama has for the panel', async () => {
    const { client } = fakeOllama(() => ({ json: {} }));
    const s = await new LocalAiService(client, async () => true).status();
    expect(s).toMatchObject({ enabled: true, reachable: true, model: 'qwen3.5:4b' });
    expect(s.models).not.toContain('nomic-embed-text:latest');
  });
});

#!/usr/bin/env node
/* global process, setTimeout, console */
// A stand-in for Ollama, for end-to-end checks on machines without models. It speaks the parts of
// Ollama's API that Paroh uses (/api/tags, /api/embed, /api/chat with and without streaming,
// /api/generate) and answers in a predictable way. Embeddings are word counts hashed into 64 numbers,
// so texts that share words come out close together, which is enough to check search by meaning.
//
//   node tools/fake-ollama.mjs [port]      (then run Paroh with OLLAMA_HOST=127.0.0.1:<port>)

import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 11999);
const MODELS = [
  { name: 'qwen3.5:4b', details: { family: 'qwen3' } },
  { name: 'nomic-embed-text:latest', details: { family: 'nomic-bert', families: ['nomic-bert'] } },
  { name: 'qwen2.5-coder:1.5b', details: { family: 'qwen2' } },
  { name: 'qwen2.5-coder:7b', details: { family: 'qwen2' } },
];

export function embed(text) {
  const v = new Array(64).fill(0);
  const words = String(text)
    .toLowerCase()
    .replace(/^search_(document|query): /, '')
    .match(/[a-z0-9]{3,}/g) ?? [];
  for (const w of words) {
    let h = 2166136261;
    for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    v[Math.abs(h) % 64] += 1;
  }
  return v;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function reply(messages, schema) {
  const system = messages.find((m) => m.role === 'system')?.content ?? '';
  const user = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  if (schema && /mind map/i.test(system))
    return JSON.stringify({ title: user.slice(0, 40), children: ['Why it matters', 'First steps', 'Risks', 'People'].map((t, i) => ({ title: t, children: i < 2 ? [{ title: `${t} detail` }] : [] })) });
  if (schema && /Fix bugs/i.test(system)) return JSON.stringify({ code: (/```\n([\s\S]*)\n```/.exec(user)?.[1] ?? '').replace('a - b', 'a + b'), changes: ['Added the numbers instead of subtracting them'] });
  if (/summarise the user’s last seven days/i.test(system)) return 'A steady week: you settled the plan and kept writing every day [1].\n- Picked offline-first [1]\n- Still to do: the slides [2]';
  if (/explain code/i.test(system)) return 'It adds two numbers and returns the result.\n- `add` takes `a` and `b`.\n- Nothing checks that they are numbers.';
  if (/Passages from my notes/.test(user)) return 'You decided to build it offline-first and demo it on Friday [1]. The slides are still open [2].';
  return 'Hello from the stand-in model.';
}

const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const data = body ? JSON.parse(body) : {};
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(obj));
  };
  if (req.url === '/api/tags') return json(200, { models: MODELS.map((m) => ({ ...m, model: m.name })) });
  if (req.url === '/api/embed') {
    if (!/embed/.test(data.model)) return json(400, { error: `"${data.model}" does not support embeddings` });
    return json(200, { model: data.model, embeddings: (Array.isArray(data.input) ? data.input : [data.input]).map(embed) });
  }
  if (req.url === '/api/generate') {
    if (data.suffix !== undefined && !/coder/.test(data.model)) return json(400, { error: `registry.ollama.ai/library/${data.model} does not support insert` });
    return json(200, { model: data.model, response: '  return a + b;\n', done: true });
  }
  if (req.url === '/api/chat') {
    const text = reply(data.messages ?? [], data.format && data.format !== 'json' ? data.format : data.format === 'json' ? {} : null);
    if (!data.stream) return json(200, { model: data.model, message: { role: 'assistant', content: text }, done: true });
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    for (const piece of text.match(/\S+\s*/g) ?? []) {
      res.write(`${JSON.stringify({ model: data.model, message: { role: 'assistant', content: piece }, done: false })}\n`);
      await sleep(15);
    }
    res.end(`${JSON.stringify({ model: data.model, message: { role: 'assistant', content: '' }, done: true })}\n`);
    return;
  }
  json(404, { error: 'not found' });
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  server.listen(port, '127.0.0.1', () => console.log(`fake Ollama on 127.0.0.1:${port}`));
}
export { server };

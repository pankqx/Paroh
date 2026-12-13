import type { ModelRole } from '../../shared/localAi';
import { err, ok, type Result } from '../../shared/types/Result';

/**
 * Talks to Ollama on this computer. Only loopback addresses are ever used, so whatever a note says
 * never leaves the machine, even if `OLLAMA_HOST` points somewhere else.
 */
export const DEFAULT_OLLAMA = 'http://127.0.0.1:11434';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function ollamaBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.OLLAMA_HOST?.trim();
  if (!raw) return DEFAULT_OLLAMA;
  try {
    const url = new URL(raw.includes('://') ? raw : `http://${raw}`);
    if (!LOOPBACK.has(url.hostname)) return DEFAULT_OLLAMA;
    return `http://${url.hostname}:${url.port || '11434'}`;
  } catch {
    return DEFAULT_OLLAMA;
  }
}

export interface OllamaModel {
  name: string;
  /** Embedding models can't chat. */
  embedding: boolean;
  coder: boolean;
}

export interface ChatJsonRequest {
  model: string;
  system: string;
  prompt: string;
  /** A JSON schema for the reply; Ollama keeps the model inside it. */
  schema: object;
  temperature?: number;
  signal?: AbortSignal;
}

export class OllamaClient {
  constructor(
    private fetchImpl: typeof fetch = fetch,
    private base: string = ollamaBaseUrl(),
    private timeoutMs = 180_000,
  ) {}

  /** The models `ollama list` shows, or why Ollama could not be reached. */
  async models(): Promise<Result<OllamaModel[]>> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}/api/tags`, { signal: AbortSignal.timeout(4000) });
    } catch {
      return err('Ollama is not running on this computer. Start it with “ollama serve”, or open the Ollama app.');
    }
    if (!res.ok) return err(`Ollama answered with an error (${res.status}).`);
    const data = (await res.json().catch(() => ({}))) as { models?: { name?: string; model?: string; details?: { family?: string; families?: string[] } }[] };
    const models = (data.models ?? [])
      .map((m) => {
        const name = m.name ?? m.model ?? '';
        const families = [m.details?.family ?? '', ...(m.details?.families ?? [])].join(' ');
        return { name, embedding: /embed|bert/i.test(`${name} ${families}`), coder: /coder|code/i.test(name) };
      })
      .filter((m) => m.name);
    return ok(models);
  }

  /** Asks for a JSON reply and parses it. */
  async chatJson<T>(req: ChatJsonRequest): Promise<Result<T>> {
    const signal = req.signal ? AbortSignal.any([req.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    const body = (format: object | 'json', think: boolean) => ({
      model: req.model,
      stream: false,
      format,
      // Thinking models (Qwen 3 and later) would spend a minute reasoning about a comma; these tools don't need it.
      ...(think ? {} : { think: false }),
      options: { temperature: req.temperature ?? 0.3 },
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.prompt },
      ],
    });
    // Older Ollama versions know neither JSON schemas nor `think`; step down instead of failing.
    const attempts: [object | 'json', boolean][] = [
      [req.schema, false],
      [req.schema, true],
      ['json', true],
    ];
    let last = 'Ollama did not answer.';
    for (const [format, think] of attempts) {
      let res: Response;
      try {
        res = await this.fetchImpl(`${this.base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body(format, think)), signal });
      } catch (e) {
        if (req.signal?.aborted) return err('Stopped.');
        if ((e as Error).name === 'TimeoutError') return err('The model took too long. Try a shorter note or a smaller model.');
        return err('Ollama is not running on this computer. Start it with “ollama serve”, or open the Ollama app.');
      }
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: { content?: string } } | null;
        const parsed = parseJsonReply<T>(data?.message?.content ?? '');
        return parsed ? ok(parsed) : err('The model’s reply could not be read. Try again.');
      }
      const message = await res.text().catch(() => '');
      last = describeOllamaError(res.status, message, req.model);
      // Only a request Ollama didn't understand is worth retrying in the older shape.
      if (res.status !== 400 || /not found|pull/i.test(message)) break;
    }
    return err(last);
  }

  /** Vectors for each text, from an embedding model. Falls back to the older one-at-a-time API. */
  async embed(model: string, inputs: string[], signal?: AbortSignal): Promise<Result<number[][]>> {
    const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    const post = (path: string, body: object) => this.fetchImpl(`${this.base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: sig });
    try {
      const res = await post('/api/embed', { model, input: inputs, truncate: true });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { embeddings?: number[][] } | null;
        const out = data?.embeddings;
        return out && out.length === inputs.length && out.every((v) => Array.isArray(v) && v.length > 0) ? ok(out) : err('The embedding model gave an answer Paroh could not read.');
      }
      const message = await res.text().catch(() => '');
      if (res.status !== 404 || /model/i.test(message)) return err(describeOllamaError(res.status, message, model));
      // Ollama before 0.3 only has /api/embeddings, one text at a time.
      const out: number[][] = [];
      for (const prompt of inputs) {
        const r = await post('/api/embeddings', { model, prompt });
        if (!r.ok) return err(describeOllamaError(r.status, await r.text().catch(() => ''), model));
        const d = (await r.json().catch(() => null)) as { embedding?: number[] } | null;
        if (!d?.embedding?.length) return err('The embedding model gave an answer Paroh could not read.');
        out.push(d.embedding);
      }
      return ok(out);
    } catch (e) {
      return err(this.failure(e, signal));
    }
  }

  /** A chat reply streamed piece by piece; resolves with the whole text. */
  async chatStream(req: ChatStreamRequest): Promise<Result<string>> {
    const signal = req.signal ? AbortSignal.any([req.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    const body = (think: boolean) => JSON.stringify({ model: req.model, stream: true, ...(think ? {} : { think: false }), options: { temperature: req.temperature ?? 0.3 }, messages: req.messages });
    try {
      let res = await this.fetchImpl(`${this.base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body(false), signal });
      if (res.status === 400) {
        const message = await res.text().catch(() => '');
        if (/not found|pull/i.test(message)) return err(describeOllamaError(400, message, req.model));
        // Older Ollama doesn't know `think`.
        res = await this.fetchImpl(`${this.base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body(true), signal });
      }
      if (!res.ok || !res.body) return err(describeOllamaError(res.status, await res.text().catch(() => ''), req.model));
      let text = '';
      for await (const part of ndjson(res.body)) {
        if (typeof part.error === 'string') return err(describeOllamaError(500, JSON.stringify({ error: part.error }), req.model));
        const piece = (part.message as { content?: string } | undefined)?.content ?? '';
        if (piece) {
          text += piece;
          req.onToken(piece);
        }
        if (part.done) break;
      }
      return ok(text);
    } catch (e) {
      return err(this.failure(e, req.signal));
    }
  }

  /** One completion, not a chat. With `suffix`, coder models fill in the gap between prompt and suffix. */
  async generate(req: GenerateRequest): Promise<Result<string>> {
    const signal = req.signal ? AbortSignal.any([req.signal, AbortSignal.timeout(this.timeoutMs)]) : AbortSignal.timeout(this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.base}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: req.model, prompt: req.prompt, ...(req.suffix !== undefined ? { suffix: req.suffix } : {}), stream: false, options: { temperature: req.temperature ?? 0.2, num_predict: req.maxTokens ?? 96, ...(req.stop ? { stop: req.stop } : {}) } }),
        signal,
      });
      if (!res.ok) return err(describeOllamaError(res.status, await res.text().catch(() => ''), req.model));
      const data = (await res.json().catch(() => null)) as { response?: string } | null;
      return ok(data?.response ?? '');
    } catch (e) {
      return err(this.failure(e, req.signal));
    }
  }

  private failure(e: unknown, signal?: AbortSignal): string {
    if (signal?.aborted) return 'Stopped.';
    if ((e as Error).name === 'TimeoutError') return 'The model took too long. Try something shorter or a smaller model.';
    return 'Ollama is not running on this computer. Start it with “ollama serve”, or open the Ollama app.';
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatStreamRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  signal?: AbortSignal;
  /** Called with each piece of the reply as it arrives. */
  onToken: (text: string) => void;
}

export interface GenerateRequest {
  model: string;
  prompt: string;
  /** Text after the cursor: coder models then fill in the middle. */
  suffix?: string;
  maxTokens?: number;
  temperature?: number;
  stop?: string[];
  signal?: AbortSignal;
}

/** Ollama's streaming replies are one JSON object per line; this yields them as they arrive. */
export async function* ndjson(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) {
        try {
          yield JSON.parse(line) as Record<string, unknown>;
        } catch {
          // A broken line is skipped; the next one carries on.
        }
      }
    }
    if (done) break;
  }
  const rest = buffer.trim();
  if (rest) {
    try {
      yield JSON.parse(rest) as Record<string, unknown>;
    } catch {
      // Ignore a trailing fragment.
    }
  }
}

export function describeOllamaError(status: number, body: string, model: string): string {
  if (status === 404 || /not found/i.test(body)) return `The model “${model}” is not installed. Run “ollama pull ${model}”.`;
  if (/memory|out of memory|insufficient/i.test(body)) return 'There is not enough free memory for this model. Close something heavy, or pick a smaller model.';
  const detail = (() => {
    try {
      return (JSON.parse(body) as { error?: string }).error ?? body;
    } catch {
      return body;
    }
  })();
  return `Ollama could not run that (${status}${detail ? `: ${detail.slice(0, 160)}` : ''}).`;
}

/** Small models sometimes wrap JSON in a code fence or add a sentence; take the object out. */
export function parseJsonReply<T>(text: string): T | null {
  const clean = text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim();
  try {
    return JSON.parse(clean) as T;
  } catch {
    const m = /\{[\s\S]*\}/.exec(clean);
    if (!m) return null;
    try {
      return JSON.parse(m[0]) as T;
    } catch {
      return null;
    }
  }
}

/** The model for a job: the one picked if installed, otherwise the best installed fit. */
export function pickModel(models: readonly OllamaModel[], role: ModelRole, wanted?: string | null): string | null {
  if (role === 'chat') return pickChatModel(models, wanted);
  if (role === 'embed') {
    const embed = models.filter((m) => m.embedding);
    if (wanted && embed.some((m) => m.name === wanted)) return wanted;
    return embed.find((m) => /^nomic-embed-text/.test(m.name))?.name ?? embed[0]?.name ?? null;
  }
  const chat = models.filter((m) => !m.embedding);
  if (wanted && chat.some((m) => m.name === wanted)) return wanted;
  const coders = chat.filter((m) => m.coder);
  const size = (m: OllamaModel) => Number(/:(\d+(?:\.\d+)?)b/i.exec(m.name)?.[1] ?? 99);
  // Quick suggestions want the smallest coder; code blocks the biggest. Without a coder, the chat model does both.
  const sorted = [...coders].sort((a, b) => (role === 'quick' ? size(a) - size(b) : size(b) - size(a)));
  return sorted[0]?.name ?? pickChatModel(models);
}

/** The model the Notepad uses by default: a general chat model, preferring the one Paroh was tuned with. */
export function pickChatModel(models: readonly OllamaModel[], wanted?: string | null): string | null {
  const chat = models.filter((m) => !m.embedding);
  if (wanted && chat.some((m) => m.name === wanted)) return wanted;
  const general = chat.filter((m) => !m.coder);
  return (
    general.find((m) => /^qwen3\.5:4b/.test(m.name))?.name ??
    general.find((m) => /^qwen3/.test(m.name))?.name ??
    general[0]?.name ??
    chat[0]?.name ??
    null
  );
}

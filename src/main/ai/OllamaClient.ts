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

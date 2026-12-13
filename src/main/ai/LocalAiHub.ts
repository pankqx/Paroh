import { randomUUID } from 'node:crypto';
import type { AiFeatureId } from '../../shared/aiFeatures';
import { AI_LIMITS, MODEL_ROLES, type AskEvent, type AskTurn, type CodeFix, type IndexStatus, type MeaningHit, type MindTree, type ModelRole, type ModelsView, type SourceRef } from '../../shared/localAi';
import { err, ok, type Result } from '../../shared/types/Result';
import type { MeaningIndex, MeaningSource } from './MeaningIndex';
import { pickModel, type ChatMessage, type OllamaClient } from './OllamaClient';

const KIND_LABEL = { entry: 'Journal', note: 'Notepad', page: 'Pages' } as const;
/** Passages below this similarity rarely answer anything; leaving them out keeps answers honest. */
const MIN_SCORE = 0.3;

interface Deps {
  client: OllamaClient;
  index: MeaningIndex;
  sources: () => Promise<MeaningSource[]>;
  enabled: (id: AiFeatureId) => Promise<boolean>;
  picked: () => Promise<Partial<Record<ModelRole, string>>>;
  setPicked: (role: ModelRole, name: string | null) => Promise<void>;
  /** Sends an event to the window that asked. */
  send: (e: AskEvent) => void;
  now?: () => Date;
}

const SWITCH_OFF: Record<string, string> = {
  'ask-notes': 'Turn on “Ask Paroh and search by meaning” in Settings first.',
  'code-help': 'Turn on “Coder models in code blocks” in Settings first.',
  'board-ai': 'Turn on “AI mind maps on Boards” in Settings first.',
};

/**
 * Everything the local models do beyond the Notepad's tools: Ask Paroh, search by meaning, a summary of the
 * week, help with code blocks and mind maps. Each call checks its switch first, and every model runs in
 * Ollama on this computer.
 */
export class LocalAiHub {
  private running = new Map<string, AbortController>();

  constructor(private d: Deps) {}

  async models(): Promise<ModelsView> {
    const picked = await this.d.picked();
    const r = await this.d.client.models();
    const empty: Record<ModelRole, string | null> = { chat: null, embed: null, quick: null, code: null };
    if (!r.ok) return { reachable: false, error: r.error, installed: [], roles: empty, picked };
    const roles = { ...empty };
    for (const role of MODEL_ROLES) roles[role.id] = pickModel(r.value, role.id, picked[role.id]);
    return { reachable: true, installed: r.value, roles, picked };
  }

  async setModel(role: ModelRole, name: string | null): Promise<Result<void>> {
    await this.d.setPicked(role, name);
    return ok(undefined);
  }

  private async gate(feature: AiFeatureId, role: ModelRole): Promise<Result<string>> {
    if (!(await this.d.enabled(feature))) return err(SWITCH_OFF[feature] ?? 'Turn this on in Settings first.');
    const m = await this.models();
    if (!m.reachable) return err(m.error ?? 'Ollama is not running on this computer.');
    const model = m.roles[role];
    const suggested = MODEL_ROLES.find((r) => r.id === role)!.suggested;
    return model ? ok(model) : err(`Ollama has no model for this yet. Run “ollama pull ${suggested}”.`);
  }

  // ----- Search by meaning -----

  async indexStatus(): Promise<IndexStatus> {
    if (!(await this.d.enabled('ask-notes'))) return { state: 'off', model: null, done: 0, total: 0, passages: 0 };
    const m = await this.models();
    return this.d.index.statusFor(m.roles.embed);
  }

  async refreshIndex(signal?: AbortSignal): Promise<Result<IndexStatus>> {
    const model = await this.gate('ask-notes', 'embed');
    if (!model.ok) return model;
    const r = await this.d.index.refresh(model.value, this.d.sources, signal);
    return r.ok ? ok(this.d.index.status(model.value)) : r;
  }

  async search(query: string, limit = 12): Promise<Result<MeaningHit[]>> {
    const q = String(query ?? '').trim().slice(0, AI_LIMITS.question);
    if (!q) return ok([]);
    const model = await this.gate('ask-notes', 'embed');
    if (!model.ok) return model;
    const fresh = await this.d.index.refresh(model.value, this.d.sources);
    if (!fresh.ok) return fresh;
    return this.d.index.search(model.value, q, Math.min(50, Math.max(1, limit)));
  }

  forgetIndex(): Promise<Result<void>> {
    return this.d.index.forget();
  }

  // ----- Ask and summarise -----

  /** Starts an answer and returns its id at once; the answer arrives as events. */
  async ask(question: string, history: AskTurn[] = []): Promise<Result<string>> {
    const q = String(question ?? '').trim();
    if (!q) return err('Ask something first.');
    if (q.length > AI_LIMITS.question) return err('That question is too long. Keep it under 2,000 characters.');
    const embed = await this.gate('ask-notes', 'embed');
    if (!embed.ok) return embed;
    const chat = await this.gate('ask-notes', 'chat');
    if (!chat.ok) return chat;
    const turns = (Array.isArray(history) ? history : []).slice(-AI_LIMITS.history).filter((t) => t && typeof t.question === 'string' && typeof t.answer === 'string');
    return this.start(async (askId, signal) => {
      const fresh = await this.d.index.refresh(embed.value, this.d.sources, signal);
      if (!fresh.ok) return fresh;
      // The question alone can be vague ("and after that?"), so the last question helps find passages too.
      const probe = turns.length ? `${turns[turns.length - 1].question}\n${q}` : q;
      const hits = await this.d.index.search(embed.value, probe, 6, 2);
      if (!hits.ok) return hits;
      const sources = hits.value.filter((h) => h.score >= MIN_SCORE).map((h, i) => ({ ...strip(h), n: i + 1 }));
      this.d.send({ askId, type: 'sources', sources });
      if (!sources.length) {
        this.d.send({ askId, type: 'token', text: 'I couldn’t find anything about that in your journal, notes or pages.' });
        return ok(chat.value);
      }
      const messages: ChatMessage[] = [
        { role: 'system', content: ASK_SYSTEM },
        ...turns.flatMap((t): ChatMessage[] => [
          { role: 'user', content: t.question.slice(0, AI_LIMITS.question) },
          { role: 'assistant', content: t.answer.slice(0, 4000) },
        ]),
        { role: 'user', content: `Passages from my notes:\n\n${numbered(sources)}\n\nQuestion: ${q}` },
      ];
      const r = await this.d.client.chatStream({ model: chat.value, messages, temperature: 0.2, signal, onToken: (text) => this.d.send({ askId, type: 'token', text }) });
      return r.ok ? ok(chat.value) : r;
    });
  }

  /** A short summary of the last seven days, from what was written in them. */
  async summariseWeek(): Promise<Result<string>> {
    const chat = await this.gate('ask-notes', 'chat');
    if (!chat.ok) return chat;
    const now = this.d.now?.() ?? new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const fromDay = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    return this.start(async (askId, signal) => {
      const all = await this.d.sources();
      const recent = all.filter((s) => s.when && (s.kind === 'entry' ? s.when >= fromDay : new Date(s.when) >= from)).sort((a, b) => (a.when! < b.when! ? -1 : 1));
      const picked: (SourceRef & { n: number })[] = [];
      let budget = 14_000;
      for (const s of recent) {
        if (signal.aborted || budget <= 0) break;
        const text = ((await s.text()) ?? '').trim();
        if (!text) continue;
        const snippet = text.slice(0, Math.min(1500, budget));
        budget -= snippet.length;
        picked.push({ kind: s.kind, id: s.id, title: s.title, when: s.when, snippet, n: picked.length + 1 });
      }
      this.d.send({ askId, type: 'sources', sources: picked.map((p) => ({ ...p, snippet: p.snippet.slice(0, 280) })) });
      if (!picked.length) {
        this.d.send({ askId, type: 'token', text: 'Nothing was written in the last seven days, so there is nothing to sum up yet.' });
        return ok(chat.value);
      }
      const messages: ChatMessage[] = [
        { role: 'system', content: WEEK_SYSTEM },
        { role: 'user', content: `What I wrote this week:\n\n${numbered(picked)}\n\nSummarise my week.` },
      ];
      const r = await this.d.client.chatStream({ model: chat.value, messages, temperature: 0.3, signal, onToken: (text) => this.d.send({ askId, type: 'token', text }) });
      return r.ok ? ok(chat.value) : r;
    });
  }

  // ----- Code -----

  async explainCode(code: string, language: string): Promise<Result<string>> {
    const c = checkCode(code);
    if (!c.ok) return c;
    const model = await this.gate('code-help', 'code');
    if (!model.ok) return model;
    return this.start(async (askId, signal) => {
      const r = await this.d.client.chatStream({
        model: model.value,
        temperature: 0.2,
        signal,
        messages: [
          { role: 'system', content: EXPLAIN_SYSTEM },
          { role: 'user', content: `Language: ${lang(language)}\n\n\`\`\`\n${c.value}\n\`\`\`` },
        ],
        onToken: (text) => this.d.send({ askId, type: 'token', text }),
      });
      return r.ok ? ok(model.value) : r;
    });
  }

  async fixCode(code: string, language: string): Promise<Result<CodeFix>> {
    const c = checkCode(code);
    if (!c.ok) return c;
    const model = await this.gate('code-help', 'code');
    if (!model.ok) return model;
    const r = await this.d.client.chatJson<{ code?: unknown; changes?: unknown }>({
      model: model.value,
      system: FIX_SYSTEM,
      prompt: `Language: ${lang(language)}\n\n\`\`\`\n${c.value}\n\`\`\``,
      schema: { type: 'object', properties: { code: { type: 'string' }, changes: { type: 'array', items: { type: 'string' } } }, required: ['code', 'changes'] },
      temperature: 0.1,
    });
    if (!r.ok) return r;
    const fixed = typeof r.value.code === 'string' ? stripFence(r.value.code) : '';
    if (!fixed.trim()) return err('The model did not send code back. Try again.');
    const changes = Array.isArray(r.value.changes) ? r.value.changes.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, 12) : [];
    return ok({ code: fixed.slice(0, AI_LIMITS.code), changes, model: model.value });
  }

  /** What probably comes next at the cursor: a few lines, filled in between the code before and after. */
  async suggestCode(before: string, after: string, language: string): Promise<Result<string>> {
    if (typeof before !== 'string' || typeof after !== 'string' || before.length + after.length > AI_LIMITS.code) return err('That code block is too long for a suggestion.');
    const model = await this.gate('code-help', 'quick');
    if (!model.ok) return model;
    const r = await this.d.client.generate({ model: model.value, prompt: before.slice(-6000), suffix: after.slice(0, 2000), maxTokens: 96, temperature: 0.2 });
    // Only coder models can fill in the middle; Ollama says the model "does not support insert" otherwise.
    if (!r.ok) return /insert|suffix/i.test(r.error) ? err(`Quick suggestions in ${lang(language)} need a coder model, like qwen2.5-coder:1.5b.`) : r;
    // Keep it short: up to six lines, without trailing blank lines.
    return ok(r.value.replace(/\s+$/, '').split('\n').slice(0, 6).join('\n'));
  }

  // ----- Boards -----

  async mindMap(idea: string): Promise<Result<MindTree>> {
    const text = String(idea ?? '').trim();
    if (!text) return err('Type an idea first.');
    if (text.length > AI_LIMITS.idea) return err('Keep the idea under 500 characters.');
    const model = await this.gate('board-ai', 'chat');
    if (!model.ok) return model;
    const r = await this.d.client.chatJson<MindTree>({
      model: model.value,
      system: MIND_SYSTEM,
      prompt: text,
      schema: {
        type: 'object',
        properties: { title: { type: 'string' }, children: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, children: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } } }, required: ['title'] } } },
        required: ['title', 'children'],
      },
      temperature: 0.5,
    });
    if (!r.ok) return r;
    const tree = cleanTree(r.value, text);
    return tree.children.length ? ok(tree) : err('The model did not suggest any branches. Try saying a little more.');
  }

  cancel(askId?: string): void {
    if (askId) {
      this.running.get(askId)?.abort();
      this.running.delete(askId);
      return;
    }
    for (const c of this.running.values()) c.abort();
    this.running.clear();
  }

  /** Runs a streamed job in the background and reports how it ended. */
  private start(job: (askId: string, signal: AbortSignal) => Promise<Result<string>>): Result<string> {
    const askId = randomUUID();
    const controller = new AbortController();
    this.running.set(askId, controller);
    void job(askId, controller.signal)
      .then((r) => this.d.send(r.ok ? { askId, type: 'done', model: r.value } : { askId, type: 'error', message: r.error }))
      .catch((e: unknown) => this.d.send({ askId, type: 'error', message: (e as Error).message ?? 'Something went wrong.' }))
      .finally(() => this.running.delete(askId));
    return ok(askId);
  }
}

const ASK_SYSTEM = [
  'You are Paroh, a calm assistant inside the user’s private journal and notes app, running on their own computer.',
  'Answer using only the numbered passages from the user’s own journal, notes and pages.',
  'After each sentence that uses a passage, cite it with its number in square brackets, like [1] or [2][3].',
  'If the passages do not answer the question, say so plainly in one sentence and do not guess.',
  'Be brief: two to five sentences, or a short list when the question asks for one.',
  'Speak to the user as “you”, and write in the language of the question.',
].join(' ');

const WEEK_SYSTEM = [
  'You summarise the user’s last seven days from their own journal, notes and pages, numbered below.',
  'Start with one sentence on how the week went. Then three to six short bullet points: decisions, things done, things still open, and how they felt if they wrote about it.',
  'Cite the numbers of the passages you use in square brackets, like [2].',
  'Only use what is written. Speak to the user as “you”, in the language of the notes.',
].join(' ');

const EXPLAIN_SYSTEM = [
  'You explain code to the person who wrote it into their notes.',
  'Plain English and short: what it does in one or two sentences, then up to five bullet points on anything worth knowing (bugs, edge cases, what to change).',
  'Use Markdown code spans for names. Do not repeat the whole code.',
].join(' ');

const FIX_SYSTEM = [
  'Fix bugs and obvious mistakes in this code. Keep its style, names and behaviour otherwise; do not add features.',
  'Reply in JSON with the whole corrected code in "code" (no Markdown fences) and a short list of what you changed in "changes" (an empty list if nothing needed fixing).',
].join(' ');

const MIND_SYSTEM = [
  'Turn the user’s idea into a mind map. Reply in JSON: "title" is the idea in at most six words;',
  '"children" are four to six main branches, each a title of at most five words, and each may have zero to four "children" of its own, also at most five words.',
  'Be concrete and useful; no numbering, no emoji, no full sentences. Use the language of the idea.',
].join(' ');

function strip(h: MeaningHit): SourceRef {
  return { kind: h.kind, id: h.id, title: h.title, when: h.when, snippet: h.snippet };
}

function numbered(sources: (SourceRef & { n: number })[]): string {
  return sources.map((s) => `[${s.n}] ${KIND_LABEL[s.kind]} · ${s.title}${s.when ? ` (${s.when.slice(0, 10)})` : ''}\n${s.snippet}`).join('\n\n');
}

function checkCode(code: string): Result<string> {
  if (typeof code !== 'string' || !code.trim()) return err('The code block is empty.');
  if (code.length > AI_LIMITS.code) return err('That code block is too long for the local model. Split it first.');
  return ok(code);
}

const lang = (l: string) => (typeof l === 'string' ? l.replace(/[^\w+#.-]/g, '').slice(0, 30) : '') || 'unknown';

function stripFence(code: string): string {
  return code.replace(/^\s*```[\w+#.-]*\n?/, '').replace(/\n?```\s*$/, '');
}

const short = (t: unknown, words: number) =>
  typeof t === 'string'
    ? t
        .replace(/^[\s\-*\d.)]+/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .slice(0, words)
        .join(' ')
        .slice(0, 60)
    : '';

/** Keeps a model's mind map to the promised shape, whatever it sent. */
export function cleanTree(raw: unknown, idea: string): MindTree {
  const r = (raw ?? {}) as { title?: unknown; children?: unknown };
  const kids = Array.isArray(r.children) ? r.children : [];
  return {
    title: short(r.title, 8) || short(idea, 6),
    children: kids
      .map((c) => {
        const k = (c ?? {}) as { title?: unknown; children?: unknown };
        const sub = Array.isArray(k.children) ? k.children : [];
        return {
          title: short(k.title, 6),
          children: sub
            .map((s) => ({ title: short((s as { title?: unknown })?.title ?? s, 6) }))
            .filter((s) => s.title)
            .slice(0, 4),
        };
      })
      .filter((c) => c.title)
      .slice(0, 6),
  };
}

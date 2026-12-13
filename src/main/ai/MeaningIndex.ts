import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { IndexStatus, MeaningHit, SourceKind } from '../../shared/localAi';
import { err, ok, type Result } from '../../shared/types/Result';
import type { OllamaClient } from './OllamaClient';

/**
 * Search by meaning over the journal, notes and pages. Each source is split into passages, each passage
 * becomes a vector from the embedding model, and a question is answered by the passages whose vectors
 * point the same way. Only sources that changed since last time are read again.
 *
 * The index lives in Paroh's app folder (never the vault): one folder per vault and model, holding
 * `index.json` (passages and where they came from) and `vectors.f32` (the vectors, end to end).
 */

export interface MeaningSource {
  key: string;
  kind: SourceKind;
  id: string;
  title: string;
  when?: string;
  /** Changes whenever the source does (a modified time or `updatedAt`). */
  stamp: string;
  /** The source's text, read only when it changed. */
  text: () => Promise<string | null>;
}

interface StoredSource {
  kind: SourceKind;
  id: string;
  title: string;
  when?: string;
  stamp: string;
  passages: string[];
}

interface IndexFile {
  version: 1;
  model: string;
  dims: number;
  /** In vector order: source i's passages come right after source i−1's. */
  sources: Record<string, StoredSource>;
}

const BATCH = 16;
const MAX_PASSAGES = 60;

/** Splits text into passages of about `size` characters, on paragraph and then sentence boundaries. */
export function passages(text: string, size = 900): string[] {
  const paras = text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const pieces: string[] = [];
  for (const p of paras) {
    if (p.length <= size * 1.4) pieces.push(p);
    else pieces.push(...(p.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [p]).map((s) => s.trim()).filter(Boolean));
  }
  const out: string[] = [];
  let cur = '';
  for (const piece of pieces) {
    // A single sentence longer than a passage is cut where it must be.
    for (let k = 0; k < piece.length; k += size * 1.4) {
      const part = piece.slice(k, k + size * 1.4);
      if (cur && cur.length + part.length + 1 > size) {
        out.push(cur);
        cur = '';
      }
      cur = cur ? `${cur} ${part}` : part;
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, MAX_PASSAGES);
}

/** Some embedding models are trained with a prefix that says whether a text is a document or a question. */
export function embedPrefix(model: string, role: 'document' | 'query'): string {
  if (/nomic-embed/i.test(model)) return role === 'document' ? 'search_document: ' : 'search_query: ';
  if (/mxbai-embed|snowflake-arctic-embed/i.test(model)) return role === 'query' ? 'Represent this sentence for searching relevant passages: ' : '';
  return '';
}

function normalise(v: number[]): Float32Array {
  const out = new Float32Array(v.length);
  let n = 0;
  for (const x of v) n += x * x;
  const k = n > 0 ? 1 / Math.sqrt(n) : 0;
  for (let i = 0; i < v.length; i++) out[i] = v[i] * k;
  return out;
}

const slug = (s: string) => s.replace(/[^\w.-]+/g, '_').slice(0, 80);

export class MeaningIndex {
  private file: IndexFile | null = null;
  private vectors = new Float32Array(0);
  private loadedDir: string | null = null;
  private running: Promise<Result<void>> | null = null;
  private progress: IndexStatus | null = null;

  constructor(
    private opts: {
      /** `<userData>/meaning/<vault>`: one subfolder per model. */
      root: () => string;
      client: OllamaClient;
      onStatus?: (s: IndexStatus) => void;
    },
  ) {}

  status(model: string | null): IndexStatus {
    if (this.progress) return this.progress;
    const passagesCount = this.file && this.file.model === model ? Object.values(this.file.sources).reduce((n, s) => n + s.passages.length, 0) : 0;
    return { state: this.file && this.file.model === model ? 'ready' : 'idle', model, done: 0, total: 0, passages: passagesCount };
  }

  /** The status once the saved index for this model has been read from disk. */
  async statusFor(model: string | null): Promise<IndexStatus> {
    if (model && !this.progress) await this.load(model);
    return this.status(model);
  }

  private dir(model: string): string {
    return join(this.opts.root(), slug(model));
  }

  private async load(model: string): Promise<void> {
    const dir = this.dir(model);
    if (this.loadedDir === dir) return;
    this.file = null;
    this.vectors = new Float32Array(0);
    this.loadedDir = dir;
    try {
      const file = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')) as IndexFile;
      const raw = await readFile(join(dir, 'vectors.f32'));
      const vectors = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
      const count = Object.values(file.sources).reduce((n, s) => n + s.passages.length, 0);
      // A file that doesn't add up is rebuilt rather than trusted.
      if (file.version === 1 && file.model === model && vectors.length === count * file.dims) {
        this.file = file;
        this.vectors = vectors;
      }
    } catch {
      // Nothing yet: the first refresh builds it.
    }
  }

  private async save(model: string): Promise<void> {
    if (!this.file) return;
    const dir = this.dir(model);
    await mkdir(dir, { recursive: true });
    const write = async (name: string, data: string | Uint8Array) => {
      const tmp = join(dir, `.${name}.tmp`);
      await writeFile(tmp, data);
      await rename(tmp, join(dir, name));
    };
    await write('vectors.f32', new Uint8Array(this.vectors.buffer, this.vectors.byteOffset, this.vectors.byteLength));
    await write('index.json', JSON.stringify(this.file));
  }

  private emit(s: IndexStatus | null, model: string | null): void {
    this.progress = s;
    this.opts.onStatus?.(s ?? this.status(model));
  }

  /** Brings the index up to date with the sources. One refresh at a time; a second caller waits for the first. */
  refresh(model: string, sources: () => Promise<MeaningSource[]>, signal?: AbortSignal): Promise<Result<void>> {
    this.running ??= this.run(model, sources, signal).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(model: string, list: () => Promise<MeaningSource[]>, signal?: AbortSignal): Promise<Result<void>> {
    await this.load(model);
    const current = await list();
    const old = this.file?.sources ?? {};
    const changed = current.filter((s) => old[s.key]?.stamp !== s.stamp);
    const keep = new Set(current.map((s) => s.key));
    const removed = Object.keys(old).filter((k) => !keep.has(k));
    if (!changed.length && !removed.length && this.file) {
      this.emit(null, model);
      return ok(undefined);
    }

    // Carry over what didn't change, in order, then add the rest as it is read.
    let dims = this.file?.dims ?? 0;
    const offsets = new Map<string, number>();
    let at = 0;
    for (const [k, s] of Object.entries(old)) {
      offsets.set(k, at);
      at += s.passages.length;
    }
    const sources: Record<string, StoredSource> = {};
    const chunks: Float32Array[] = [];
    const changedKeys = new Set(changed.map((s) => s.key));
    for (const s of current) {
      if (changedKeys.has(s.key) || !old[s.key]) continue;
      const prev = old[s.key];
      sources[s.key] = { ...prev, title: s.title, when: s.when };
      const from = offsets.get(s.key)! * dims;
      chunks.push(this.vectors.slice(from, from + prev.passages.length * dims));
    }

    let done = 0;
    this.emit({ state: 'indexing', model, done, total: changed.length, passages: 0 }, model);
    const prefix = embedPrefix(model, 'document');
    const commit = () => {
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const all = new Float32Array(total);
      let o = 0;
      for (const c of chunks) {
        all.set(c, o);
        o += c.length;
      }
      this.file = { version: 1, model, dims, sources: { ...sources } };
      this.vectors = all;
    };
    try {
      for (const s of changed) {
        if (signal?.aborted) break;
        const text = ((await s.text()) ?? '').trim();
        const parts = text ? passages(text) : [];
        const vecs: Float32Array[] = [];
        for (let i = 0; i < parts.length; i += BATCH) {
          const batch = parts.slice(i, i + BATCH);
          const r = await this.opts.client.embed(model, batch.map((p) => `${prefix}${s.title}\n${p}`), signal);
          if (!r.ok) {
            commit();
            await this.save(model);
            this.emit(null, model);
            return err(r.error);
          }
          for (const v of r.value) {
            if (!dims) dims = v.length;
            if (v.length !== dims) {
              this.emit(null, model);
              return err('The embedding model changed size partway. Forget the index and build it again.');
            }
            vecs.push(normalise(v));
          }
        }
        sources[s.key] = { kind: s.kind, id: s.id, title: s.title, when: s.when, stamp: s.stamp, passages: parts };
        for (const v of vecs) chunks.push(v);
        done++;
        this.emit({ state: 'indexing', model, done, total: changed.length, passages: 0 }, model);
        // Save now and then, so a long first run that is stopped keeps what it read.
        if (done % 40 === 0) {
          commit();
          await this.save(model);
        }
      }
      commit();
      await this.save(model);
      this.emit(null, model);
      return signal?.aborted ? err('Stopped.') : ok(undefined);
    } catch (e) {
      this.emit(null, model);
      return err(`The index could not be saved: ${(e as Error).message}`);
    }
  }

  /** The sources whose passages are closest in meaning to the query, best first, one entry per source. */
  async search(model: string, query: string, limit = 12, perSource = 1): Promise<Result<MeaningHit[]>> {
    await this.load(model);
    if (!this.file || !this.file.dims) return ok([]);
    const q = await this.opts.client.embed(model, [`${embedPrefix(model, 'query')}${query}`]);
    if (!q.ok) return q;
    const qv = normalise(q.value[0]);
    const dims = this.file.dims;
    if (qv.length !== dims) return err('The embedding model changed. Forget the index and build it again.');
    const scored: { score: number; key: string; passage: number }[] = [];
    let i = 0;
    for (const [key, s] of Object.entries(this.file.sources)) {
      for (let p = 0; p < s.passages.length; p++, i++) {
        let dot = 0;
        const o = i * dims;
        for (let d = 0; d < dims; d++) dot += this.vectors[o + d] * qv[d];
        scored.push({ score: dot, key, passage: p });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    const per = new Map<string, number>();
    const hits: MeaningHit[] = [];
    for (const h of scored) {
      if (hits.length >= limit) break;
      const n = per.get(h.key) ?? 0;
      if (n >= perSource) continue;
      per.set(h.key, n + 1);
      const s = this.file.sources[h.key];
      hits.push({ kind: s.kind, id: s.id, title: s.title, when: s.when, snippet: s.passages[h.passage], score: Math.max(0, Math.min(1, h.score)) });
    }
    return ok(hits);
  }

  /** Deletes every index for this vault. */
  async forget(): Promise<Result<void>> {
    if (this.running) return err('Wait for the index to finish first.');
    try {
      await rm(this.opts.root(), { recursive: true, force: true });
      this.file = null;
      this.vectors = new Float32Array(0);
      this.loadedDir = null;
      return ok(undefined);
    } catch (e) {
      return err(`The index could not be removed: ${(e as Error).message}`);
    }
  }
}

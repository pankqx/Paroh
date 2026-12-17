import { isNotFound } from '../../shared/fs/VaultFs';
import { toEntryDate } from '../../shared/localDate';
import type { AudioLog } from '../../shared/types/AudioLog';
import { emptyEntry } from '../../shared/types/Entry';
import { err, ok, type Result } from '../../shared/types/Result';
import type { VaultService } from '../VaultService';
import { readJsonFile, writeJsonFile } from '../vault/jsonFile';

interface AudioFile {
  schema_version: 1;
  logs: Omit<AudioLog, 'filePath'>[];
}

const MAX_TRANSCRIPT_CHARS = 100_000;
const ID_RE = /^\d{4}-\d{2}-\d{2}-\d{6}(-\d+)?$/;
const TRASH = '.paroh/trash/audio';

/**
 * Recordings in `<vault>/audio/`. Chunks are appended to disk as they arrive, so a recording cut
 * short by a crash or closed window is still saved and playable up to that point (§8 edge cases).
 */
export class AudioStore {
  private readonly dir: string;
  private readonly metaPath: string;
  private active = new Set<string>();

  constructor(
    private entries: VaultService,
    private now: () => Date = () => new Date(),
  ) {
    this.dir = 'audio';
    this.metaPath = '.paroh/audio.json';
  }

  async begin(): Promise<Result<{ id: string }>> {
    try {
      await this.entries.fs.mkdir(this.dir);
      const d = this.now();
      const base = `${toEntryDate(d)}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`;
      const existing = new Set(await this.entries.fs.list(this.dir));
      let id = base;
      for (let n = 2; existing.has(`${id}.webm`) || this.active.has(id); n++) id = `${base}-${n}`;
      await this.entries.fs.appendBytes(this.file(id), new Uint8Array());
      this.active.add(id);
      return ok({ id });
    } catch (e) {
      return err(`Could not start recording: ${(e as Error).message}`);
    }
  }

  async append(id: string, chunk: Uint8Array): Promise<Result<void>> {
    if (!this.active.has(id)) return err('That recording is not in progress');
    try {
      await this.entries.fs.appendBytes(this.file(id), chunk);
      return ok(undefined);
    } catch (e) {
      return err(`Could not save audio: ${(e as Error).message}`);
    }
  }

  /** Stores duration, then links the recording into that day's entry (`audio:` in frontmatter). */
  async finish(id: string, durationSeconds: number): Promise<Result<AudioLog>> {
    if (!this.active.delete(id)) return err('That recording is not in progress');
    const date = id.slice(0, 10);
    const d = this.now();
    const log: Omit<AudioLog, 'filePath'> = {
      id,
      title: `Recording ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`,
      createdAt: d.toISOString(),
      durationSeconds: Math.max(0, Math.round(durationSeconds)),
      linkedEntryDate: date,
    };
    try {
      const meta = await this.readMeta();
      meta.logs.push(log);
      await writeJsonFile(this.entries.fs, this.metaPath, meta);
    } catch (e) {
      return err(`Recording saved, but its details could not be stored: ${(e as Error).message}`);
    }
    const loaded = await this.entries.load(date);
    if (loaded.ok) {
      const entry = loaded.value ?? emptyEntry(date);
      const path = `audio/${id}.webm`;
      if (!entry.audio?.includes(path)) await this.entries.save({ ...entry, audio: [...(entry.audio ?? []), path] });
    }
    return ok({ ...log, filePath: `audio/${id}.webm` });
  }

  /** Newest first. Files with no metadata (an interrupted recording) are listed too. */
  async list(): Promise<Result<AudioLog[]>> {
    try {
      const meta = await this.readMeta();
      const byId = new Map(meta.logs.map((l) => [l.id, l]));
      let files: string[] = [];
      try {
        files = await this.entries.fs.list(this.dir);
      } catch (e) {
        if (!isNotFound(e)) throw e;
      }
      const logs: AudioLog[] = [];
      for (const f of files) {
        const id = f.replace(/\.webm$/, '');
        if (!f.endsWith('.webm') || !ID_RE.test(id) || this.active.has(id)) continue;
        const known = byId.get(id);
        if (known) logs.push({ ...known, filePath: `audio/${f}` });
        else {
          const s = await this.entries.fs.stat(`${this.dir}/${f}`);
          if (s.size > 0) logs.push({ id, filePath: `audio/${f}`, title: 'Interrupted recording', createdAt: new Date(s.mtimeMs).toISOString(), linkedEntryDate: id.slice(0, 10) });
        }
      }
      logs.sort((a, b) => (a.id < b.id ? 1 : -1));
      return ok(logs);
    } catch (e) {
      return err(`Could not list recordings: ${(e as Error).message}`);
    }
  }

  async read(id: string): Promise<Result<Uint8Array>> {
    if (!ID_RE.test(id)) return err('Unknown recording');
    try {
      return ok(await this.entries.fs.readBytes(this.file(id)));
    } catch (e) {
      return err(`Could not open recording: ${(e as Error).message}`);
    }
  }

  async rename(id: string, title: string): Promise<Result<void>> {
    const clean = title.trim().slice(0, 120);
    if (!ID_RE.test(id) || !clean) return err('Give the recording a name');
    try {
      const meta = await this.readMeta();
      const log = meta.logs.find((l) => l.id === id);
      if (log) log.title = clean;
      else meta.logs.push({ id, title: clean, createdAt: new Date().toISOString(), linkedEntryDate: id.slice(0, 10) });
      await writeJsonFile(this.entries.fs, this.metaPath, meta);
      return ok(undefined);
    } catch (e) {
      return err(`Could not rename: ${(e as Error).message}`);
    }
  }

  /**
   * Deletes a recording: the file moves to `.paroh/trash/audio/` with its details beside it, so `restore`
   * (the Undo after a delete) can bring it back, and so can someone looking in the vault folder.
   * The day it was recorded on stops listing it, and its transcript leaves search.
   */
  async remove(id: string): Promise<Result<void>> {
    if (!ID_RE.test(id)) return err('Unknown recording');
    if (this.active.has(id)) return err('Stop the recording before deleting it');
    try {
      const meta = await this.readMeta();
      const log = meta.logs.find((l) => l.id === id);
      await this.entries.fs.mkdir(TRASH);
      await this.entries.fs.rename(this.file(id), `${TRASH}/${id}.webm`);
      await writeJsonFile(this.entries.fs, `${TRASH}/${id}.json`, log ?? { id, title: 'Interrupted recording', createdAt: this.now().toISOString(), linkedEntryDate: id.slice(0, 10) });
      if (log) {
        meta.logs = meta.logs.filter((l) => l.id !== id);
        await writeJsonFile(this.entries.fs, this.metaPath, meta);
      }
      const date = log?.linkedEntryDate ?? id.slice(0, 10);
      await this.relink(date, id, false);
      this.entries.indexTranscript(id, date, '');
      return ok(undefined);
    } catch (e) {
      if (isNotFound(e)) return err('That recording is no longer in the vault');
      return err(`Could not delete the recording: ${(e as Error).message}`);
    }
  }

  /** Brings a deleted recording back from `.paroh/trash/audio/`, with its name, transcript and day. */
  async restore(id: string): Promise<Result<AudioLog>> {
    if (!ID_RE.test(id)) return err('Unknown recording');
    try {
      const log = await readJsonFile<Omit<AudioLog, 'filePath'> | null>(this.entries.fs, `${TRASH}/${id}.json`, null);
      await this.entries.fs.mkdir(this.dir);
      await this.entries.fs.rename(`${TRASH}/${id}.webm`, this.file(id));
      const kept: Omit<AudioLog, 'filePath'> = log && log.id === id ? log : { id, title: 'Recording', createdAt: this.now().toISOString(), linkedEntryDate: id.slice(0, 10) };
      const meta = await this.readMeta();
      if (!meta.logs.some((l) => l.id === id)) meta.logs.push(kept);
      await writeJsonFile(this.entries.fs, this.metaPath, meta);
      await this.entries.fs.remove(`${TRASH}/${id}.json`).catch(() => {});
      const date = kept.linkedEntryDate ?? id.slice(0, 10);
      await this.relink(date, id, true);
      if (kept.transcript) this.entries.indexTranscript(id, date, kept.transcript);
      return ok({ ...kept, filePath: `audio/${id}.webm` });
    } catch (e) {
      if (isNotFound(e)) return err('That recording is no longer in the trash');
      return err(`Could not bring the recording back: ${(e as Error).message}`);
    }
  }

  /** Adds or removes a recording from its day's `audio:` list. */
  private async relink(date: string, id: string, on: boolean): Promise<void> {
    const loaded = await this.entries.load(date);
    if (!loaded.ok || (!loaded.value && !on)) return;
    const entry = loaded.value ?? emptyEntry(date);
    const path = `audio/${id}.webm`;
    const has = entry.audio?.includes(path) ?? false;
    if (on && !has) await this.entries.save({ ...entry, audio: [...(entry.audio ?? []), path] });
    if (!on && has) await this.entries.save({ ...entry, audio: (entry.audio ?? []).filter((a) => a !== path) });
  }

  /** Saves text transcribed on this computer next to the recording's other details; empty text removes it. */
  async setTranscript(id: string, text: string): Promise<Result<AudioLog>> {
    if (!ID_RE.test(id) || typeof text !== 'string') return err('Unknown recording');
    const clean = text.trim().slice(0, MAX_TRANSCRIPT_CHARS);
    try {
      const meta = await this.readMeta();
      let log = meta.logs.find((l) => l.id === id);
      if (!log) {
        await this.entries.fs.stat(this.file(id));
        log = { id, title: 'Interrupted recording', createdAt: this.now().toISOString(), linkedEntryDate: id.slice(0, 10) };
        meta.logs.push(log);
      }
      if (clean) {
        log.transcript = clean;
        log.transcribedAt = this.now().toISOString();
      } else {
        delete log.transcript;
        delete log.transcribedAt;
      }
      await writeJsonFile(this.entries.fs, this.metaPath, meta);
      this.entries.indexTranscript(id, log.linkedEntryDate ?? id.slice(0, 10), clean);
      return ok({ ...log, filePath: `audio/${id}.webm` });
    } catch (e) {
      if (isNotFound(e)) return err('That recording is no longer in the vault');
      return err(`Could not save the transcript: ${(e as Error).message}`);
    }
  }

  /** Called when a vault opens, so transcripts made earlier (or on another computer) are searchable. */
  async syncTranscriptIndex(): Promise<void> {
    try {
      const meta = await this.readMeta();
      this.entries.indexTranscripts(meta.logs.filter((l) => l.transcript).map((l) => ({ id: l.id, date: l.linkedEntryDate ?? l.id.slice(0, 10), text: l.transcript ?? '' })));
    } catch (e) {
      console.warn('Could not index transcripts:', (e as Error).message);
    }
  }

  private file(id: string): string {
    return `${this.dir}/${id}.webm`;
  }

  private async readMeta(): Promise<AudioFile> {
    const meta = await readJsonFile<AudioFile>(this.entries.fs, this.metaPath, { schema_version: 1, logs: [] });
    return { schema_version: 1, logs: Array.isArray(meta.logs) ? meta.logs : [] };
  }
}

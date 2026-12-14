import { isNotFound, joinPath, type VaultFs } from '../../shared/fs/VaultFs';

interface Cached<T> {
  mtimeMs: number;
  size: number;
  value: T;
}

/**
 * Keeps what was read from each file of one vault folder, so listing it again only reads the files
 * that changed. A file counts as unchanged while its size and modified time stay the same; the store
 * that owns the folder also calls `forget` after each of its own writes, so a quick second save is
 * never missed on file systems with coarse timestamps.
 */
export class FolderCache<T> {
  private files = new Map<string, Cached<T>>();

  constructor(
    private fs: VaultFs,
    private dir: string,
    /** How many files are read at once. */
    private width = 16,
  ) {}

  /**
   * Every file in the folder that `accept` keeps, read with `read` unless it is cached and unchanged.
   * A file that cannot be read is left out, as before: opening it on its own explains the problem.
   */
  async all(accept: (name: string) => boolean, read: (name: string) => Promise<T>): Promise<T[]> {
    let names: string[];
    try {
      names = (await this.fs.list(this.dir)).filter(accept);
    } catch (e) {
      if (isNotFound(e)) {
        this.files.clear();
        return [];
      }
      throw e;
    }
    const out: (T | null)[] = new Array(names.length).fill(null);
    let next = 0;
    const worker = async () => {
      for (let i = next++; i < names.length; i = next++) out[i] = await this.one(names[i], read);
    };
    await Promise.all(Array.from({ length: Math.min(this.width, names.length) }, worker));
    // Files that are gone (deleted, renamed, synced away) leave the cache too.
    const present = new Set(names);
    for (const name of this.files.keys()) if (!present.has(name)) this.files.delete(name);
    return out.filter((v): v is T => v !== null);
  }

  /** Drops one file, so the next listing reads it again. */
  forget(name: string): void {
    this.files.delete(name);
  }

  private async one(name: string, read: (name: string) => Promise<T>): Promise<T | null> {
    let mtimeMs: number;
    let size: number;
    try {
      ({ mtimeMs, size } = await this.fs.stat(joinPath(this.dir, name)));
    } catch {
      this.files.delete(name);
      return null;
    }
    const hit = this.files.get(name);
    if (hit && hit.mtimeMs === mtimeMs && hit.size === size) return hit.value;
    try {
      const value = await read(name);
      this.files.set(name, { mtimeMs, size, value });
      return value;
    } catch {
      this.files.delete(name);
      return null;
    }
  }
}

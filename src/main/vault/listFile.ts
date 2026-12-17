import { isNotFound, type VaultFs } from '../../shared/fs/VaultFs';
import { readJsonFile } from './jsonFile';

interface ListFile<T> {
  /** The Markdown file in the vault, like `Tasks.md`. */
  path: string;
  /** Where older versions of Paroh kept the list, read once and moved aside. */
  legacyJson: string;
  legacyKey: string;
  parse: (text: string) => T[];
  serialize: (items: readonly T[]) => string;
}

/**
 * Reads a list kept as Markdown. The first time, a list still in the old hidden JSON file is written out as
 * Markdown and the JSON is renamed to `<name>.migrated`, so nothing is lost and nothing is read twice.
 */
export async function readList<T>(fs: VaultFs, file: ListFile<T>): Promise<T[]> {
  try {
    return file.parse(await fs.readText(file.path));
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
  const legacy = await readJsonFile<Record<string, unknown> | null>(fs, file.legacyJson, null);
  const items = legacy && Array.isArray(legacy[file.legacyKey]) ? (legacy[file.legacyKey] as T[]) : null;
  if (!items) return [];
  await writeList(fs, file, items);
  try {
    await fs.rename(file.legacyJson, `${file.legacyJson}.migrated`);
  } catch (e) {
    // Another read moved it first; the Markdown is already there.
    if (!isNotFound(e)) throw e;
  }
  return items;
}

export async function writeList<T>(fs: VaultFs, file: ListFile<T>, items: readonly T[]): Promise<void> {
  const text = file.serialize(items);
  await fs.writeTextAtomic(file.path, text, (written) => (file.parse(written).length === items.length ? null : `${file.path} did not read back the same`));
}

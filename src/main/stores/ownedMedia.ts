import { isNotFound, joinPath, type VaultFs } from '../../shared/fs/VaultFs';
import { mediaFolder, type MediaOwner } from '../../shared/media';

/**
 * Removes the media folder of a page, note or board that was deleted for good, unless a file still in
 * `dir` links into it (a duplicated page keeps pointing at the original's photos, for instance).
 * Failing to tidy up never fails the delete: the files are only left behind.
 */
export async function removeOwnedMedia(fs: VaultFs, owner: MediaOwner, dir: string, ext: string): Promise<void> {
  const folder = mediaFolder(owner);
  try {
    let names: string[] = [];
    try {
      names = await fs.list(dir);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
    for (const name of names) {
      if (!name.endsWith(ext)) continue;
      const text = await fs.readText(joinPath(dir, name)).catch(() => '');
      if (text.includes(`${folder}/`)) return;
    }
    await fs.remove(folder);
  } catch {
    // Left for the person to tidy; the item itself is already gone.
  }
}

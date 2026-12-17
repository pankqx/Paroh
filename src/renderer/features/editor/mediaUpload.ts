import { acceptFor, isMediaOwner, mediaType, type MediaKind, type MediaOwner, type MediaOwnerKind } from '../../../shared/media';
import type { Result } from '../../../shared/types/Result';

/** What the "Photo or video" pickers offer. */
export const PHOTO_OR_VIDEO = `${acceptFor('image')},${acceptFor('video')}`;

/** Copies a picked, dropped, pasted or camera file into the vault: into its owner's folder when it has one. */
export async function uploadMedia(file: File, owner?: MediaOwner): Promise<Result<{ path: string; kind: MediaKind }>> {
  // Pasted screenshots arrive as "image.png"; give them a better name.
  const name = file.name && file.name !== 'image.png' ? file.name : `photo-${Date.now()}.${(file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`;
  const type = mediaType(name);
  if (!type) return { ok: false, error: `“${file.name}” isn’t a photo, video or audio file Paroh can keep.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const saved = await window.paroh.media.save(name, bytes, owner);
  return saved.ok ? { ok: true, value: { path: saved.value.path, kind: type.kind } } : saved;
}

/** Opens the system file picker for one kind of media. */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

const OWNER_KINDS: Record<string, MediaOwnerKind> = { pages: 'page', notes: 'note', journal: 'day', boards: 'board' };

/** Whose folder a vault media path sits in (`media/pages/<id>/…` is that page's), so an edited copy lands beside it. */
export function ownerFromPath(path: string): MediaOwner | undefined {
  const m = /^media\/(pages|notes|journal|boards)\/([^/]+)\//.exec(path);
  const owner = m ? { kind: OWNER_KINDS[m[1]], id: m[2] } : undefined;
  return owner && isMediaOwner(owner) ? owner : undefined;
}

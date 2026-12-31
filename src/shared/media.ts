/** Photos, videos and sound kept beside the entries in `<vault>/media/YYYY-MM/`, linked from Markdown as `![caption](media/…)`. */
export type MediaKind = 'image' | 'video' | 'audio';

const TYPES: Record<string, { kind: MediaKind; mime: string }> = {
  jpg: { kind: 'image', mime: 'image/jpeg' },
  jpeg: { kind: 'image', mime: 'image/jpeg' },
  png: { kind: 'image', mime: 'image/png' },
  gif: { kind: 'image', mime: 'image/gif' },
  webp: { kind: 'image', mime: 'image/webp' },
  avif: { kind: 'image', mime: 'image/avif' },
  mp4: { kind: 'video', mime: 'video/mp4' },
  m4v: { kind: 'video', mime: 'video/mp4' },
  mov: { kind: 'video', mime: 'video/quicktime' },
  webm: { kind: 'video', mime: 'video/webm' },
  // Voice notes recorded inside an entry; `.weba` keeps them apart from `.webm` videos.
  weba: { kind: 'audio', mime: 'audio/webm' },
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
  aac: { kind: 'audio', mime: 'audio/aac' },
  wav: { kind: 'audio', mime: 'audio/wav' },
  ogg: { kind: 'audio', mime: 'audio/ogg' },
  oga: { kind: 'audio', mime: 'audio/ogg' },
  opus: { kind: 'audio', mime: 'audio/ogg' },
};

/** Big enough for a phone video, small enough not to stall the app copying it. */
export const MAX_MEDIA_BYTES = 300 * 1024 * 1024;
export const MEDIA_DIR = 'media';

export function mediaExtension(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export function mediaType(name: string): { kind: MediaKind; mime: string } | null {
  return TYPES[mediaExtension(name)] ?? null;
}

/** What a file picker should offer for each kind. */
export function acceptFor(kind: MediaKind): string {
  return Object.entries(TYPES)
    .filter(([, t]) => t.kind === kind)
    .map(([ext, t]) => `.${ext},${t.mime}`)
    .join(',');
}

/** A media path is only ever inside `media/`, with a known extension and no tricks. */
export function isMediaPath(path: string): boolean {
  if (typeof path !== 'string' || !path.startsWith(`${MEDIA_DIR}/`)) return false;
  if (path.includes('\\') || path.includes('\0')) return false;
  if (!path.split('/').every((s) => s !== '' && s !== '.' && s !== '..')) return false;
  return mediaType(path) !== null;
}

/** "Holiday Photo (1).JPG" → "holiday-photo-1", for a readable file name. */
export function slugifyFileName(name: string): string {
  const base = name.replace(/\.[^.]*$/, '');
  const slug = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'media';
}

/** What a photo or video belongs to. Each one keeps its files in a folder of its own, removed with it. */
export type MediaOwnerKind = 'page' | 'note' | 'day' | 'board';
export interface MediaOwner {
  kind: MediaOwnerKind;
  /** The page, note or board id, or the day as `YYYY-MM-DD`. */
  id: string;
}

const OWNER_DIRS: Record<MediaOwnerKind, string> = { page: 'pages', note: 'notes', day: 'journal', board: 'boards' };
const OWNER_ID_RE = /^[a-z0-9-]{1,80}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isMediaOwner(x: unknown): x is MediaOwner {
  const o = x as MediaOwner | null;
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !(o.kind in OWNER_DIRS)) return false;
  return o.kind === 'day' ? DAY_RE.test(o.id) : OWNER_ID_RE.test(o.id);
}

/** `media/pages/<id>`, `media/notes/<id>`, `media/boards/<id>` or `media/journal/<YYYY-MM-DD>`. */
export function mediaFolder(owner: MediaOwner): string {
  return `${MEDIA_DIR}/${OWNER_DIRS[owner.kind]}/${owner.id}`;
}

/**
 * A recording's real format, read from its first bytes. Safari (the web app on an iPhone) records MP4 even
 * where Paroh names the file .webm/.weba, and it only plays the sound when the type says MP4.
 */
export function sniffAudioMime(bytes: Uint8Array, fallback = 'audio/webm'): string {
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'audio/mp4'; // "ftyp"
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'audio/webm';
  if (bytes.length >= 4 && bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return 'audio/ogg'; // "OggS"
  return fallback;
}

/** The best recording format this browser supports: WebM/Opus where it can, else whatever it offers (MP4 on Safari). */
export function recorderOptions(supported: (type: string) => boolean): { mimeType: string } | undefined {
  for (const mimeType of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) if (supported(mimeType)) return { mimeType };
  return undefined;
}

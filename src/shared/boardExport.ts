import { err, ok, type Result } from './types/Result';

export type BoardExportKind = 'png' | 'svg';

/** A board picture is big but bounded; this stops a runaway render from filling the disk. */
const MAX_BYTES = 60 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Turns what the board drew into the bytes of the file, refusing anything that isn't the PNG or SVG
 * it claims to be. Shared by the desktop app (save dialog) and the phone app (exports folder).
 */
export function boardExportBytes(kind: BoardExportKind, data: string): Result<Uint8Array> {
  if (typeof data !== 'string') return err('Nothing to export');
  if (kind === 'svg') {
    if (!data.startsWith('<svg') || !data.trimEnd().endsWith('</svg>')) return err('That is not an SVG drawing');
    const bytes = new TextEncoder().encode(data);
    return bytes.length > MAX_BYTES ? err('The drawing is too big to save') : ok(bytes);
  }
  if (kind === 'png') {
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!match) return err('That is not a PNG picture');
    if ((match[1].length * 3) / 4 > MAX_BYTES) return err('The picture is too big to save');
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return err('That is not a PNG picture');
    return ok(bytes);
  }
  return err('Paroh exports boards as PNG or SVG');
}

/** A file name from the board's title that every system accepts. */
export function boardExportName(title: string, kind: BoardExportKind): string {
  const base =
    title
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N} _.-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      // No hidden files: leading dots (and the spaces after them) go.
      .replace(/^[.\s]+/, '')
      .trim()
      .slice(0, 80) || 'Board';
  return `${base}.${kind}`;
}

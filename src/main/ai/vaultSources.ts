import type { SourceKind } from '../../shared/localAi';
import type { MeaningSource } from './MeaningIndex';

/** What the index needs from the vault; the real stores and fakes in tests both fit. */
export interface SourceStores {
  entries: {
    list(): { ok: true; value: { date: string; title: string }[] } | { ok: false; error: string };
    mtimes(): Map<string, number>;
    load(date: string): Promise<{ ok: true; value: { title: string; body: string } | null } | { ok: false; error: string }>;
  };
  notes: { list(): Promise<{ ok: true; value: { id: string; title: string; text: string; archived: boolean; updatedAt: string }[] } | { ok: false; error: string }> };
  pages: {
    list(): Promise<{ ok: true; value: { id: string; title: string; trashedAt: string | null; template: boolean; updatedAt: string }[] } | { ok: false; error: string }>;
    load(id: string): Promise<{ ok: true; value: { title: string; body: string } } | { ok: false; error: string }>;
  };
}

/** Markdown down to the words: no images, link targets, markup or HTML, so passages are about what was written. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?]]/g, (_, target: string, label?: string) => label ?? target)
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/^[ \t]{0,3}(#{1,6}|>|[-*+][ \t]+\[[ xX]]|[-*+]|\d+[.)])[ \t]+/gm, '')
    .replace(/(\*\*|__|~~|`{1,3})/g, '')
    .replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Every journal entry, note (not archived) and page (not trashed, not a template), as sources for the index. */
export function vaultSources(stores: () => SourceStores | null): () => Promise<MeaningSource[]> {
  return async () => {
    const s = stores();
    if (!s) return [];
    const out: MeaningSource[] = [];
    const add = (kind: SourceKind, id: string, title: string, when: string | undefined, stamp: string, text: () => Promise<string | null>) => out.push({ key: `${kind}:${id}`, kind, id, title, when, stamp, text });

    const entries = s.entries.list();
    const mtimes = s.entries.mtimes();
    if (entries.ok)
      for (const e of entries.value)
        add('entry', e.date, e.title || e.date, e.date, String(mtimes.get(e.date) ?? ''), async () => {
          const r = await s.entries.load(e.date);
          return r.ok && r.value ? plainText(`${r.value.title}\n\n${r.value.body}`) : null;
        });

    const notes = await s.notes.list();
    if (notes.ok)
      for (const n of notes.value) {
        if (n.archived) continue;
        add('note', n.id, n.title || 'Untitled note', n.updatedAt, n.updatedAt, async () => n.text);
      }

    const pages = await s.pages.list();
    if (pages.ok)
      for (const p of pages.value) {
        if (p.trashedAt || p.template) continue;
        add('page', p.id, p.title || 'Untitled page', p.updatedAt, p.updatedAt, async () => {
          const r = await s.pages.load(p.id);
          return r.ok ? plainText(`${r.value.title}\n\n${r.value.body}`) : null;
        });
      }
    return out;
  };
}

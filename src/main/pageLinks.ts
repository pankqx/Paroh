import type { Backlink } from '../shared/types/Search';
import type { NoteListItem } from '../shared/types/Note';
import type { PageBacklink, PageSummary } from '../shared/types/Page';
import { extractWikilinkTargets, normalizeLinkTarget } from '../shared/wikilinks';

/** What a `[[link]]` to this page can say: its title, or its id for links made before a rename. */
export function linkKeys(page: Pick<PageSummary, 'id' | 'title'>): string[] {
  return [...new Set([normalizeLinkTarget(page.title), page.id].filter(Boolean))];
}

/** Everything that links to a page: other pages first, then notes, then journal entries (newest first). */
export function collectBacklinks(page: Pick<PageSummary, 'id' | 'title'>, pages: readonly PageSummary[], notes: readonly NoteListItem[], entries: readonly Backlink[]): PageBacklink[] {
  const keys = new Set(linkKeys(page));
  const out: PageBacklink[] = [];
  for (const p of pages) {
    if (p.id === page.id || p.trashedAt || p.template) continue;
    if (p.links.some((l) => keys.has(l))) out.push({ kind: 'page', id: p.id, title: p.title || 'Untitled' });
  }
  for (const n of notes) {
    if (n.archived) continue;
    if (extractWikilinkTargets(n.text).some((l) => keys.has(l))) out.push({ kind: 'note', id: n.id, title: n.title || n.text.split('\n')[0].slice(0, 60) || 'Note' });
  }
  for (const e of entries) out.push({ kind: 'entry', id: e.date, title: e.title || e.date });
  return out;
}

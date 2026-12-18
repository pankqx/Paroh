import { inFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { filterNotes, type NoteFilter } from './useNotes';

/** The filters over the one Notes list. Pages shows the rich pages only. */
export type LibraryFilter = NoteFilter | 'pages';

export type LibraryItem = { kind: 'note'; id: string; at: string; pinned: boolean; note: NoteListItem } | { kind: 'page'; id: string; at: string; pinned: boolean; page: PageSummary };

/** A tag and the tags under it, Bear style: `uni/semester 3` sits under `uni`. */
export interface TagNode {
  name: string;
  path: string;
  /** Notes with this tag or any tag under it. */
  count: number;
  children: TagNode[];
}

/** True when `tags` holds `tag` itself or a tag nested under it. */
export const hasTag = (tags: readonly string[], tag: string): boolean => tags.some((t) => t === tag || t.startsWith(`${tag}/`));

/** The nested tag list from the notes that aren't archived, sorted by name at every level. */
export function tagTree(items: readonly NoteListItem[]): TagNode[] {
  const root: TagNode = { name: '', path: '', count: 0, children: [] };
  for (const n of items) {
    if (n.archived) continue;
    // A note counts once on each node, even with two tags under the same parent.
    const seen = new Set<string>();
    for (const tag of n.tags) {
      const parts = tag.split('/').map((p) => p.trim()).filter(Boolean);
      let node = root;
      let path = '';
      for (const part of parts) {
        path = path ? `${path}/${part}` : part;
        let child = node.children.find((c) => c.name === part);
        if (!child) {
          child = { name: part, path, count: 0, children: [] };
          node.children.push(child);
        }
        if (!seen.has(path)) {
          child.count++;
          seen.add(path);
        }
        node = child;
      }
    }
  }
  const sort = (list: TagNode[]) => {
    list.sort((a, b) => a.name.localeCompare(b.name));
    list.forEach((c) => sort(c.children));
  };
  sort(root.children);
  return root.children;
}

const pageText = (p: PageSummary) => `${p.title}\n${p.text}`.toLowerCase();

/**
 * Notes and pages in one list, pinned notes and favourite pages first, then the newest.
 * Pages share the notes' folders but have no tags, so a tag shows notes only. A search looks everywhere.
 */
export function libraryList(notes: readonly NoteListItem[], pages: readonly PageSummary[], filter: LibraryFilter, query: string, folder: string | null, tag: string | null): LibraryItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shownNotes = filter === 'pages' ? [] : filterNotes(notes, filter, query, folder).filter((n) => !tag || hasTag(n.tags, tag));
  const live = pages.filter((p) => !p.trashedAt && !p.template);
  let shownPages: PageSummary[] = [];
  if (filter === 'pages') shownPages = live;
  else if (!tag && (filter === 'all' || filter === 'pinned')) shownPages = filter === 'pinned' ? live.filter((p) => p.favourite) : live;
  // Like notes: an open folder narrows the list, but a search looks in every folder.
  if (folder !== null && !words.length) shownPages = shownPages.filter((p) => inFolder(p.folder, folder));
  if (words.length) shownPages = shownPages.filter((p) => words.every((w) => pageText(p).includes(w)));
  const items: LibraryItem[] = [
    ...shownNotes.map((n): LibraryItem => ({ kind: 'note', id: n.id, at: n.updatedAt, pinned: n.pinned, note: n })),
    ...shownPages.map((p): LibraryItem => ({ kind: 'page', id: p.id, at: p.updatedAt, pinned: p.favourite, page: p })),
  ];
  return items.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));
}

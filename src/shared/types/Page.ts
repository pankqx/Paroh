/**
 * Pages (Make side): Notion-like documents, each `<vault>/pages/<id>.md`, so they read fine in any
 * editor and travel with the vault. Pages nest under other pages; earlier versions live beside them in
 * `<vault>/.paroh/pages/<id>.json`.
 */

/** The soft colours a page can wear: its dot in the tree and its cover. Each is a `--tint-*` token. */
export const PAGE_TINTS = ['pages', 'notepad', 'boards', 'planner', 'tasks', 'library', 'lookback', 'habits'] as const;
export type PageTint = (typeof PAGE_TINTS)[number];

export type PropertyType = 'text' | 'number' | 'select' | 'tags' | 'date' | 'checkbox' | 'url';
export const PROPERTY_TYPES: readonly PropertyType[] = ['text', 'number', 'select', 'tags', 'date', 'checkbox', 'url'];

/** One line in a page's property grid: Status, Due, Tags… Values are strings so they read plainly in the file. */
export interface PageProperty {
  name: string;
  type: PropertyType;
  /** `tags` keeps several values; everything else keeps one (a checkbox is `true` or `false`, a date is `YYYY-MM-DD`). */
  value: string | string[];
  /** The choices of a `select`. */
  options?: string[];
}

export interface PageVersion {
  at: string;
  title: string;
  body: string;
}

export interface Page {
  schema_version: 1;
  id: string;
  title: string;
  /** The page this one sits under, or null at the top. */
  parent: string | null;
  /** Position among its siblings. */
  order: number;
  favourite: boolean;
  tint: PageTint;
  /** The Notes folder it is filed in, as a path like `Uni/Semester 3`; missing means the top level. */
  folder?: string;
  /** A picture from `media/` for the cover, or null for the soft tint gradient. */
  cover: string | null;
  /** Big words on the cover, like "Semester 3". */
  coverLabel: string;
  properties: PageProperty[];
  /** Offered in "New page from template". */
  template: boolean;
  /** Set while the page is in the trash. */
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Markdown (with a few block extensions: callouts, toggles, columns, maths, tables, databases). */
  body: string;
  /** Earlier versions, newest first. */
  history: PageVersion[];
}

/** What the tree, search, links and the graph need without opening every page. */
export interface PageSummary {
  id: string;
  title: string;
  parent: string | null;
  order: number;
  favourite: boolean;
  tint: PageTint;
  folder?: string;
  template: boolean;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** `[[link]]` targets in the body, lowercased. */
  links: string[];
  /** Databases shown on the page. */
  databases: string[];
  /** The start of the body as plain text, for search. */
  text: string;
}

export interface PageInput {
  title?: string;
  parent?: string | null;
  body?: string;
  tint?: PageTint;
  properties?: PageProperty[];
  coverLabel?: string;
  template?: boolean;
  /** The Notes folder to file it in. */
  folder?: string;
}

/** Something that links to a page with `[[its title]]`. */
export interface PageBacklink {
  kind: 'page' | 'note' | 'entry';
  /** Page id, note id, or entry date. */
  id: string;
  title: string;
}

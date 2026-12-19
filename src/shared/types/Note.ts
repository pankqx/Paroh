/**
 * A Notepad note: quick, plain, voice-first writing, kept as `<vault>/notes/<id>.md` so it reads fine in
 * any editor. What Markdown can't hold (the original dictation, earlier versions, the AI summary) lives
 * beside it in `<vault>/.paroh/notes/<id>.json`.
 */
export type BlockType = 'p' | 'h' | 'ol' | 'ul' | 'todo' | 'quote' | 'media' | 'flow' | 'board';

/** One line of a note. Notes are flat: a list is a run of list blocks, never nested. */
export interface Block {
  id: string;
  type: BlockType;
  text: string;
  /** Only on `todo`. */
  checked?: boolean;
  /** Written by the local AI; shown with ✦ until you edit it into your own words. */
  ai?: boolean;
  /**
   * On `media`: the photo or video, as a vault path (`media/notes/<id>/…`). On `flow`: the diagram's own
   * text (`A -> B`). On `board`: the board's id. For all three, `text` is the caption.
   */
  src?: string;
}

/** A copy kept before anything replaced the whole note, so every AI change can be undone. */
export interface NoteVersion {
  at: string;
  label: string;
  title: string;
  blocks: Block[];
}

export interface NoteAiSummary {
  text: string;
  points: string[];
  at: string;
  model: string;
}

export interface Note {
  schema_version: 1;
  id: string;
  title: string;
  blocks: Block[];
  tags: string[];
  /** The folder it is filed in, as a path like `Uni/Semester 3`; empty or missing means the top level. */
  folder?: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  /** Seconds of dictation that went into this note; 0 for a typed note. */
  spokenSeconds: number;
  /** Exactly what was dictated, before any edit or AI tool touched it. Always recoverable. */
  original: Block[];
  /** Earlier versions, newest first. */
  history: NoteVersion[];
  summary?: NoteAiSummary;
}

/** What the list needs: enough text to search by word without loading every note. */
export interface NoteListItem {
  id: string;
  title: string;
  /** The note's text as plain lines, for search and the preview line. */
  text: string;
  tags: string[];
  folder?: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  spokenSeconds: number;
  words: number;
}

/** What a new note can start with; everything else is filled in by the store. */
export interface NoteInput {
  title?: string;
  blocks?: Block[];
  tags?: string[];
  folder?: string;
  spokenSeconds?: number;
  /** Dictated blocks to keep as the untouched original. */
  original?: Block[];
}

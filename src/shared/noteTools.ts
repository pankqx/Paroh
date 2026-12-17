import type { Block, BlockType } from './types/Note';

/**
 * The Notepad's AI tools, run by a local model through Ollama. The renderer sends only the note's
 * title and lines (the narrow binding from architecture.md §AI Integration & Privacy); the reply comes
 * back as data the person previews before anything changes.
 */
export type NoteToolId = 'cleanup' | 'summary' | 'checklist' | 'tone' | 'actions' | 'title';
export type NoteTone = 'calm' | 'professional' | 'casual' | 'concise' | 'detailed';

export const NOTE_TOOLS: readonly { id: NoteToolId; label: string; hint: string }[] = [
  { id: 'cleanup', label: 'Clean up dictation', hint: 'Fixes punctuation and capitals, drops the ums. Keeps your words and lists.' },
  { id: 'summary', label: 'Summarise', hint: 'Two or three sentences and the key points.' },
  { id: 'checklist', label: 'Make a checklist', hint: 'Turns the note into things to tick off.' },
  { id: 'tone', label: 'Rewrite tone', hint: 'The same facts, in a different voice.' },
  { id: 'actions', label: 'Action items', hint: 'Only the things someone has to do, with when if you said it.' },
  { id: 'title', label: 'Title and tags', hint: 'A few titles to pick from and topic tags.' },
];

export const NOTE_TONES: readonly { id: NoteTone; label: string }[] = [
  { id: 'calm', label: 'Calm' },
  { id: 'professional', label: 'Professional' },
  { id: 'casual', label: 'Casual' },
  { id: 'concise', label: 'Concise' },
  { id: 'detailed', label: 'Detailed' },
];

/** What leaves the renderer for a tool: the note's words and nothing else. */
export interface NoteToolInput {
  title: string;
  blocks: { type: BlockType; text: string; checked?: boolean }[];
}

export type NoteToolResult =
  | { kind: 'blocks'; blocks: Block[]; model: string }
  | { kind: 'summary'; text: string; points: string[]; model: string }
  | { kind: 'items'; items: string[]; model: string }
  | { kind: 'title'; titles: string[]; tags: string[]; model: string };

export interface LocalAiStatus {
  /** The Notepad AI switch in Settings. */
  enabled: boolean;
  /** Ollama answered on this computer. */
  reachable: boolean;
  /** Models that can chat (embedding models left out). */
  models: string[];
  /** The model the tools will use. */
  model: string | null;
  error?: string;
}

export function toolInput(title: string, blocks: readonly Block[]): NoteToolInput {
  // The model reads words only: photo and video lines stay out (whole-note changes keep them, see keepMedia).
  return { title, blocks: blocks.filter((b) => b.type !== 'media' && b.text.trim()).map((b) => ({ type: b.type, text: b.text, ...(b.type === 'todo' ? { checked: !!b.checked } : {}) })) };
}

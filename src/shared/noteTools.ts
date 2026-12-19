import type { Block, BlockType } from './types/Note';
import { OBJECT_TYPES } from './noteBlocks';

/**
 * The Notepad's AI tools, run by a local model through Ollama. The renderer sends only the note's
 * title and lines (the narrow binding from architecture.md §AI Integration & Privacy); the reply comes
 * back as data the person previews before anything changes.
 */
export type NoteToolId = 'polish' | 'cleanup' | 'summary' | 'checklist' | 'tone' | 'actions' | 'title';
export type NoteTone = 'calm' | 'professional' | 'casual' | 'concise' | 'detailed';
/** How "Make it beautiful" rewrites: always your story and your facts, told better. */
export type PolishStyle = 'story' | 'clear' | 'warm' | 'poetic' | 'tidy';
/** The extra choice a tool takes: a tone for "Rewrite tone", a style for "Make it beautiful". */
export type ToolStyle = NoteTone | PolishStyle;

export const NOTE_TOOLS: readonly { id: NoteToolId; label: string; hint: string }[] = [
  { id: 'polish', label: 'Make it beautiful', hint: 'Rewrites it to read like a good story, in your voice, with nothing made up.' },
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

export const POLISH_STYLES: readonly { id: PolishStyle; label: string; hint: string }[] = [
  { id: 'story', label: 'Story', hint: 'Flows like a well told story, with a clear start, middle and end.' },
  { id: 'clear', label: 'Clear', hint: 'Plain, smooth sentences. Easy to read back in a year.' },
  { id: 'warm', label: 'Warm', hint: 'Gentle and heartfelt, like a letter to yourself.' },
  { id: 'poetic', label: 'Poetic', hint: 'A little more vivid and lyrical, still true to what happened.' },
  { id: 'tidy', label: 'Light touch', hint: 'Only fixes grammar, punctuation and flow. Keeps almost every word.' },
];

/** Whether a style is one the tool knows: tones for "Rewrite tone", styles for "Make it beautiful". */
export function isToolStyle(tool: NoteToolId, style: unknown): style is ToolStyle {
  const list: readonly { id: string }[] = tool === 'polish' ? POLISH_STYLES : NOTE_TONES;
  return list.some((s) => s.id === style);
}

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
  return { title, blocks: blocks.filter((b) => !OBJECT_TYPES.includes(b.type) && b.text.trim()).map((b) => ({ type: b.type, text: b.text, ...(b.type === 'todo' ? { checked: !!b.checked } : {}) })) };
}

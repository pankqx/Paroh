/**
 * Local AI through Ollama on this computer: which model does which job, and what the Ask panel, search
 * by meaning, code help and AI mind maps send back and forth. Every call is refused unless its switch is on.
 */

export type ModelRole = 'chat' | 'embed' | 'quick' | 'code';

export const MODEL_ROLES: readonly { id: ModelRole; label: string; suggested: string; embedding: boolean }[] = [
  { id: 'chat', label: 'Writing & chat', suggested: 'qwen3.5:4b', embedding: false },
  { id: 'embed', label: 'Ask my notes', suggested: 'nomic-embed-text', embedding: true },
  { id: 'quick', label: 'Quick suggestions', suggested: 'qwen2.5-coder:1.5b', embedding: false },
  { id: 'code', label: 'Code blocks', suggested: 'qwen2.5-coder:7b', embedding: false },
];

export function isModelRole(x: unknown): x is ModelRole {
  return MODEL_ROLES.some((r) => r.id === x);
}

export interface ModelsView {
  reachable: boolean;
  error?: string;
  /** Everything `ollama list` shows. */
  installed: { name: string; embedding: boolean; coder: boolean }[];
  /** The model each job will use: the one picked in Settings, or the best installed fit, or null. */
  roles: Record<ModelRole, string | null>;
  /** What was picked in Settings (null: Paroh chooses). */
  picked: Partial<Record<ModelRole, string>>;
}

export type SourceKind = 'entry' | 'note' | 'page';

/** Something in the vault a search or an answer points at. */
export interface SourceRef {
  kind: SourceKind;
  /** Entry date, note id or page id. */
  id: string;
  title: string;
  /** The passage that matched. */
  snippet: string;
  /** For entries, the day; for notes and pages, when they last changed. */
  when?: string;
}

export interface MeaningHit extends SourceRef {
  /** Cosine similarity, 0–1. */
  score: number;
}

export interface IndexStatus {
  state: 'off' | 'idle' | 'indexing' | 'ready' | 'error';
  model: string | null;
  /** Sources read this run, out of those that changed. */
  done: number;
  total: number;
  /** Passages in the index. */
  passages: number;
  message?: string;
}

/** One turn of an earlier exchange, so follow-up questions make sense. */
export interface AskTurn {
  question: string;
  answer: string;
}

/** Streamed from main while an answer is written. */
export type AskEvent =
  | { askId: string; type: 'sources'; sources: (SourceRef & { n: number })[] }
  | { askId: string; type: 'token'; text: string }
  | { askId: string; type: 'done'; model: string }
  | { askId: string; type: 'error'; message: string };

export type CodeHelpKind = 'explain' | 'fix';

export interface CodeFix {
  code: string;
  changes: string[];
  model: string;
}

/** A mind map the model suggests: the idea and up to two levels of branches. */
export interface MindTree {
  title: string;
  children: { title: string; children?: { title: string }[] }[];
}

/** Limits on what the renderer can send, so a bad call can't tie the model up for minutes. */
export const AI_LIMITS = { question: 2000, history: 4, code: 20_000, idea: 500 } as const;

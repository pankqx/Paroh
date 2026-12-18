/**
 * Every AI feature, each with its own switch in Settings, all off by default (feature-specifications.md §12).
 * `leavesDevice` is the one sentence shown next to the switch saying exactly what, if anything, leaves this computer.
 */
export interface AiFeature {
  id: AiFeatureId;
  label: string;
  leavesDevice: string;
}

export type AiFeatureId = 'editors-note' | 'transcription' | 'notepad-ai' | 'ask-notes' | 'code-help' | 'board-ai' | 'read-aloud';

export const AI_FEATURES: readonly AiFeature[] = [
  {
    id: 'editors-note',
    label: "Editor's Note in Chapters",
    leavesDevice:
      "Only when you ask for a note, that month's entry text, moods and tags are sent to Anthropic's Claude API with your own API key. Audio, other months and everything else stay here.",
  },
  {
    id: 'transcription',
    label: 'Transcribe recordings on this computer',
    leavesDevice:
      'Nothing about you leaves this computer. Paroh downloads a speech model from Hugging Face once, then turns recordings into text here, offline.',
  },
  {
    id: 'notepad-ai',
    label: 'Writing AI with Ollama: Make it beautiful, clean up, summarise',
    leavesDevice:
      'Nothing leaves this computer. When you run a tool, that one entry or note is sent to Ollama on this computer (127.0.0.1) and the answer comes back to you to keep or discard.',
  },
  {
    id: 'ask-notes',
    label: 'Ask Paroh and search by meaning',
    leavesDevice:
      'Nothing leaves this computer. Your journal, notes and pages are read by Ollama on this computer (127.0.0.1) to build a search-by-meaning index, kept in Paroh’s app folder and never in your vault. A question and the passages that answer it go to the same local model.',
  },
  {
    id: 'code-help',
    label: 'Coder models in code blocks',
    leavesDevice: 'Nothing leaves this computer. Only the code block you ask about is sent to Ollama on this computer (127.0.0.1).',
  },
  {
    id: 'board-ai',
    label: 'AI mind maps on Boards',
    leavesDevice: 'Nothing leaves this computer. Only the idea you type is sent to Ollama on this computer (127.0.0.1); the branches come back as a mind map you can change.',
  },
  {
    id: 'read-aloud',
    label: 'Read aloud with a neural voice',
    leavesDevice:
      'Nothing about you leaves this computer. Paroh downloads the Kokoro voice (about 100 MB) from Hugging Face and its pronunciation dictionaries from GitHub once, then speaks here, offline. The system voice needs no download.',
  },
];

/** The switches that use Ollama; the choice of models shows when any of them is on. */
export const OLLAMA_FEATURES: readonly AiFeatureId[] = ['notepad-ai', 'ask-notes', 'code-help', 'board-ai'];

export function isAiFeatureId(id: unknown): id is AiFeatureId {
  return AI_FEATURES.some((f) => f.id === id);
}

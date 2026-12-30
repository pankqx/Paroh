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
    id: 'read-aloud',
    label: 'Read aloud with a neural voice',
    leavesDevice:
      'Nothing about you leaves this computer. Paroh downloads the Kokoro voice (about 100 MB) from Hugging Face and its pronunciation dictionaries from GitHub once, then speaks here, offline. The system voice needs no download.',
  },
];

/**
 * The features that used Ollama (a local language model): Make it beautiful, the Notes AI tools, Ask Paroh and
 * search by meaning, code help and AI mind maps. Taken out of Paroh in 0.1.6 at the person's request: they are
 * no longer listed, no switch turns them on, and the main process refuses them even when an older settings
 * file still says on (`aiFeatureEnabled`). Voice (transcription, read aloud) runs its own small models and stays.
 */
export const RETIRED_AI_FEATURES: readonly AiFeatureId[] = ['notepad-ai', 'ask-notes', 'code-help', 'board-ai'];

/** No feature uses Ollama any more; kept so older code that asks reads "none". */
export const OLLAMA_FEATURES: readonly AiFeatureId[] = [];

/** A feature that can still be switched on. */
export function isAiFeatureId(id: unknown): id is AiFeatureId {
  return AI_FEATURES.some((f) => f.id === id);
}

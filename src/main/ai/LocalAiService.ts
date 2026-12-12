import { BLOCK_TYPES } from '../../shared/noteBlocks';
import { NOTE_TONES, NOTE_TOOLS, type LocalAiStatus, type NoteTone, type NoteToolId, type NoteToolInput, type NoteToolResult } from '../../shared/noteTools';
import { err, type Result } from '../../shared/types/Result';
import { pickChatModel, type OllamaClient } from './OllamaClient';
import { runNoteTool } from './notepadTools';

const MAX_BLOCKS = 2000;

/**
 * The Notepad's AI tools on a local model. Checks its switch on every call, runs one tool at a time,
 * and can be stopped.
 */
export class LocalAiService {
  private running: AbortController | null = null;

  constructor(
    private client: OllamaClient,
    private enabled: () => Promise<boolean>,
  ) {}

  async status(wanted?: string | null): Promise<LocalAiStatus> {
    const enabled = await this.enabled();
    const models = await this.client.models();
    if (!models.ok) return { enabled, reachable: false, models: [], model: null, error: models.error };
    const chat = models.value.filter((m) => !m.embedding).map((m) => m.name);
    const model = pickChatModel(models.value, wanted);
    return { enabled, reachable: true, models: chat, model, ...(model ? {} : { error: 'Ollama has no chat model yet. Run “ollama pull qwen3.5:4b”.' }) };
  }

  async run(tool: NoteToolId, input: NoteToolInput, tone?: NoteTone, wanted?: string | null): Promise<Result<NoteToolResult>> {
    if (!NOTE_TOOLS.some((t) => t.id === tool)) return err('That is not one of the Notepad tools.');
    if (tone !== undefined && !NOTE_TONES.some((t) => t.id === tone)) return err('That tone is not one Paroh knows.');
    const problem = checkInput(input);
    if (problem) return err(problem);
    if (!(await this.enabled())) return err('Turn on Notepad AI in Settings first.');
    const s = await this.status(wanted);
    if (!s.reachable) return err(s.error ?? 'Ollama is not running on this computer.');
    if (!s.model) return err(s.error ?? 'Ollama has no chat model yet.');
    this.running?.abort();
    const controller = new AbortController();
    this.running = controller;
    try {
      return await runNoteTool({ client: this.client, model: s.model, tool, input, tone, signal: controller.signal });
    } finally {
      if (this.running === controller) this.running = null;
    }
  }

  cancel(): void {
    this.running?.abort();
    this.running = null;
  }
}

function checkInput(input: NoteToolInput): string | null {
  if (!input || typeof input !== 'object' || typeof input.title !== 'string' || !Array.isArray(input.blocks)) return 'That note could not be read.';
  if (input.blocks.length > MAX_BLOCKS) return 'That note is too long for the local model. Split it first.';
  const ok = input.blocks.every((b) => b && typeof b.text === 'string' && BLOCK_TYPES.includes(b.type));
  return ok ? null : 'That note could not be read.';
}

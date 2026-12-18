import { blocksToMarkdown, markdownToBlocks } from '../../../shared/noteMarkdown';
import { toolInput, type PolishStyle } from '../../../shared/noteTools';
import type { Result } from '../../../shared/types/Result';

/**
 * "Make it beautiful" for the journal. The entry is cut into runs of writing, separated by the things
 * the model must never touch (photos, videos, audio, code), so every picture stays exactly where you
 * put it. Each run of writing is sent to Ollama on this computer and comes back rewritten.
 */
export interface Segment {
  /** True for a photo, a video, a recording, a code block or a divider: kept exactly as it is. */
  fixed: boolean;
  markdown: string;
}

const FIXED_LINE = /^\s*(!\[[^\]]*\]\([^)]*\)|<(img|video|audio|iframe|figure|source)\b[^>]*>.*|(-{3,}|\*{3,}|_{3,}))\s*$/i;

/** Splits an entry's Markdown into writing and fixed parts, in order. Exported for tests. */
export function splitForPolish(markdown: string): Segment[] {
  const out: Segment[] = [];
  const add = (fixed: boolean, text: string) => {
    const last = out[out.length - 1];
    if (last && last.fixed === fixed) last.markdown += `\n${text}`;
    else out.push({ fixed, markdown: text });
  };
  let fence: string | null = null;
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      add(true, line);
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      continue;
    }
    if (m) {
      fence = m[1];
      add(true, line);
      continue;
    }
    // A blank line belongs to whatever came before it, so paragraphs stay apart when joined again.
    if (!line.trim()) {
      if (out.length) add(out[out.length - 1].fixed, line);
      continue;
    }
    add(FIXED_LINE.test(line), line);
  }
  return out.map((s) => ({ ...s, markdown: s.markdown.replace(/^\n+|\n+$/g, '') })).filter((s) => s.markdown.trim());
}

/** True when there is something to rewrite: at least a few words outside photos and code. */
export function hasWriting(markdown: string): boolean {
  return splitForPolish(markdown).some((s) => !s.fixed && /\p{L}{2,}.*\p{L}{2,}/su.test(s.markdown));
}

export type Polisher = (input: ReturnType<typeof toolInput>, style: PolishStyle) => Promise<Result<{ blocks: Parameters<typeof blocksToMarkdown>[0]; model: string }>>;

/**
 * Rewrites every run of writing and puts the entry back together. Stops at the first failure and
 * returns its reason, so nothing is half changed.
 */
export async function polishMarkdown(markdown: string, title: string, style: PolishStyle, polish: Polisher, isCancelled: () => boolean = () => false): Promise<Result<{ markdown: string; model: string }>> {
  const parts = splitForPolish(markdown);
  const out: string[] = [];
  let model = '';
  for (const part of parts) {
    if (part.fixed || !part.markdown.trim()) {
      out.push(part.markdown);
      continue;
    }
    const blocks = markdownToBlocks(part.markdown);
    if (!blocks.some((b) => b.text.trim())) {
      out.push(part.markdown);
      continue;
    }
    const r = await polish(toolInput(title, blocks), style);
    if (isCancelled()) return { ok: false, error: 'Stopped.' };
    if (!r.ok) return r;
    model = r.value.model;
    out.push(blocksToMarkdown(r.value.blocks).trim());
  }
  return { ok: true, value: { markdown: out.join('\n\n'), model } };
}

export const POLISH_STYLE_KEY = 'paroh.polish.style';

import { isMediaPath } from './media';
import { newBlock, olNumber } from './noteBlocks';
import type { Block, BlockType } from './types/Note';

/**
 * A note's body as plain Markdown, and back. The format is deliberately small: paragraphs, `##` headings,
 * numbered and bulleted lists, `- [ ]` checkboxes, `>` quotes and photos or videos as `![caption](media/…)`
 * on a line of their own. Text the AI wrote starts with `✦ ` after
 * its list marker, so the file itself says which lines came from the model.
 *
 * Anything a person writes in another editor still opens: other Markdown becomes plain paragraphs.
 */

const AI = '✦ ';
/** Starts that would read as structure if a paragraph line began with them. */
const STRUCTURE_RE = /^\s{0,3}(#{1,6}\s|>|[-*+]\s|\d+[.)]\s)|^(\\|✦ )|^!\[|^```flow|^\[Board: /;
/** A photo or video line: `![caption](media/notes/…/file.jpg)`. */
const MEDIA_RE = /^!\[([^\]\n]*)\]\((media\/[^)\s]+)\)\s*$/;
const CHECKBOX_RE = /^\[( |x|X)\]\s/;
/** A board card: `[Board: caption](paroh:board/<id>)` on a line of its own. */
const BOARD_RE = /^\[Board: ([^\]\n]*)\]\(paroh:board\/([\w-]+)\)\s*$/;
/** A flow diagram starts with ```flow (and an optional caption after it) and ends at the next ```. */
const FLOW_START_RE = /^```flow\b ?(.*)$/;

function escapeText(text: string, inList: boolean): string {
  if (text.startsWith('\\') || text.startsWith(AI)) return `\\${text}`;
  if (inList && CHECKBOX_RE.test(text)) return `\\${text}`;
  return text;
}

function lineText(block: Block, inList: boolean): string {
  const text = escapeText(block.text, inList);
  return block.ai ? `${AI}${text}` : text;
}

export function blocksToMarkdown(blocks: readonly Block[]): string {
  const out: string[] = [];
  let previous: BlockType | null = null;
  blocks.forEach((b, i) => {
    // Items of one list sit on consecutive lines; everything else is separated by a blank line.
    const tight = previous !== null && previous === b.type && (b.type === 'ol' || b.type === 'ul' || b.type === 'todo');
    if (previous !== null && !tight) out.push('');
    previous = b.type;
    const lines = b.text.split('\n');
    switch (b.type) {
      case 'h':
        out.push(`## ${lineText({ ...b, text: b.text.replace(/\s*\n\s*/g, ' ') }, false)}`);
        break;
      case 'ol':
      case 'ul':
      case 'todo': {
        const lead = b.type === 'ol' ? `${olNumber(blocks, i)}. ` : b.type === 'ul' ? '- ' : `- [${b.checked ? 'x' : ' '}] `;
        const [first, ...rest] = lines;
        out.push(`${lead}${lineText({ ...b, text: first }, true)}`);
        // Extra lines of one item are indented so they stay inside it.
        for (const line of rest) if (line.trim()) out.push(`   ${line}`);
        break;
      }
      case 'quote':
        lines.forEach((line, n) => out.push(`> ${n === 0 ? lineText({ ...b, text: line }, false) : line}`.trimEnd()));
        break;
      case 'flow': {
        // A fence in the diagram's own text would end it early, so it is broken up.
        const caption = b.text.replace(/\s*\n\s*/g, ' ').trim();
        out.push(`\`\`\`flow${caption ? ` ${caption}` : ''}`);
        for (const line of (b.src ?? '').split('\n')) out.push(line.replace(/^```/, '`\u200b``'));
        out.push('```');
        break;
      }
      case 'board':
        out.push(`[Board: ${b.text.replace(/\s*\n\s*/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')')}](paroh:board/${b.src ?? ''})`);
        break;
      case 'media':
        // Square brackets would end the caption early, so they become round ones.
        out.push(`![${b.text.replace(/\s*\n\s*/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')')}](${b.src ?? ''})`);
        break;
      default:
        lines.forEach((line, n) => {
          const safe = STRUCTURE_RE.test(line) ? `\\${line}` : line;
          out.push(n === 0 && b.ai ? `${AI}${safe}` : safe);
        });
    }
  });
  return out.join('\n');
}

/** Splits `✦ ` and `\` escapes off a line of text. */
function readText(raw: string): { text: string; ai: boolean } {
  if (raw.startsWith('\\')) return { text: raw.slice(1), ai: false };
  if (raw.startsWith(AI)) {
    const rest = raw.slice(AI.length);
    return { text: rest.startsWith('\\') ? rest.slice(1) : rest, ai: true };
  }
  return { text: raw, ai: false };
}

export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  // The block that a following plain line continues, if any.
  let open: Block | null = null;

  const push = (type: BlockType, raw: string, checked?: boolean): Block => {
    const { text, ai } = readText(raw);
    const block = newBlock(type, text, { ai, checked });
    blocks.push(block);
    return block;
  };

  let flow: Block | null = null;
  let flowStarted = false;
  for (const line of lines) {
    // Inside a flow diagram every line is the diagram's, blank ones too, until the closing fence.
    if (flow) {
      if (/^```\s*$/.test(line)) flow = null;
      else flow.src = flowStarted ? `${flow.src ?? ''}\n${line}` : line;
      if (flow) flowStarted = true;
      continue;
    }
    let f: RegExpExecArray | null;
    if ((f = FLOW_START_RE.exec(line))) {
      flow = newBlock('flow', f[1].trim(), { src: '' });
      flowStarted = false;
      blocks.push(flow);
      open = null;
      continue;
    }
    if ((f = BOARD_RE.exec(line))) {
      blocks.push(newBlock('board', f[1].trim(), { src: f[2] }));
      open = null;
      continue;
    }
    if (!line.trim()) {
      open = null;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = MEDIA_RE.exec(line)) && isMediaPath(m[2])) {
      blocks.push(newBlock('media', m[1].trim(), { src: m[2] }));
      open = null;
    } else if ((m = /^#{1,6}\s+(.*)$/.exec(line))) {
      push('h', m[1].trim());
      open = null;
    } else if ((m = /^\s{0,3}[-*+]\s+\[( |x|X)\]\s?(.*)$/.exec(line))) {
      open = push('todo', m[2], m[1] !== ' ');
    } else if ((m = /^\s{0,3}[-*+]\s+(.*)$/.exec(line))) {
      open = push('ul', m[1]);
    } else if ((m = /^\s{0,3}\d+[.)]\s+(.*)$/.exec(line))) {
      open = push('ol', m[1]);
    } else if ((m = /^\s{0,3}>\s?(.*)$/.exec(line))) {
      if (open?.type === 'quote') open.text += `\n${m[1]}`;
      else open = push('quote', m[1]);
    } else if (open && (open.type === 'ol' || open.type === 'ul' || open.type === 'todo') && /^\s{2,}/.test(line)) {
      open.text += `\n${line.trim()}`;
    } else if (open?.type === 'p') {
      open.text += `\n${line.startsWith('\\') ? line.slice(1) : line}`;
    } else {
      open = push('p', line);
    }
  }
  return blocks;
}

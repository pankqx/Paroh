import { describe, expect, it } from 'vitest';
import { flowSvg, layoutFlow, parseFlow, FLOW_EXAMPLE } from '../../src/shared/flowDiagram';
import { keepMedia, newBlock, plainText } from '../../src/shared/noteBlocks';
import { blocksToMarkdown, markdownToBlocks } from '../../src/shared/noteMarkdown';
import { toolInput } from '../../src/shared/noteTools';
import { backspaceAtStart, insertObjectBlocks, setBlockType } from '../../src/renderer/domain/noteEditing';
import { folderContents } from '../../src/renderer/features/notepad/NoteFiles';
import type { BoardCard } from '../../src/renderer/features/notepad/NoteBoard';
import { DEFAULT_WRITING, parseWritingStyle, writingStyleProps } from '../../src/renderer/features/notepad/writingStyle';
import type { Block } from '../../src/shared/types/Note';

const shape = (blocks: Block[]) => blocks.map(({ type, text, src }) => (src !== undefined ? { type, text, src } : { type, text }));

describe('flow diagrams from text', () => {
  it('reads chains, shapes and arrow labels, one box per name', () => {
    const g = parseFlow(FLOW_EXAMPLE);
    expect(g.nodes.map((n) => [n.label, n.shape])).toEqual([
      ['Idea', 'box'],
      ['Plan', 'box'],
      ['Build', 'box'],
      ['Ready?', 'diamond'],
      ['Ship it', 'round'],
    ]);
    expect(g.edges.map((e) => `${e.from}>${e.to}:${e.label}`)).toEqual(['n0>n1:', 'n1>n2:', 'n1>n3:', 'n3>n4:yes', 'n3>n1:no']);
  });

  it('keeps hyphenated words whole and allows ; and a sideways first line', () => {
    const g = parseFlow('right\nFollow-up -> Done; A->B');
    expect(g.direction).toBe('right');
    expect(g.nodes.map((n) => n.label)).toEqual(['Follow-up', 'Done', 'A', 'B']);
  });

  it('puts each box below the boxes that point to it, and loops back without moving them', () => {
    const l = layoutFlow(parseFlow(FLOW_EXAMPLE));
    const rank = Object.fromEntries(l.nodes.map((n) => [n.label, n.rank]));
    expect(rank).toEqual({ Idea: 0, Plan: 1, Build: 2, 'Ready?': 2, 'Ship it': 3 });
    expect(l.edges.find((e) => e.label === 'no')?.back).toBe(true);
    expect(l.width).toBeGreaterThan(0);
  });

  it('draws escaped text only, and nothing for an empty diagram', () => {
    const { svg } = flowSvg('<script>x</script> -> "b" & c');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&quot;b&quot; &amp; c');
    expect(flowSvg('   \n# a comment').empty).toBe(true);
  });
});

describe('flow diagrams and board cards in a note', () => {
  it('are saved as Markdown and read back the same', () => {
    const blocks = [newBlock('p', 'Before'), newBlock('flow', 'How it ships', { src: 'A -> B\n\nB -> C' }), newBlock('board', 'Trip plan [draft]', { src: 'board-123' }), newBlock('p', 'After')];
    const md = blocksToMarkdown(blocks);
    expect(md).toContain('```flow How it ships\nA -> B\n\nB -> C\n```');
    expect(md).toContain('[Board: Trip plan (draft)](paroh:board/board-123)');
    expect(shape(markdownToBlocks(md))).toEqual([
      { type: 'p', text: 'Before' },
      { type: 'flow', text: 'How it ships', src: 'A -> B\n\nB -> C' },
      { type: 'board', text: 'Trip plan (draft)', src: 'board-123' },
      { type: 'p', text: 'After' },
    ]);
  });

  it('keeps a typed line that only looks like one as text', () => {
    const blocks = [newBlock('p', '```flow is how I start'), newBlock('p', '[Board: x](paroh:board/y)')];
    expect(shape(markdownToBlocks(blocksToMarkdown(blocks)))).toEqual(shape(blocks));
  });

  it('are kept through an AI rewrite and left out of what the AI reads', () => {
    const flow = newBlock('flow', '', { src: 'A -> B' });
    const board = newBlock('board', 'Wall', { src: 'b1' });
    const kept = keepMedia([newBlock('p', 'hi'), flow, board], [newBlock('p', 'hello')]);
    expect(kept.map((b) => b.type)).toEqual(['p', 'flow', 'board']);
    expect(toolInput('t', [flow, board, newBlock('p', 'words')]).blocks).toEqual([{ type: 'p', text: 'words' }]);
    expect(plainText([board])).toBe('Board: Wall');
  });

  it('go in after the caret, are never restyled, and Backspace in an empty caption removes them', () => {
    const line = newBlock('p', 'one');
    const flow = newBlock('flow', '', { src: 'A -> B' });
    const edit = insertObjectBlocks([line], { id: line.id, offset: 3 }, [flow])!;
    expect(edit.blocks.map((b) => b.type)).toEqual(['p', 'flow', 'p']);
    expect(setBlockType(edit.blocks, flow.id, 'h')[1].type).toBe('flow');
    expect(backspaceAtStart(edit.blocks, flow.id)!.blocks.map((b) => b.type)).toEqual(['p', 'p']);
  });
});

const card = (id: string, folder: string, title = id, at = '2026-12-01T10:00:00Z'): BoardCard => ({ kind: 'note', id, title, text: '', folder, at, pinned: false, voice: false, tags: [] });

describe('the folder view', () => {
  const cards = [card('a', ''), card('b', 'Uni'), card('c', 'Uni/Sem 3/Maths', 'c', '2026-12-05T10:00:00Z'), card('d', 'Home')];
  it('shows the folders directly inside, with what they hold, then the files directly inside', () => {
    const top = folderContents(cards, ['Empty'], '', 'name');
    expect(top.folders.map((f) => [f.name, f.count])).toEqual([
      ['Empty', 0],
      ['Home', 1],
      ['Uni', 2],
    ]);
    expect(top.files.map((f) => f.id)).toEqual(['a']);
    const uni = folderContents(cards, [], 'Uni', 'name');
    expect(uni.folders.map((f) => f.path)).toEqual(['Uni/Sem 3']);
    expect(uni.files.map((f) => f.id)).toEqual(['b']);
  });
  it('sorts by the newest change inside when asked', () => {
    expect(folderContents(cards, [], '', 'recent').folders[0].name).toBe('Uni');
  });
});

describe('the page style for notes and pages', () => {
  it('opens at the defaults and mends bad values', () => {
    expect(parseWritingStyle(null)).toEqual(DEFAULT_WRITING);
    expect(parseWritingStyle('{"size":99,"paper":"wood","sheet":"a5","font":"hand"}')).toEqual({ size: 32, paper: 'plain', sheet: 'a5', font: 'hand' });
    expect(parseWritingStyle('{"size":3}').size).toBe(12);
  });
  it('becomes classes and a text size', () => {
    const p = writingStyleProps({ size: 20, paper: 'grid', sheet: 'a5', font: 'sans' });
    expect(p.className).toBe('ws paper-grid sheet-a5 wfont-sans');
    expect((p.style as Record<string, string>)['--ws-size']).toBe('20px');
  });
});

import { describe, expect, it } from 'vitest';
import { CaretDictation } from '../../../src/renderer/domain/dictation';
import { backspaceAtStart, deleteAtEnd, insertMediaBlocks, pasteLines, removeMedia, setBlockType, splitBlock } from '../../../src/renderer/domain/noteEditing';
import { keepMedia, newBlock, plainText, sanitizeBlocks } from '../../../src/shared/noteBlocks';
import { blocksToMarkdown, markdownToBlocks } from '../../../src/shared/noteMarkdown';
import { toolInput } from '../../../src/shared/noteTools';
import type { Block } from '../../../src/shared/types/Note';

const SRC = 'media/notes/2026-12-14-101010-ab12/beach.jpg';
const shape = (blocks: Block[]) => blocks.map(({ type, text, src }) => (src ? { type, text, src } : { type, text }));

describe('photos and videos in a note’s Markdown', () => {
  it('is a line of its own, with its caption, and reads back the same', () => {
    const blocks = [newBlock('p', 'Before'), newBlock('media', 'The beach [at noon]', { src: SRC }), newBlock('media', '', { src: 'media/notes/x/clip.webm' }), newBlock('p', 'After')];
    const md = blocksToMarkdown(blocks);
    expect(md).toBe(`Before\n\n![The beach (at noon)](${SRC})\n\n![](media/notes/x/clip.webm)\n\nAfter`);
    expect(shape(markdownToBlocks(md))).toEqual([
      { type: 'p', text: 'Before' },
      { type: 'media', text: 'The beach (at noon)', src: SRC },
      { type: 'media', text: '', src: 'media/notes/x/clip.webm' },
      { type: 'p', text: 'After' },
    ]);
  });

  it('only for files inside the vault’s media folder; a typed “![” stays text', () => {
    expect(shape(markdownToBlocks('![x](https://example.com/a.png)'))).toEqual([{ type: 'p', text: '![x](https://example.com/a.png)' }]);
    expect(shape(markdownToBlocks('![x](media/../secret.png)'))).toEqual([{ type: 'p', text: '![x](media/../secret.png)' }]);
    const typed = [newBlock('p', `![not a photo](${SRC})`)];
    expect(shape(markdownToBlocks(blocksToMarkdown(typed)))).toEqual([{ type: 'p', text: `![not a photo](${SRC})` }]);
  });

  it('counts for its caption in plain text, and the AI never sees or makes one', () => {
    const blocks = [newBlock('media', 'Sunset', { src: SRC }), newBlock('media', '', { src: SRC }), newBlock('p', 'Words')];
    expect(plainText(blocks)).toBe('Sunset\nWords');
    expect(toolInput('', blocks).blocks).toEqual([{ type: 'p', text: 'Words' }]);
    expect(shape(sanitizeBlocks([{ type: 'media', text: 'sneaky', src: SRC }]))).toEqual([{ type: 'p', text: 'sneaky' }]);
  });

  it('a whole-note change from the AI keeps the photos', () => {
    const photo = newBlock('media', 'Sunset', { src: SRC });
    const after = keepMedia([newBlock('p', 'old'), photo], [newBlock('p', 'new')]);
    expect(shape(after)).toEqual([
      { type: 'p', text: 'new' },
      { type: 'media', text: 'Sunset', src: SRC },
    ]);
    // Not doubled when the new blocks already have it.
    expect(keepMedia([photo], [photo])).toHaveLength(1);
  });
});

describe('editing around a photo', () => {
  const photo = () => newBlock('media', '', { src: SRC });

  it('goes after the line with the caret, with a line to keep writing on', () => {
    const a = newBlock('p', 'Hello');
    const e = insertMediaBlocks([a], { id: a.id, offset: 5 }, [SRC])!;
    expect(shape(e.blocks)).toEqual([{ type: 'p', text: 'Hello' }, { type: 'media', text: '', src: SRC }, { type: 'p', text: '' }]);
    expect(e.caret).toEqual({ id: e.blocks[2].id, offset: 0 });
    // An empty line is replaced rather than left above the photo.
    const empty = newBlock('p');
    expect(shape(insertMediaBlocks([empty], { id: empty.id, offset: 0 }, [SRC, SRC])!.blocks).map((b) => b.type)).toEqual(['media', 'media', 'p']);
  });

  it('Backspace never merges a photo into text', () => {
    const p = photo();
    const after = newBlock('p', 'Caption-less next line');
    // In an empty caption, the photo goes (Ctrl+Z brings it back).
    const gone = backspaceAtStart([newBlock('p', 'top'), p, after], p.id)!;
    expect(shape(gone.blocks).map((b) => b.type)).toEqual(['p', 'p']);
    // With a caption, nothing happens.
    expect(backspaceAtStart([{ ...p, text: 'Sunset' }], p.id)).toBeNull();
    // On the line after it, the caret moves into the caption and the text stays where it is.
    const moved = backspaceAtStart([p, after], after.id)!;
    expect(shape(moved.blocks)).toEqual(shape([p, after]));
    expect(moved.caret).toEqual({ id: p.id, offset: 0 });
    // An empty line after it simply goes.
    const blank = newBlock('p');
    expect(backspaceAtStart([p, blank], blank.id)!.blocks).toHaveLength(1);
  });

  it('Delete, the format buttons and Enter leave the photo as it is', () => {
    const p = photo();
    const line = newBlock('p', 'text');
    expect(deleteAtEnd([line, p], line.id)).toBeNull();
    expect(deleteAtEnd([p, line], p.id)).toBeNull();
    expect(setBlockType([p], p.id, 'ol')[0]).toMatchObject({ type: 'media', src: SRC });
    const split = splitBlock([{ ...p, text: 'Sun set' }], { id: p.id, offset: 3 });
    expect(shape(split.blocks)).toEqual([{ type: 'media', text: 'Sun', src: SRC }, { type: 'p', text: ' set' }]);
  });

  it('lines pasted into a caption go below the photo', () => {
    const p = { ...photo(), text: 'Sunset' };
    const e = pasteLines([p], { id: p.id, offset: 0 }, '- one\n- two')!;
    expect(shape(e.blocks)).toEqual([{ type: 'media', text: 'Sunset', src: SRC }, { type: 'ul', text: 'one' }, { type: 'ul', text: 'two' }]);
  });

  it('the remove button takes it out', () => {
    const p = photo();
    const a = newBlock('p', 'a');
    expect(shape(removeMedia([a, p], p.id)!.blocks)).toEqual([{ type: 'p', text: 'a' }]);
    expect(removeMedia([a], a.id)).toBeNull();
  });

  it('dictating into a caption writes the caption; a spoken list starts after the photo', () => {
    const p = photo();
    const cd = new CaretDictation();
    const e = cd.phrase([p], { id: p.id, offset: 0 }, 'sunset at the beach')!;
    expect(shape(e.blocks)).toEqual([{ type: 'media', text: 'Sunset at the beach', src: SRC }]);
    const listed = cd.phrase(e.blocks, e.caret, 'bullet point bring towels')!;
    expect(shape(listed.blocks)).toEqual([{ type: 'media', text: 'Sunset at the beach', src: SRC }, { type: 'ul', text: 'Bring towels' }]);
  });
});

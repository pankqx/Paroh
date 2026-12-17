import { describe, expect, it } from 'vitest';
import { CaretDictation, nextListNumber, phraseIntoTitle, type DictationEdit } from '../../../src/renderer/domain/dictation';
import type { Block } from '../../../src/shared/types/Note';

const b = (id: string, text: string, type: Block['type'] = 'p'): Block => ({ id, type, text });
const texts = (e: DictationEdit | null) => e?.blocks.map((x) => (x.type === 'p' ? x.text : `${x.type}:${x.text}`));

describe('dictating at the cursor', () => {
  it('writes where the cursor is, not at the end of the note', () => {
    const d = new CaretDictation();
    const blocks = [b('a', 'Shopping list'), b('b', 'Call home tonight')];
    const e = d.phrase(blocks, { id: 'a', offset: 'Shopping list'.length }, ' for Saturday.');
    expect(texts(e)).toEqual(['Shopping list for Saturday.', 'Call home tonight']);
    expect(e!.caret).toEqual({ id: 'a', offset: 'Shopping list for Saturday.'.length });
  });

  it('drops words into the middle of a line with the spaces right', () => {
    const d = new CaretDictation();
    const e = d.phrase([b('a', 'Meet at noon')], { id: 'a', offset: 'Meet'.length }, 'Ravi and Merel');
    expect(texts(e)).toEqual(['Meet Ravi and Merel at noon']);
    expect(e!.caret.offset).toBe('Meet Ravi and Merel'.length);
  });

  it('keeps spoken commands: a new line, a list, a comma replacing the guess', () => {
    const d = new CaretDictation();
    let blocks = [b('a', '')];
    let e = d.phrase(blocks, { id: 'a', offset: 0 }, 'Things to pack, bullet point charger');
    expect(texts(e)).toEqual(['Things to pack', 'ul:Charger']);
    e = d.phrase(e!.blocks, e!.caret, 'next laptop.');
    expect(texts(e)).toEqual(['Things to pack', 'ul:Charger', 'ul:Laptop.']);
    blocks = e!.blocks;
    // A tapped comma right where the model put its full stop replaces it.
    e = d.action(blocks, e!.caret, { kind: 'punct', value: ',' });
    expect(texts(e)).toEqual(['Things to pack', 'ul:Charger', 'ul:Laptop,']);
  });

  it('splits the line at the cursor for a new paragraph', () => {
    const d = new CaretDictation();
    const e = d.action([b('a', 'First part second part')], { id: 'a', offset: 'First part'.length }, { kind: 'act', value: 'para' });
    expect(texts(e)).toEqual(['First part', 'Second part'.replace('S', 's')]);
    expect(e!.caret).toEqual({ id: e!.blocks[1].id, offset: 0 });
  });

  it('starts a heading line and carries on in a paragraph after it', () => {
    const d = new CaretDictation();
    const e = d.phrase([b('a', '')], { id: 'a', offset: 0 }, 'Heading weekly review');
    expect(texts(e)).toEqual(['h:Weekly review', '']);
    expect(e!.caret).toEqual({ id: e!.blocks[1].id, offset: 0 });
  });

  it('falls back to the end of the note when the cursor line is gone', () => {
    const d = new CaretDictation();
    const e = d.phrase([b('a', 'One.')], { id: 'missing', offset: 3 }, 'Two.');
    expect(texts(e)).toEqual(['One. Two.']);
  });

  it('ignores silence and leaves undo to the editor', () => {
    const d = new CaretDictation();
    expect(d.phrase([b('a', '')], { id: 'a', offset: 0 }, '  [Music]  ')).toBeNull();
    expect(d.action([b('a', 'x')], { id: 'a', offset: 1 }, { kind: 'undo' })).toBeNull();
  });

  it('numbers the next list item from the cursor line', () => {
    const blocks = [b('a', 'Intro'), b('b', 'One', 'ol'), b('c', 'Two', 'ol'), b('d', '', 'ol')];
    expect(nextListNumber(blocks, 'c')).toBe(3);
    expect(nextListNumber(blocks, 'd')).toBe(3);
    expect(nextListNumber(blocks, 'a')).toBe(1);
  });
});

describe('dictating into the title', () => {
  it('writes the words into the title, and a spoken break hands the rest to the note', () => {
    expect(phraseIntoTitle('', 0, 'plans for today.')).toEqual({ title: 'Plans for today', caret: 15, rest: null });
    const r = phraseIntoTitle('Plans', 5, 'for today new line buy milk');
    expect(r.title).toBe('Plans for today');
    expect(r.rest).toBe('new line buy milk');
  });

  it('keeps punctuation said aloud, and text after the cursor', () => {
    expect(phraseIntoTitle('Trip', 4, 'Goa comma Pune').title).toBe('Trip Goa, Pune');
    expect(phraseIntoTitle('Trip notes', 4, 'to Goa').title).toBe('Trip to Goa notes');
  });
});

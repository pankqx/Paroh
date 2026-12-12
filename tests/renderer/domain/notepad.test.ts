import { describe, expect, it } from 'vitest';
import { cleanTranscript, DictationDoc } from '../../../src/renderer/domain/dictation';
import { appendBlocks, backspaceAtStart, deleteAtEnd, detectShortcut, pasteLines, prependBlocks, setBlockType, splitBlock, typeInto } from '../../../src/renderer/domain/noteEditing';
import { newBlock, plainText, sanitizeBlocks, titleOf } from '../../../src/shared/noteBlocks';
import type { Block } from '../../../src/shared/types/Note';

const shape = (blocks: Block[]) => blocks.map((b) => (b.type === 'todo' ? `${b.type}${b.checked ? '[x]' : '[ ]'}:${b.text}` : `${b.type}:${b.text}`));

describe('dictation', () => {
  it('writes phrases into the current line and starts sentences with a capital', () => {
    const d = new DictationDoc();
    d.commit(' finish the demo before the review.');
    d.commit(' And call the lab about Friday.');
    expect(shape(d.result())).toEqual(['p:Finish the demo before the review. And call the lab about Friday.']);
  });

  it('lets a tapped symbol replace the punctuation the model guessed', () => {
    const d = new DictationDoc();
    d.commit('Finish the demo.');
    d.action({ kind: 'punct', value: ',' });
    d.commit(' And call the lab.');
    expect(shape(d.result())).toEqual(['p:Finish the demo, and call the lab.']);
  });

  it('builds a numbered list from the dock and numbers the next key', () => {
    const d = new DictationDoc();
    d.commit('Things for Friday.');
    d.action({ kind: 'act', value: 'ol' });
    expect(d.nextNumber()).toBe(1);
    d.commit('test the deb on Ubuntu');
    d.action({ kind: 'act', value: 'line' });
    expect(d.nextNumber()).toBe(2);
    d.commit('Record a walkthrough.');
    d.action({ kind: 'act', value: 'todo' });
    d.commit('book the lab');
    expect(shape(d.result())).toEqual(['p:Things for Friday.', 'ol:Test the deb on Ubuntu', 'ol:Record a walkthrough.', 'todo[ ]:Book the lab']);
  });

  it('understands spoken commands, even when Whisper punctuates them', () => {
    const d = new DictationDoc();
    d.commit('Groceries. New line.');
    d.commit('Bullet point. Coffee beans.');
    d.commit('Next. Oats, comma, curd.');
    expect(shape(d.result())).toEqual(['p:Groceries.', 'ul:Coffee beans.', 'ul:Oats, curd.']);
  });

  it('turns "number two" into the next item and "heading" into a heading', () => {
    const d = new DictationDoc();
    d.action({ kind: 'act', value: 'ol' });
    d.commit('first thing');
    d.commit('number two second thing');
    d.commit('heading Later');
    d.commit('rest of the text');
    expect(shape(d.result())).toEqual(['ol:First thing', 'ol:Second thing', 'h:Later', 'p:Rest of the text']);
  });

  it('can switch spoken commands off', () => {
    const d = new DictationDoc([], false);
    d.commit('say comma out loud');
    expect(shape(d.result())).toEqual(['p:Say comma out loud']);
  });

  it('undoes the last step', () => {
    const d = new DictationDoc();
    d.commit('Keep this.');
    d.commit('Not this.');
    d.action({ kind: 'undo' });
    expect(shape(d.result())).toEqual(['p:Keep this.']);
  });

  it('continues an existing note after its last line', () => {
    const d = new DictationDoc([newBlock('h', 'Plan'), newBlock('todo', 'one')]);
    d.commit('then this');
    expect(shape(d.result())).toEqual(['h:Plan', 'todo[ ]:one', 'p:Then this']);
  });

  it('drops the captions Whisper invents in silence', () => {
    expect(cleanTranscript(' [BLANK_AUDIO] ')).toBe('');
    expect(cleanTranscript('(upbeat music)')).toBe('');
    expect(cleanTranscript('Thank you.')).toBe('');
    expect(cleanTranscript('Thank you for the coffee.')).toBe('Thank you for the coffee.');
    expect(cleanTranscript(' Book the lab. [Music] ')).toBe('Book the lab.');
  });
});

describe('Notepad editing rules', () => {
  it('detects Markdown shortcuts at the start of a line', () => {
    expect(detectShortcut('1. milk')).toEqual({ type: 'ol', rest: 'milk' });
    expect(detectShortcut('- milk')).toEqual({ type: 'ul', rest: 'milk' });
    expect(detectShortcut('[] milk')).toEqual({ type: 'todo', rest: 'milk' });
    expect(detectShortcut('# Plan')).toEqual({ type: 'h', rest: 'Plan' });
    expect(detectShortcut('> said')).toEqual({ type: 'quote', rest: 'said' });
    expect(detectShortcut('-1 degrees')).toBeNull();
  });

  it('splits lines, continues lists and ends a list on an empty item', () => {
    const blocks = [newBlock('ol', 'first second')];
    const split = splitBlock(blocks, { id: blocks[0].id, offset: 5 });
    expect(shape(split.blocks)).toEqual(['ol:first', 'ol: second']);
    const empty = [newBlock('ul', '')];
    expect(shape(splitBlock(empty, { id: empty[0].id, offset: 0 }).blocks)).toEqual(['p:']);
    const heading = [newBlock('h', 'Title')];
    expect(shape(splitBlock(heading, { id: heading[0].id, offset: 5 }).blocks)).toEqual(['h:Title', 'p:']);
  });

  it('backspace first removes the style, then joins the line above', () => {
    const blocks = [newBlock('p', 'one'), newBlock('ul', 'two')];
    const unstyled = backspaceAtStart(blocks, blocks[1].id)!;
    expect(shape(unstyled.blocks)).toEqual(['p:one', 'p:two']);
    const joined = backspaceAtStart(unstyled.blocks, blocks[1].id)!;
    expect(shape(joined.blocks)).toEqual(['p:onetwo']);
    expect(joined.caret).toEqual({ id: blocks[0].id, offset: 3 });
    expect(backspaceAtStart(joined.blocks, blocks[0].id)).toBeNull();
    const two = [newBlock('p', 'a'), newBlock('p', 'b')];
    expect(shape(deleteAtEnd(two, two[0].id)!.blocks)).toEqual(['p:ab']);
    expect(deleteAtEnd(two, two[1].id)).toBeNull();
  });

  it('toggles a style off when pressed twice', () => {
    const blocks = [newBlock('p', 'x')];
    const once = setBlockType(blocks, blocks[0].id, 'todo');
    expect(shape(once)).toEqual(['todo[ ]:x']);
    expect(shape(setBlockType(once, blocks[0].id, 'todo'))).toEqual(['p:x']);
  });

  it('makes AI text yours once you edit it', () => {
    const blocks = [newBlock('p', 'model text', { ai: true })];
    expect(typeInto(blocks, blocks[0].id, 'my text').blocks[0].ai).toBeUndefined();
    const line = [newBlock('p', '')];
    const typed = typeInto(line, line[0].id, '- milk');
    expect(typed.shortcut).toBe(true);
    expect(shape(typed.blocks)).toEqual(['ul:milk']);
  });

  it('pastes several lines as proper lines at the caret', () => {
    const blocks = [newBlock('p', 'Before after')];
    const edit = pasteLines(blocks, { id: blocks[0].id, offset: 7 }, '- one\n- two')!;
    expect(shape(edit.blocks)).toEqual(['p:Before ', 'ul:one', 'ul:two', 'p:after']);
    expect(pasteLines(blocks, { id: blocks[0].id, offset: 0 }, 'single line')).toBeNull();
  });

  it('adds blocks at the end or the top without leaving a blank line behind', () => {
    const blocks = [newBlock('p', 'text'), newBlock('p', '')];
    expect(shape(appendBlocks(blocks, [newBlock('todo', 'a')]))).toEqual(['p:text', 'todo[ ]:a']);
    expect(shape(prependBlocks([newBlock('p', '')], [newBlock('h', 'Summary')]))).toEqual(['h:Summary']);
  });
});

describe('note blocks', () => {
  it('reads AI replies defensively', () => {
    expect(shape(sanitizeBlocks([{ type: 'todo', text: ' a ', checked: true }, 'plain', { type: 'weird', text: 'b' }, { text: '' }, null, 3]))).toEqual(['todo[x]:a', 'p:plain', 'p:b']);
    expect(sanitizeBlocks('nope')).toEqual([]);
  });

  it('names untitled notes from their first words', () => {
    expect(titleOf('', [newBlock('p', 'one two three four five six seven eight')])).toBe('one two three four five six seven…');
    expect(titleOf('  ', [newBlock('p', '')])).toBe('Untitled note');
    expect(plainText([newBlock('ol', 'a'), newBlock('ol', 'b'), newBlock('todo', 'c', { checked: true })])).toBe('1. a\n2. b\n[x] c');
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE, pageStyleProps, parsePageStyle } from '../../src/renderer/features/editor/pageStyle';
import { phraseParts } from '../../src/renderer/features/editor/useJournalDictation';

describe('Voice typing in the journal', () => {
  it('adds a space after a word and starts sentences with a capital', () => {
    expect(phraseParts('went for a walk', 'Today I')).toEqual([{ text: ' went for a walk', breakBefore: false }]);
    expect(phraseParts('it rained', 'Long day.')[0].text).toBe(' It rained');
    expect(phraseParts('morning', '')[0].text).toBe('Morning');
  });

  it('turns "new paragraph" into a new paragraph instead of writing it', () => {
    const parts = phraseParts('that was lunch new paragraph then the evening', 'Hi.');
    expect(parts.map((p) => p.breakBefore)).toEqual([false, true]);
    expect(parts[1].text).toBe('Then the evening');
    expect(parts.some((p) => /paragraph/i.test(p.text))).toBe(false);
  });

  it('writes nothing for silence', () => {
    expect(phraseParts('   ', 'x')).toEqual([]);
  });
});

describe('The journal page', () => {
  it('opens wide in the serif and mends bad saved values', () => {
    expect(parsePageStyle(null)).toEqual(DEFAULT_PAGE);
    expect(parsePageStyle('not json')).toEqual(DEFAULT_PAGE);
    const p = parsePageStyle(JSON.stringify({ width: 'huge', paper: 'dots', size: 99, leading: 1, focus: 'yes' }));
    expect(p).toMatchObject({ width: 'wide', paper: 'dots', size: 32, leading: 1.4, focus: false });
  });

  it('puts the style on the page as classes and CSS variables', () => {
    const full = pageStyleProps({ ...DEFAULT_PAGE, width: 'full', font: 'hand', size: 20, focus: true });
    expect(full.className).toContain('page-full');
    expect(full.className).toContain('focus-mode');
    const vars = full.style as Record<string, string>;
    expect(vars['--page-width']).toBe('100%');
    expect(vars['--page-size']).toBe('25px');
    expect((pageStyleProps(DEFAULT_PAGE).style as Record<string, string>)['--page-width']).toBe('980px');
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE, pageStyleProps, parsePageStyle } from '../../src/renderer/features/editor/pageStyle';
import { hasWriting, polishMarkdown, splitForPolish, type Polisher } from '../../src/renderer/features/editor/storyPolish';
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

describe('Make it beautiful', () => {
  const entry = ['i woke up late and the sun was out', '', '![beach](photo.jpg)', '', 'we went to the sea', '', '```', 'code stays', '```'].join('\n');

  it('keeps photos and code apart from the writing', () => {
    const parts = splitForPolish(entry);
    expect(parts.map((p) => p.fixed)).toEqual([false, true, false, true]);
    expect(parts[1].markdown).toBe('![beach](photo.jpg)');
    expect(hasWriting('![a](b.png)')).toBe(false);
    expect(hasWriting(entry)).toBe(true);
  });

  it('rewrites only the writing and leaves every photo where it was', async () => {
    const seen: string[] = [];
    const polish: Polisher = async (input) => {
      seen.push(input.blocks.map((b) => b.text).join(' '));
      return { ok: true, value: { model: 'qwen3.5:4b', blocks: input.blocks.map((b, i) => ({ ...b, id: `b${i}`, text: b.text.toUpperCase() })) } };
    };
    const r = await polishMarkdown(entry, '', 'story', polish);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(seen).toHaveLength(2);
    expect(r.value.markdown).toContain('I WOKE UP LATE');
    expect(r.value.markdown).toContain('![beach](photo.jpg)');
    expect(r.value.markdown).toContain('code stays');
    expect(r.value.markdown.indexOf('photo.jpg')).toBeLessThan(r.value.markdown.indexOf('WE WENT'));
  });

  it('stops at the first failure so nothing is half changed', async () => {
    const r = await polishMarkdown(entry, '', 'clear', async () => ({ ok: false, error: 'Ollama is not running.' }));
    expect(r).toEqual({ ok: false, error: 'Ollama is not running.' });
  });
});

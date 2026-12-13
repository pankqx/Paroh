import { describe, expect, it } from 'vitest';
import { applyStress, cardinal, G2P, guess, KOKORO_US_SYMBOLS, Lexicon, normalize, ordinal, splitPhonemes, year, type Dictionary } from '../../../src/renderer/features/voice/g2p';
import { neuralChunks } from '../../../src/renderer/features/voice/neuralVoice';

// A few entries copied from misaki's us_gold.json (Apache-2.0); the app downloads the full lists.
const GOLD: Dictionary = {
  hello: 'həlˈO',
  world: 'wˈɜɹld',
  the: 'ði',
  apple: 'ˈæpᵊl',
  note: 'nˈOt',
  pad: 'pˈæd',
  read: { ADJ: 'ɹˈɛd', DEFAULT: 'ɹˈid', VBD: 'ɹˈɛd', VBN: 'ɹˈɛd', VBP: 'ɹˈɛd' },
  walk: 'wˈɔk',
  jump: 'ʤˈʌmp',
  used: { DEFAULT: 'jˈuzd', VBD: 'jˈust' },
  to: 'tu',
  twenty: 'twˈɛnti',
  six: 'sˈɪks',
  first: 'fˈɜɹst',
  one: 'wˈʌn',
  dollar: 'dˈɑləɹ',
  and: 'ænd',
  fifty: 'fˈɪfti',
  percent: 'pəɹsˈɛnt',
  three: 'θɹˈi',
  five: 'fˈIv',
  ten: 'tˈɛn',
  thirty: 'θˈɜɹɾi',
  A: 'ˈA',
  I: 'ˈI',
  T: 'tˈi',
  V: 'vˈi',
  minus: 'mˈInəs',
  point: 'pˈYnt',
  oh: 'ˈO',
  is: 'ɪz',
  a: 'A',
  this: { DEFAULT: 'ðɪs', None: 'ðˈɪs' },
  in: 'ɪn',
  cent: 'sˈɛnt',
  it: 'ɪt',
  an: 'æn',
  project: { DEFAULT: 'pɹˈɑʤˌɛkt', VERB: 'pɹəʤˈɛkt' },
};

const g2p = new G2P(new Lexicon(GOLD));
const say = (text: string) => g2p.phonemize(text);

describe('words to Kokoro sounds', () => {
  it('reads dictionary words, capitalised or not, and keeps punctuation', () => {
    expect(say('Hello world!')).toBe('həlˈO wˈɜɹld!');
  });

  it('changes the small words by what comes next, as misaki does', () => {
    expect(say('the apple')).toBe('ði ˈæpᵊl');
    expect(say('the note')).toBe('ðə nˈOt');
    expect(say('a note')).toBe('ɐ nˈOt');
    expect(say('I read it')).toBe('ˌI ɹˈid ɪt');
    expect(say('used to walk')).toBe('jˈust tə wˈɔk');
    expect(say('to the project.')).toContain('pɹˈɑʤˌɛkt');
    expect(say('to project')).toContain('pɹəʤˈɛkt');
  });

  it('adds -s, -ed and -ing to known words', () => {
    expect(say('notes')).toBe('nˈOts');
    expect(say('walked')).toBe('wˈɔkt');
    expect(say('jumps')).toBe('ʤˈʌmps');
    expect(say('reading')).toBe('ɹˈidɪŋ');
  });

  it('says numbers, years, money, percentages, ranges and times', () => {
    expect(say('2026')).toBe('twˈɛnti twˈɛnti sˈɪks');
    expect(say('the 21st')).toBe('ðə twˈɛnti fˈɜɹst');
    expect(say('$1.50')).toBe('wˈʌn dˈɑləɹ ænd fˈɪfti sˈɛnts');
    expect(say('50%')).toBe('fˈɪfti pəɹsˈɛnt');
    expect(say('3-5')).toBe('θɹˈi tə fˈIv');
    expect(say('10:30')).toBe('tˈɛn θˈɜɹTi');
    expect(say('-5')).toBe('mˈInəs fˈIv');
  });

  it('spells short capitals, joins two known words and guesses names', () => {
    expect(say('TV')).toBe('tˌivˈi');
    expect(say('notepad')).toBe('nˈOtpˌæd');
    expect(say('Paroh')).toBe('pˈæɹO');
    expect(guess('Pankaj')).toBe('pˈæŋkæʤ');
  });

  it('never sends Kokoro a symbol it does not know', () => {
    const ps = say('**Bold** [link](https://x.org) — émoji 🌿 «quotes» {braces} #tag @home & co. 3.14159');
    for (const c of ps) expect(KOKORO_US_SYMBOLS.has(c), `unexpected ${c}`).toBe(true);
    // The flap is written as Kokoro v1.0 expects.
    expect(say('thirty')).toBe('θˈɜɹTi');
  });

  it('cleans markdown and links before reading', () => {
    expect(normalize('## Plan\n- [ ] **ship** `it` on https://www.paroh.app/docs')).toBe('Plan\nship it on paroh dot app');
    expect(normalize('Dr. Rao met Mr. Iyer')).toBe('Doctor Rao met Mister Iyer');
  });
});

describe('numbers in words', () => {
  it('counts, orders and reads years like a person', () => {
    expect(cardinal(0)).toBe('zero');
    expect(cardinal(1_234_567)).toBe('one million two hundred thirty-four thousand five hundred sixty-seven');
    expect(ordinal(cardinal(22))).toBe('twenty-second');
    expect(ordinal(cardinal(40))).toBe('fortieth');
    expect(year(1905)).toBe('nineteen oh five');
    expect(year(2005)).toBe('two thousand five');
    expect(year(1500)).toBe('fifteen hundred');
  });
});

describe('stress and length', () => {
  it('softens stress the way misaki does', () => {
    expect(applyStress('nˈOt', -1)).toBe('nˌOt');
    expect(applyStress('nˈOt', -2)).toBe('nOt');
    expect(applyStress('ðɪs', 0.5)).toBe('ðˌɪs');
    expect(applyStress('nˈOt', null)).toBe('nˈOt');
  });

  it('cuts long sentences at a comma, then at a space, never past the limit', () => {
    const long = Array.from({ length: 40 }, (_, i) => (i % 9 === 8 ? 'wˈɜɹld,' : 'həlˈO')).join(' ');
    const parts = splitPhonemes(long, 120);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(120);
    expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(long);
  });
});

describe('sentences for the neural voice', () => {
  it('reads one sentence at a time, the first kept short so sound starts quickly', () => {
    const chunks = neuralChunks([
      { id: 'title', text: 'Plan for Friday' },
      { id: 'b1', text: 'Three things before Friday, finish the demo and test it on Ubuntu and then make all of the slides for the talk. Then rest.' },
    ]);
    expect(chunks[0]).toEqual({ id: 'title', text: 'Plan for Friday' });
    expect(chunks.map((c) => c.id)).toEqual(['title', 'b1', 'b1']);
    const first = neuralChunks([{ id: 'b', text: 'Three things before Friday, finish the demo and test it on Ubuntu and then make all of the slides for the talk.' }]);
    expect(first[0].text).toBe('Three things before Friday,');
    expect(first[1].text.startsWith('finish the demo')).toBe(true);
  });

  it('never makes a piece longer than the voice reads well', () => {
    const words = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ');
    for (const c of neuralChunks([{ id: 'x', text: words }])) expect(c.text.length).toBeLessThanOrEqual(240);
  });
});

import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DICTIONARIES, installDictionaries, NO_DOWNLOADS, spellLanguage } from '../../src/main/spellcheck';

describe('spellcheck', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'paroh-spell-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('picks American English only on US systems', () => {
    expect(spellLanguage(['en-US', 'en'])).toBe('en-US');
    expect(spellLanguage(['en_US'])).toBe('en-US');
    expect(spellLanguage(['en-IN', 'hi-IN'])).toBe('en-GB');
    expect(spellLanguage(['kn-IN', 'en-GB'])).toBe('en-GB');
    expect(spellLanguage([])).toBe('en-GB');
  });

  it('installs the dictionaries that ship in the repository, and only once', async () => {
    const to = join(dir, 'Dictionaries');
    const from = join(__dirname, '../../assets/dictionaries');
    expect(installDictionaries(from, to).sort()).toEqual(Object.values(DICTIONARIES).sort());
    expect((await readdir(to)).sort()).toEqual(Object.values(DICTIONARIES).sort());
    expect((await stat(join(to, DICTIONARIES['en-GB']))).size).toBeGreaterThan(400_000);
    expect(installDictionaries(from, to)).toEqual([]);
  });

  it('replaces a damaged copy and never stops the app when files are missing', async () => {
    const to = join(dir, 'Dictionaries');
    const from = join(__dirname, '../../assets/dictionaries');
    installDictionaries(from, to);
    await writeFile(join(to, DICTIONARIES['en-US']), 'broken');
    expect(installDictionaries(from, to)).toEqual([DICTIONARIES['en-US']]);
    expect((await readFile(join(to, DICTIONARIES['en-US']))).length).toBeGreaterThan(400_000);
    expect(installDictionaries(join(dir, 'nowhere'), join(dir, 'other'))).toEqual([]);
  });

  it('never points dictionary downloads off this computer', () => {
    expect(new URL(NO_DOWNLOADS).hostname).toBe('127.0.0.1');
  });
});

/**
 * Spellcheck without asking Google. On Linux, Chromium downloads its Hunspell dictionaries from Google's servers
 * the first time it needs one. Paroh ships British and American English instead (assets/dictionaries), copies
 * them where Chromium looks before it starts, and sends any other dictionary request to a local address where
 * nothing is listening, so it fails on this computer. Windows and macOS use the system spellchecker and never
 * download anything.
 */
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The dictionaries Paroh ships, named the way Chromium looks for them. */
export const DICTIONARIES = { 'en-GB': 'en-GB-10-1.bdic', 'en-US': 'en-US-10-1.bdic' } as const;
export type SpellLanguage = keyof typeof DICTIONARIES;

/** Port 9 is "discard": nothing answers, and the request never leaves the computer. */
export const NO_DOWNLOADS = 'http://127.0.0.1:9/';

/** American English on US systems; British English (as written in India, the UK and most places) everywhere else. */
export function spellLanguage(preferred: readonly string[]): SpellLanguage {
  const english = preferred.map((l) => l.replace('_', '-')).find((l) => /^en(-|$)/i.test(l));
  return english && /^en-US\b/i.test(english) ? 'en-US' : 'en-GB';
}

/**
 * Copies each shipped dictionary into Chromium's dictionary folder unless an identical-size copy is already there.
 * Returns the files it copied. A failure only means Chromium has no dictionary; it never stops the app.
 */
export function installDictionaries(from: string, to: string): string[] {
  const copied: string[] = [];
  try {
    mkdirSync(to, { recursive: true });
  } catch {
    return copied;
  }
  for (const file of Object.values(DICTIONARIES)) {
    try {
      const source = statSync(join(from, file));
      const existing = statSafe(join(to, file));
      if (existing?.size === source.size) continue;
      copyFileSync(join(from, file), join(to, file));
      copied.push(file);
    } catch {
      // A missing or unreadable file leaves spellcheck without that language.
    }
  }
  return copied;
}

function statSafe(path: string) {
  try {
    return statSync(path);
  } catch {
    return null;
  }
}

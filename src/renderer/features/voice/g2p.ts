/**
 * Words to sounds for the Kokoro voice, in Kokoro's own phoneme alphabet.
 *
 * A TypeScript port of the dictionary half of misaki (github.com/hexgrad/misaki, Apache-2.0, by Kokoro's
 * author): the US gold and silver dictionaries, misaki's stress rules, its -s / -ed / -ing endings,
 * numbers and the small words whose sound depends on the next word ("the", "to", "a"). Misaki tags parts
 * of speech with spaCy and falls back to espeak-ng for unknown words; here a few word cues stand in for
 * the tagger, and unknown words (mostly names) are split into known parts or read by spelling rules, so
 * nothing GPL is needed. Pure functions: no DOM, no network; the dictionaries are passed in.
 */

export type Entry = string | Record<string, string | null>;
export type Dictionary = Record<string, Entry>;

const PRIMARY = 'ˈ';
const SECONDARY = 'ˌ';
const VOWELS = new Set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ');
const CONSONANTS = new Set('bdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ');
const DIPHTHONGS = new Set('AIOQWYʤʧ');
const US_TAUS = new Set('AIOWYiuæɑəɛɪɹʊʌ');
const PUNCTS = new Set(';:,.!?—…"“”');
const NON_QUOTE_PUNCTS = new Set(';:,.!?—…');
const ORDINALS = new Set(['st', 'nd', 'rd', 'th']);
const SYMBOLS: Record<string, string> = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at' };
const CURRENCIES: Record<string, [string, string]> = { $: ['dollar', 'cent'], '£': ['pound', 'pence'], '€': ['euro', 'cent'] };

/** Every symbol Kokoro v1.0 knows for US English; anything else is dropped before it reaches the model. */
export const KOKORO_US_SYMBOLS = new Set(' ;:,.!?—…"“”()AIOWYTbdfhijklmnpstuvwzæðŋɐɑɔəɛɜɡɪɹʃʊʌʒʤʧˈˌθᵊᵻ');

type Tag = 'DT' | 'VERB' | 'NOUN' | 'IN' | null;

interface Context {
  futureVowel: boolean | null;
  futureTo: boolean;
}

const isAlpha = (s: string) => /^\p{L}+$/u.test(s);
const isDigits = (s: string) => /^[0-9]+$/.test(s);
const lower = (s: string) => s.toLowerCase();
const upper = (s: string) => s.toUpperCase();
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

function stressWeight(ps: string): number {
  let w = 0;
  for (const c of ps) w += DIPHTHONGS.has(c) ? 2 : 1;
  return w;
}

/** misaki's apply_stress: `null` leaves the dictionary's stress alone; lower numbers soften it. */
export function applyStress(ps: string, stress: number | null): string {
  const hasVowel = () => [...ps].some((c) => VOWELS.has(c));
  const restress = (s: string): string => {
    const chars = [...s];
    const placed: [number, string][] = chars.map((c, i) => [i, c]);
    chars.forEach((c, i) => {
      if (c !== PRIMARY && c !== SECONDARY) return;
      const j = chars.findIndex((v, k) => k >= i && VOWELS.has(v));
      if (j >= 0) placed[i] = [j - 0.5, c];
    });
    return placed
      .sort((a, b) => a[0] - b[0])
      .map(([, c]) => c)
      .join('');
  };
  const marked = ps.includes(PRIMARY) || ps.includes(SECONDARY);
  if (stress === null) return ps;
  if (stress < -1) return ps.replaceAll(PRIMARY, '').replaceAll(SECONDARY, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && ps.includes(PRIMARY))) return ps.replaceAll(SECONDARY, '').replaceAll(PRIMARY, SECONDARY);
  if ((stress === 0 || stress === 0.5 || stress === 1) && !marked) return hasVowel() ? restress(SECONDARY + ps) : ps;
  if (stress >= 1 && !ps.includes(PRIMARY) && ps.includes(SECONDARY)) return ps.replaceAll(SECONDARY, PRIMARY);
  if (stress > 1 && !marked) return hasVowel() ? restress(PRIMARY + ps) : ps;
  return ps;
}

/** misaki's grow_dictionary: "london" also answers "London", "Paris" also answers "paris". */
function grow(d: Dictionary): Map<string, Entry> {
  const out = new Map<string, Entry>();
  for (const [k, v] of Object.entries(d)) {
    if (k.length < 2) continue;
    if (k === lower(k)) {
      if (k !== capitalize(k)) out.set(capitalize(k), v);
    } else if (k === capitalize(k)) {
      out.set(lower(k), v);
    }
  }
  for (const [k, v] of Object.entries(d)) out.set(k, v);
  return out;
}

const parentTag = (tag: string | null): string | null => {
  if (tag === null) return null;
  if (tag.startsWith('VB') || tag === 'VERB') return 'VERB';
  if (tag.startsWith('NN') || tag === 'NOUN') return 'NOUN';
  return tag;
};

type Found = string | null;

export class Lexicon {
  private golds: Map<string, Entry>;
  private silvers: Map<string, Entry>;

  constructor(gold: Dictionary, silver: Dictionary = {}) {
    this.golds = grow(gold);
    this.silvers = grow(silver);
  }

  private gold(word: string): string {
    const v = this.golds.get(word);
    return typeof v === 'string' ? v : (v?.DEFAULT ?? '');
  }

  /** Spells a word letter by letter, stress on the last letter: "TV", "NASA" when not a word. */
  spell(word: string): Found {
    const parts: string[] = [];
    for (const c of word) {
      if (!isAlpha(c)) continue;
      const p = this.golds.get(upper(c));
      if (typeof p !== 'string') return null;
      parts.push(p);
    }
    if (!parts.length) return null;
    const ps = applyStress(parts.join(''), 0);
    const at = ps.lastIndexOf(SECONDARY);
    return at < 0 ? ps : ps.slice(0, at) + PRIMARY + ps.slice(at + 1);
  }

  private special(word: string, tag: Tag, stress: number | null, ctx: Context): Found {
    if (word in SYMBOLS) return this.lookup(SYMBOLS[word], null, null, ctx);
    if (word.replace(/^\.+|\.+$/g, '').includes('.') && isAlpha(word.replaceAll('.', '')) && Math.max(...word.split('.').map((p) => p.length)) < 3) return this.spell(word);
    if (word === 'a' || word === 'A') return tag === 'DT' ? 'ɐ' : 'ˈA';
    if (word === 'am' || word === 'Am' || word === 'AM') {
      if (ctx.futureVowel === null || word !== 'am' || (stress !== null && stress > 0)) return this.gold('am');
      return 'ɐm';
    }
    if (word === 'an' || word === 'An' || word === 'AN') return 'ɐn';
    if (word === 'I') return `${SECONDARY}I`;
    if (word === 'to' || word === 'To' || word === 'TO') return ctx.futureVowel === null ? this.gold('to') : ctx.futureVowel ? 'tʊ' : 'tə';
    if (word === 'in' || word === 'In' || word === 'IN') return (ctx.futureVowel === null || tag !== 'IN' ? PRIMARY : '') + 'ɪn';
    if (word === 'the' || word === 'The' || word === 'THE') return ctx.futureVowel === true ? 'ði' : 'ðə';
    if (/^vs\.?$/i.test(word)) return this.lookup('versus', null, null, ctx);
    if (word === 'used' || word === 'Used' || word === 'USED') {
      const used = this.golds.get('used');
      if (used && typeof used === 'object') return (ctx.futureTo ? used.VBD : used.DEFAULT) ?? null;
    }
    return null;
  }

  isKnown(word: string): boolean {
    if (this.golds.has(word) || word in SYMBOLS || this.silvers.has(word)) return true;
    if (!/^[A-Za-z'-]+$/.test(word)) return false;
    if (word.length === 1) return true;
    if (word === upper(word) && this.golds.has(lower(word))) return true;
    return word.slice(1) === upper(word.slice(1));
  }

  lookup(word: string, tag: Tag | string | null, stress: number | null, ctx: Context | null): Found {
    let nnp = false;
    if (word === upper(word) && !this.golds.has(word)) {
      word = lower(word);
      nnp = false;
    }
    let ps: Entry | undefined | null = this.golds.get(word);
    if (ps === undefined && !nnp) ps = this.silvers.get(word);
    if (ps && typeof ps === 'object') {
      let key: string | null = tag;
      if (ctx && ctx.futureVowel === null && 'None' in ps) key = 'None';
      else if (key === null || !(key in ps)) key = parentTag(key);
      ps = key !== null && key in ps ? ps[key] : ps.DEFAULT;
    }
    if (ps === undefined || ps === null) return this.spell(word);
    return applyStress(ps, stress);
  }

  private s(stem: Found): Found {
    if (!stem) return null;
    const last = stem.slice(-1);
    if ('ptkfθ'.includes(last)) return stem + 's';
    if ('szʃʒʧʤ'.includes(last)) return stem + 'ᵻz';
    return stem + 'z';
  }

  private stemS(word: string, tag: Tag, stress: number | null, ctx: Context): Found {
    if (word.length < 3 || !word.endsWith('s')) return null;
    let stem: string;
    if (!word.endsWith('ss') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if ((word.endsWith("'s") || (word.length > 4 && word.endsWith('es') && !word.endsWith('ies'))) && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else if (word.length > 4 && word.endsWith('ies') && this.isKnown(word.slice(0, -3) + 'y')) stem = word.slice(0, -3) + 'y';
    else return null;
    return this.s(this.lookup(stem, tag, stress, ctx));
  }

  private ed(stem: Found): Found {
    if (!stem) return null;
    const last = stem.slice(-1);
    if ('pkfθʃsʧ'.includes(last)) return stem + 't';
    if (last === 'd') return stem + 'ᵻd';
    if (last !== 't') return stem + 'd';
    if (stem.length < 2) return stem + 'ɪd';
    if (US_TAUS.has(stem.slice(-2, -1))) return stem.slice(0, -1) + 'ɾᵻd';
    return stem + 'ᵻd';
  }

  private stemEd(word: string, tag: Tag, stress: number | null, ctx: Context): Found {
    if (word.length < 4 || !word.endsWith('d')) return null;
    let stem: string;
    if (!word.endsWith('dd') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if (word.length > 4 && word.endsWith('ed') && !word.endsWith('eed') && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else return null;
    return this.ed(this.lookup(stem, tag, stress, ctx));
  }

  private ing(stem: Found): Found {
    if (!stem) return null;
    if (stem.length > 1 && stem.endsWith('t') && US_TAUS.has(stem.slice(-2, -1))) return stem.slice(0, -1) + 'ɾɪŋ';
    return stem + 'ɪŋ';
  }

  private stemIng(word: string, tag: Tag, stress: number | null, ctx: Context): Found {
    if (word.length < 5 || !word.endsWith('ing')) return null;
    let stem: string;
    if (word.length > 5 && this.isKnown(word.slice(0, -3))) stem = word.slice(0, -3);
    else if (this.isKnown(word.slice(0, -3) + 'e')) stem = word.slice(0, -3) + 'e';
    else if (word.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(word) && this.isKnown(word.slice(0, -4))) stem = word.slice(0, -4);
    else return null;
    return this.ing(this.lookup(stem, tag, stress, ctx));
  }

  /** One word, or null when neither dictionary nor an ending explains it. */
  word(raw: string, tag: Tag, ctx: Context): Found {
    let word = raw.replaceAll('’', "'").normalize('NFKC');
    const stress = word === lower(word) ? null : word === upper(word) ? 2 : 0.5;
    const special = this.special(word, tag, stress, ctx);
    if (special !== null) return special;
    const wl = lower(word);
    if (
      word.length > 1 &&
      isAlpha(word.replaceAll("'", '')) &&
      word !== wl &&
      !this.golds.has(word) &&
      !this.silvers.has(word) &&
      (word === upper(word) || word.slice(1) === lower(word.slice(1))) &&
      (this.golds.has(wl) || this.silvers.has(wl) || [this.stemS, this.stemEd, this.stemIng].some((fn) => fn.call(this, wl, tag, stress, ctx) !== null))
    ) {
      word = wl;
    }
    if (this.isKnown(word)) return this.lookup(word, tag, stress, ctx);
    if (word.endsWith("s'") && this.isKnown(word.slice(0, -2) + "'s")) return this.lookup(word.slice(0, -2) + "'s", tag, stress, ctx);
    if (word.endsWith("'") && this.isKnown(word.slice(0, -1))) return this.lookup(word.slice(0, -1), tag, stress, ctx);
    return this.stemS(word, tag, stress, ctx) ?? this.stemEd(word, tag, stress, ctx) ?? this.stemIng(word, tag, stress ?? 0.5, ctx);
  }

  /** A number token such as "42", "3.5", "1990s", "21st", "-4", with "$" or "£" when one came before it. */
  number(raw: string, currency: string | null): Found {
    const m = /^(-?)([\d,]*\.?\d+(?:\.\d+)*)([a-z']*)$/.exec(raw);
    if (!m) return null;
    const [, minus, body, suffixRaw] = m;
    const suffix = suffixRaw || null;
    const words: string[] = [];
    if (minus) words.push('minus');
    const plain = body.replaceAll(',', '');
    if (isDigits(body) && suffix && ORDINALS.has(suffix)) words.push(ordinal(cardinal(Number(body))));
    else if (!minus && body.length === 4 && isDigits(body) && !(currency && currency in CURRENCIES)) words.push(year(Number(body)));
    else if (body.split('.').length > 2) words.push(...body.split('.').filter(Boolean).map((n) => digits(n)));
    else if (currency && currency in CURRENCIES && /^\d*(\.\d{1,2})?$/.test(plain)) {
      const [whole, cents] = plain.split('.');
      const [unit, sub] = CURRENCIES[currency];
      const units = Number(whole || 0);
      const subs = cents ? Number(cents.padEnd(2, '0')) : 0;
      const pairs: [number, string][] = [];
      if (units || !subs) pairs.push([units, unit]);
      if (subs) pairs.push([subs, sub]);
      pairs.forEach(([n, u], i) => {
        if (i) words.push('and');
        words.push(cardinal(n), n === 1 || u === 'pence' ? u : `${u}s`);
      });
    } else if (isDigits(plain) && plain.length > 6 && !body.includes(',')) words.push(digits(plain));
    else if (plain.includes('.')) {
      const [whole, frac] = plain.split('.');
      words.push(`${whole ? cardinal(Number(whole)) : ''} point ${digits(frac)}`);
    } else words.push(suffix && ORDINALS.has(suffix) ? ordinal(cardinal(Number(plain))) : cardinal(Number(plain)));
    const parts = words
      .join(' ')
      .split(/[^a-z]+/)
      .filter(Boolean)
      .map((w) => {
        // "dollars", "cents": the plural comes from the singular when the lists lack it.
        const known = this.golds.has(w) || this.silvers.has(w);
        if (!known && w.endsWith('s')) {
          const plural = this.stemS(w, null, null, { futureVowel: null, futureTo: false });
          if (plural) return plural;
        }
        return this.lookup(w, null, w === 'point' ? -2 : null, null);
      });
    if (parts.some((p) => p === null)) return null;
    const ps = parts.join(' ');
    if (suffix === 's' || suffix === "'s") return this.s(ps);
    if (suffix === 'ed' || suffix === "'d") return this.ed(ps);
    if (suffix === 'ing') return this.ing(ps);
    return ps;
  }
}

// ---------- numbers to words (num2words, English) ----------

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES: [number, string][] = [
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
  [1e3, 'thousand'],
];

export function cardinal(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return `minus ${cardinal(-n)}`;
  n = Math.floor(n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred` + (n % 100 ? ` ${cardinal(n % 100)}` : '');
  for (const [size, name] of SCALES) {
    if (n >= size) {
      const rest = n % size;
      return `${cardinal(Math.floor(n / size))} ${name}` + (rest ? ` ${cardinal(rest)}` : '');
    }
  }
  return String(n);
}

const ORDINAL_WORDS: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

export function ordinal(words: string): string {
  const m = /([a-z]+)$/.exec(words);
  if (!m) return words;
  const last = m[1];
  const next = ORDINAL_WORDS[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return words.slice(0, -last.length) + next;
}

export function year(n: number): string {
  const high = Math.floor(n / 100);
  const low = n % 100;
  if (high === 0 || (high % 10 === 0 && low < 10) || high >= 100) return cardinal(n);
  return `${cardinal(high)} ${low === 0 ? 'hundred' : low < 10 ? `oh ${cardinal(low)}` : cardinal(low)}`;
}

const digits = (s: string) => [...s].map((d) => ONES[Number(d)] ?? '').join(' ');

// ---------- spelling rules for words no dictionary knows (mostly names) ----------

const RULES: [string, string, ((w: string, i: number) => boolean)?][] = [
  ['tion', 'ʃən'],
  ['sion', 'ʒən'],
  ['ture', 'ʧəɹ'],
  ['eigh', 'A'],
  ['ough', 'O'],
  ['igh', 'I'],
  ['tch', 'ʧ'],
  ['dge', 'ʤ'],
  ['sch', 'sk'],
  ['ee', 'i'],
  ['ea', 'i'],
  ['oo', 'u'],
  ['ou', 'W'],
  ['ow', 'O', (w, i) => i + 2 === w.length],
  ['ow', 'W'],
  ['ai', 'A'],
  ['ay', 'A'],
  ['ei', 'A'],
  ['ey', 'i', (w, i) => i + 2 === w.length],
  ['ey', 'A'],
  ['oa', 'O'],
  ['oe', 'O'],
  ['oi', 'Y'],
  ['oy', 'Y'],
  ['au', 'ɔ'],
  ['aw', 'ɔ'],
  ['ew', 'u'],
  ['ie', 'I', (w, i) => i + 2 === w.length],
  ['ie', 'i'],
  ['ue', 'u'],
  ['ui', 'u'],
  ['oh', 'O', (w, i) => i + 2 === w.length],
  ['ah', 'ɑ', (w, i) => i + 2 === w.length],
  ['ar', 'ɑɹ', (w, i) => !'aeiouy'.includes(w[i + 2] ?? '')],
  ['er', 'əɹ', (w, i) => !'aeiouy'.includes(w[i + 2] ?? '')],
  ['ir', 'ɜɹ', (w, i) => !'aeiouy'.includes(w[i + 2] ?? '')],
  ['ur', 'ɜɹ', (w, i) => !'aeiouy'.includes(w[i + 2] ?? '')],
  ['or', 'ɔɹ', (w, i) => !'aeiouy'.includes(w[i + 2] ?? '')],
  ['th', 'θ'],
  ['sh', 'ʃ'],
  ['ch', 'ʧ'],
  ['ph', 'f'],
  ['wh', 'w'],
  ['ck', 'k'],
  ['ng', 'ŋ'],
  ['nk', 'ŋk'],
  ['qu', 'kw'],
  ['kn', 'n', (_w, i) => i === 0],
  ['wr', 'ɹ', (_w, i) => i === 0],
  ['gh', 'ɡ', (_w, i) => i === 0],
  ['gh', ''],
  ['gn', 'n', (w, i) => i + 2 === w.length],
  ['mb', 'm', (w, i) => i + 2 === w.length],
  ['cc', 'k'],
];

const LONG: Record<string, string> = { a: 'A', e: 'i', i: 'I', o: 'O', u: 'u' };
const SHORT: Record<string, string> = { a: 'æ', e: 'ɛ', i: 'ɪ', o: 'ɑ', u: 'ʌ', y: 'ɪ' };
const FINAL: Record<string, string> = { a: 'ə', i: 'i', o: 'O', u: 'u', y: 'i' };
const SINGLE: Record<string, string> = { b: 'b', d: 'd', f: 'f', h: 'h', j: 'ʤ', k: 'k', l: 'l', m: 'm', n: 'n', p: 'p', q: 'k', r: 'ɹ', s: 's', t: 't', v: 'v', w: 'w', z: 'z' };

/** Rough English spelling rules, used only when a word is in neither dictionary. Stress goes on the first vowel. */
export function guess(raw: string): string {
  const w = lower(raw).replace(/[^a-z]/g, '');
  if (!w) return '';
  let out = '';
  let i = 0;
  while (i < w.length) {
    const rule = RULES.find(([g, , when]) => w.startsWith(g, i) && (!when || when(w, i)));
    if (rule) {
      out += rule[1];
      i += rule[0].length;
      continue;
    }
    const c = w[i];
    const next = w[i + 1] ?? '';
    if (c === next && c !== 'e' && c !== 'o') {
      i++;
      continue;
    }
    if ('aeiouy'.includes(c)) {
      const end = i === w.length - 1;
      if (c === 'y' && i === 0) out += 'j';
      else if (c === 'e' && end && w.length > 2) out += '';
      else if (end && c in FINAL) out += w.length <= 2 && c === 'y' ? 'I' : FINAL[c];
      else if (c in LONG && /^[^aeiouy]e(s|d)?$/.test(w.slice(i + 1)) && w.length > 3) out += LONG[c];
      else if ((c === 'i' || c === 'e') && 'aou'.includes(next)) out += 'i';
      else out += SHORT[c] ?? '';
      i++;
      continue;
    }
    if (c === 'c') out += 'eiy'.includes(next) ? 's' : 'k';
    else if (c === 'g') out += 'eiy'.includes(next) && i > 0 ? 'ʤ' : 'ɡ';
    else if (c === 'x') out += i === 0 ? 'z' : 'ks';
    else if (c === 'h') out += 'aeiouy'.includes(next) ? 'h' : '';
    else out += SINGLE[c] ?? '';
    i++;
  }
  out = out.replace(/n(?=k|ɡ)/g, 'ŋ');
  const v = [...out].findIndex((ch) => VOWELS.has(ch));
  return v < 0 ? out : out.slice(0, v) + PRIMARY + out.slice(v);
}

// ---------- sentences ----------

interface Token {
  text: string;
  kind: 'word' | 'number' | 'symbol' | 'currency' | 'punct' | 'space';
  ps?: string;
}

const VERB_CUES = new Set(['to', 'will', 'would', 'can', 'could', 'should', 'must', 'might', 'may', 'shall', 'do', 'does', 'did', "don't", "didn't", "won't", "can't", 'i', 'we', 'you', 'they', "let's", 'please']);
const DETERMINERS = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'each', 'every', 'some', 'any', 'no']);

/** Light clean-up before reading: links, markdown marks, titles, number ranges and times. */
export function normalize(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[«»]/g, '"')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1')
    .replace(/\bhttps?:\/\/(www\.)?/gi, '')
    .replace(/\b([a-z0-9-]+)\.(com|org|net|io|dev|in|ai|app|co)\b(\/\S*)?/gi, '$1 dot $2')
    .replace(/\b(?:Dr\.|DR\.)(?= [A-Z])/g, 'Doctor')
    .replace(/\b(?:Mr\.|MR\.)(?= [A-Z])/g, 'Mister')
    .replace(/\b(?:Ms\.|MS\.)(?= [A-Z])/g, 'Miss')
    .replace(/\b(?:Mrs\.|MRS\.)(?= [A-Z])/g, 'Missus')
    .replace(/\betc\.(?! [A-Z])/gi, 'etc')
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h: string, mm: string) => (mm === '00' ? `${Number(h)} o'clock` : mm.startsWith('0') ? `${Number(h)} oh ${mm[1]}` : `${Number(h)} ${mm}`))
    .replace(/(?<=\d)\s*[-–]\s*(?=\d)/g, ' to ')
    .replace(/\s+[-–]\s+/g, ' — ')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

function tokenize(text: string): Token[] {
  const re = /(\s+)|([$£€])(?=\d)|(-?\d[\d,]*(?:\.\d+)*(?:st|nd|rd|th|s|'s|ed|ing)?\b)|(\p{L}+(?:['-]\p{L}+)*'?)|([%&+@])|(.)/gu;
  const out: Token[] = [];
  for (const m of text.matchAll(re)) {
    if (m[1]) out.push({ text: ' ', kind: 'space' });
    else if (m[2]) out.push({ text: m[2], kind: 'currency' });
    else if (m[3]) out.push({ text: m[3], kind: 'number' });
    else if (m[4]) out.push({ text: m[4], kind: 'word' });
    else if (m[5]) out.push({ text: m[5], kind: 'symbol' });
    else if (m[6]) out.push({ text: m[6], kind: 'punct' });
  }
  return out;
}

const PUNCT_SOUND: Record<string, string> = { '(': '(', ')': ')', '[': '(', ']': ')', '–': '—', '-': '—', '"': '"', '“': '“', '”': '”' };

export class G2P {
  constructor(private lexicon: Lexicon) {}

  /** A word no dictionary knows: "well-made" as its parts, "notepad" as two known words, otherwise by spelling rules. */
  private unknown(word: string, tag: Tag, ctx: Context): string {
    if (word.includes('-')) {
      return word
        .split('-')
        .filter(Boolean)
        .map((p) => this.lexicon.word(p, tag, ctx) ?? this.unknown(p, tag, ctx))
        .join(' ');
    }
    if (/^[A-Z]{2,5}$/.test(word)) return this.lexicon.spell(word) ?? guess(word);
    const w = lower(word);
    for (let i = 3; i <= w.length - 3; i++) {
      const head = this.lexicon.word(w.slice(0, i), null, ctx);
      const tail = head === null ? null : this.lexicon.word(w.slice(i), null, ctx);
      if (head !== null && tail !== null && /\p{L}/u.test(head) && /\p{L}/u.test(tail)) return head + applyStress(tail, -1);
    }
    return guess(word);
  }

  /** Text to Kokoro phonemes. */
  phonemize(text: string): string {
    const tokens = tokenize(normalize(text));
    let ctx: Context = { futureVowel: null, futureTo: false };
    const words = tokens.map((t, i) => (t.kind === 'word' || t.kind === 'number' ? i : -1)).filter((i) => i >= 0);
    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (t.kind === 'space') continue;
      if (t.kind === 'punct') {
        t.ps = PUNCTS.has(t.text) ? t.text : (PUNCT_SOUND[t.text] ?? '');
        if (t.ps && NON_QUOTE_PUNCTS.has(t.ps)) ctx = { futureVowel: null, futureTo: false };
        continue;
      }
      if (t.kind === 'currency') {
        t.ps = '';
        continue;
      }
      if (t.kind === 'symbol') {
        t.ps = this.lexicon.word(t.text, null, ctx) ?? '';
      } else if (t.kind === 'number') {
        const before = tokens[i - 1];
        t.ps = this.lexicon.number(t.text, before?.kind === 'currency' ? before.text : null) ?? '';
      } else {
        const at = words.indexOf(i);
        const prev = at > 0 ? lower(tokens[words[at - 1]].text) : null;
        const nextIsWord = at >= 0 && at + 1 < words.length && tokens.slice(i + 1, words[at + 1]).every((x) => x.kind === 'space');
        const w = lower(t.text);
        const tag: Tag = ['a', 'an', 'the'].includes(w) && nextIsWord ? 'DT' : w === 'in' && nextIsWord ? 'IN' : prev && VERB_CUES.has(prev) ? 'VERB' : prev && DETERMINERS.has(prev) ? 'NOUN' : null;
        t.ps = this.lexicon.word(t.text, tag, ctx) ?? this.unknown(t.text, tag, ctx);
      }
      const first = [...t.ps].find((c) => VOWELS.has(c) || CONSONANTS.has(c) || NON_QUOTE_PUNCTS.has(c));
      ctx = {
        futureVowel: first === undefined ? ctx.futureVowel : NON_QUOTE_PUNCTS.has(first) ? null : VOWELS.has(first),
        futureTo: t.kind === 'word' && ['to', 'To', 'TO'].includes(t.text),
      };
    }
    let out = '';
    let spoken = false;
    for (const t of tokens) {
      if (t.kind === 'space') {
        out += ' ';
        spoken = false;
      } else if (t.ps) {
        // "50%" is two words even with no space between them.
        const wordish = t.kind !== 'punct';
        if (wordish && spoken) out += ' ';
        out += t.ps;
        spoken = wordish;
      }
    }
    // Kokoro v1.0 writes the flap and the glottal stop as T and t, as misaki does outside its 2.0 mode.
    out = out.replaceAll('ɾ', 'T').replaceAll('ʔ', 't');
    return [...out]
      .filter((c) => KOKORO_US_SYMBOLS.has(c))
      .join('')
      .replace(/ +/g, ' ')
      .replace(/ ([;:,.!?…])/g, '$1')
      .trim();
  }
}

/** Kokoro takes at most 510 symbols at once; long sentences are cut at a comma, then at a space. */
export const MAX_PHONEMES = 500;

export function splitPhonemes(ps: string, max = MAX_PHONEMES): string[] {
  if (ps.length <= max) return ps ? [ps] : [];
  const cut = (at: number) => [ps.slice(0, at + 1).trim(), ...splitPhonemes(ps.slice(at + 1).trim(), max)];
  const window = ps.slice(0, max);
  const comma = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '));
  if (comma > max / 3) return cut(comma);
  const space = window.lastIndexOf(' ');
  return cut(space > 0 ? space : max - 1).filter(Boolean);
}

export { stressWeight as _stressWeight };

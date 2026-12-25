/**
 * A small reader for the YAML frontmatter at the top of Paroh's Markdown files.
 *
 * The connector has no dependencies, so it can run with plain `node` and be packed as a Claude Desktop
 * extension. It only needs the simple top-level keys (title, date, mood, tags, folder, archived, trashed …),
 * so it reads those and skips anything nested, like a page's `properties`. Paroh's own app uses the full
 * `yaml` library; this reader never writes frontmatter back, so it can't damage a file.
 */

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Splits a file into its frontmatter keys and its Markdown body. A file without frontmatter is all body. */
export function splitFrontmatter(text) {
  const m = FRONTMATTER_RE.exec(text);
  if (!m) return { data: {}, body: text };
  return { data: readYamlMap(m[1]), body: m[2] };
}

function readYamlMap(yaml) {
  const data = {};
  const lines = yaml.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const m = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(line);
    i++;
    if (!m) continue; // indented lines of something nested, comments, blank lines
    const key = m[1];
    const rest = (m[2] ?? '').trim();

    // Indented lines that follow belong to this key.
    const more = [];
    while (i < lines.length && (/^\s+\S/.test(lines[i]) || /^-\s/.test(lines[i]) || lines[i].trim() === '')) {
      // A blank line only belongs to a block scalar (`|` or `>`); otherwise it ends the key.
      if (lines[i].trim() === '' && !/^[|>]/.test(rest)) break;
      more.push(lines[i]);
      i++;
    }

    if (rest === '') {
      // `key:` then `- a` lines is a list; anything else nested (a map, a list of maps) is skipped.
      const items = more.filter((l) => l.trim());
      if (items.length && items.every((l) => /^\s*-\s+(?![\w-]+:\s)/.test(l))) data[key] = items.map((l) => scalar(l.replace(/^\s*-\s+/, '')));
      else if (!items.length) data[key] = null;
      continue;
    }
    if (/^[|>][+-]?$/.test(rest)) {
      // Block scalars: `|` keeps line breaks, `>` folds lines into one.
      const body = more.map((l) => l.replace(/^\s{2}/, ''));
      data[key] = (rest.startsWith('|') ? body.join('\n') : body.map((l) => l.trim()).join(' ')).trim();
      continue;
    }
    // A long plain or quoted value can be wrapped onto indented lines; join them back with spaces.
    const joined = [rest, ...more.map((l) => l.trim())].join(' ').trim();
    data[key] = scalar(joined);
  }
  return data;
}

/** One YAML value: quoted strings, flow lists `[a, b]`, booleans, null, numbers, or plain text. */
export function scalar(raw) {
  const s = raw.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1).replace(/''/g, "'");
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    return inner ? splitFlow(inner).map(scalar) : [];
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~' || s === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

/** Splits `a, "b, c", 'd'` on the commas outside quotes. */
function splitFlow(inner) {
  const out = [];
  let cur = '';
  let quote = null;
  for (const ch of inner) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

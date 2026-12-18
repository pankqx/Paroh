/* global process, console */
// Checks the website in site/ before it is published: every local link, picture and font exists,
// every #anchor points at something on its page, and each count in "Everything in Paroh" matches its list.
// Usage: node tools/check-site.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
// The site's path on GitHub Pages. 404.html links from it, because it is served at any missing path.
const PREFIX = '/Paroh/';
const problems = [];

const pages = readdirSync(SITE).filter((f) => f.endsWith('.html'));
const html = new Map(pages.map((p) => [p, readFileSync(join(SITE, p), 'utf8')]));
const ids = new Map(pages.map((p) => [p, new Set([...html.get(p).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));

for (const page of pages) {
  const text = html.get(page);
  const refs = [...text.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const m of text.matchAll(/\ssrcset="([^"]+)"/g)) {
    for (const candidate of m[1].split(',')) refs.push(candidate.trim().split(/\s+/)[0]);
  }
  for (const ref of refs) {
    if (/^(https?:|mailto:)/.test(ref)) continue;
    const [rawPath, hash] = ref.split('#');
    let target = page;
    if (rawPath) {
      let path = rawPath;
      if (path.startsWith(PREFIX)) path = path.slice(PREFIX.length);
      else if (path.startsWith('/')) {
        problems.push(`${page}: ${ref} points outside the site`);
        continue;
      }
      path = path.replace(/^\.\//, '');
      if (path === '' || path.endsWith('/')) path += 'index.html';
      const file = normalize(join(SITE, path));
      if (!file.startsWith(SITE) || !existsSync(file)) {
        problems.push(`${page}: ${ref} is missing`);
        continue;
      }
      target = path;
    }
    if (hash && ids.has(target) && !ids.get(target).has(hash)) problems.push(`${page}: ${ref} points at nothing`);
  }
}

const css = readFileSync(join(SITE, 'styles.css'), 'utf8');
for (const m of css.matchAll(/url\("?([^")]+)"?\)/g)) {
  if (!existsSync(join(SITE, m[1]))) problems.push(`styles.css: ${m[1]} is missing`);
}

const index = html.get('index.html') ?? '';
const counted = /<summary><span>([^<]+)<\/span><span class="count">(\d+)<\/span><\/summary>\s*<ul>([\s\S]*?)<\/ul>/g;
for (const m of index.matchAll(counted)) {
  const items = (m[3].match(/<li>/g) ?? []).length;
  if (items !== Number(m[2])) problems.push(`index.html: "${m[1]}" says ${m[2]} but lists ${items}`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`site/ is fine: ${pages.length} pages checked.`);

// Fails on built output that would break under the GitHub Pages project path: a root-relative
// link without the base path, or a vocs CSS variable that the theme does not define.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { basePath as base } from '../base-path.mjs';

const out = fileURLToPath(new URL('../../docs/', import.meta.url));

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    // typedoc output is relative-linked and not produced by vocs.
    if (entry.isDirectory() && path !== join(out, 'api')) yield* walk(path);
    else if (entry.isFile()) yield path;
  }
}

const files = [...walk(out)];
const read = (path) => readFileSync(path, 'utf8');
const problems = [];
const unprefixed = (url) => !url.startsWith('//') && url !== base && !url.startsWith(`${base}/`);

for (const file of files.filter((f) => f.endsWith('.html'))) {
  for (const [, url] of read(file).matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    if (unprefixed(url)) problems.push(`${relative(out, file)}: link ${url}`);
  }
}

for (const file of files.filter((f) => /\.(md|txt)$/.test(f))) {
  for (const [, url] of read(file).matchAll(/(?:\]\(|href="|<!-- Source: )(\/[^)"\s]*)/g)) {
    if (unprefixed(url)) problems.push(`${relative(out, file)}: link ${url}`);
  }
}

for (const file of files.filter((f) => f.endsWith('.js'))) {
  if (read(file).includes('`/assets/md${')) {
    problems.push(`${relative(out, file)}: markdown URL without the base path`);
  }
}

const defined = new Set();
for (const file of files.filter((f) => f.endsWith('.css'))) {
  for (const [, name] of read(file).matchAll(/(--vocs-[\w-]+)\s*:/g)) defined.add(name);
}
for (const file of files.filter((f) => f.endsWith('.html'))) {
  for (const [, name] of read(file).matchAll(/var\((--vocs-[\w-]+)/g)) {
    if (!defined.has(name)) problems.push(`${relative(out, file)}: undefined ${name}`);
  }
}

const unique = [...new Set(problems)];
if (unique.length) {
  console.error(unique.slice(0, 40).join('\n'));
  console.error(`check-pages: ${unique.length} problem(s)`);
  process.exit(1);
}
console.log(`check-pages: ${files.length} files OK`);

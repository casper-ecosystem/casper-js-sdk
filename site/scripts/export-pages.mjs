// GitHub Pages has no server: each page's Markdown also goes beside the page, where its
// <link rel="alternate"> points, and .nojekyll keeps the `_`-prefixed folders Jekyll would drop.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { basePath } from '../base-path.mjs';

const built = fileURLToPath(new URL('../dist/public/', import.meta.url));
const out = fileURLToPath(new URL('../../docs/', import.meta.url));

if (!existsSync(built)) throw new Error(`no vocs build at ${built}`);

// vocs 2.14 writes the Markdown exports with root-relative links that lack the base path,
// so they are rewritten here and their manifest hashes recomputed.
const manifestFile = `${built}markdown-manifest.json`;
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
for (const route of Object.keys(manifest.files)) {
  const file = route.startsWith('/llms') ? `${built}${route.slice(1)}` : `${built}assets/md${route}`;
  const text = readFileSync(file, 'utf8').replace(/(\]\(|href="|<!-- Source: )(\/[^)"\s]*)/g, (match, lead, url) =>
    url.startsWith('//') || url === basePath || url.startsWith(`${basePath}/`) ? match : `${lead}${basePath}${url}`
  );
  writeFileSync(file, text);
  manifest.files[route] = createHash('sha256').update(text).digest('hex');
}
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}`);

rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });
cpSync(`${built}assets/md/`, out, { recursive: true });
writeFileSync(`${out}.nojekyll`, '');

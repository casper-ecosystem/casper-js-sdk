// GitHub Pages has no server: page Markdown goes where the "View as Markdown" links point,
// and .nojekyll keeps the `_`-prefixed folders Jekyll would drop.
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const built = fileURLToPath(new URL('../dist/public/', import.meta.url));
const out = fileURLToPath(new URL('../../docs/', import.meta.url));

if (!existsSync(built)) throw new Error(`no vocs build at ${built}`);
rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });
cpSync(`${built}assets/md/`, out, { recursive: true });
writeFileSync(`${out}.nojekyll`, '');

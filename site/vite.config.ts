import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { vocs } from 'vocs/vite';

import { basePath } from './base-path.mjs';

// vocs 2.14 builds these client URLs from the router path, which has the base path stripped.
const basePathFixes: Record<string, [string, string][]> = {
  'react/internal/SkipToContent.client.js': [
    ["`${path.split('#')[0]}#vocs-content`", "`${BASE}${path.split('#')[0]}#vocs-content`"]
  ],
  'react/internal/AskAi.js': [['window.location.origin + path', 'window.location.origin + BASE + path']]
};

// The dev server's Markdown route runs before Vite strips the base, so it only answers unprefixed URLs.
const buildOnlyBasePathFixes: Record<string, [string, string][]> = {
  'react/internal/markdown-url.js': [['`/assets/md${', '`${BASE}/assets/md${']]
};

function vocsBasePath(base: string): Plugin {
  let fixes = basePathFixes;
  return {
    name: 'casper:vocs-base-path',
    enforce: 'pre',
    configResolved(config) {
      if (config.command === 'build') fixes = { ...basePathFixes, ...buildOnlyBasePathFixes };
    },
    transform(code, id) {
      // Vite's dev server appends `?v=<hash>` to dependency ids.
      const path = id.split('?')[0];
      const file = Object.keys(fixes).find((f) => path.endsWith(`/vocs/dist/${f}`));
      if (!file) return;
      let out = code;
      for (const [from, to] of fixes[file]) {
        if (!out.includes(from)) throw new Error(`vocs base path fix no longer matches ${file}`);
        out = out.replace(from, to);
      }
      return `const BASE = ${JSON.stringify(base)};\n${out}`;
    }
  };
}

export default defineConfig({
  plugins: [react(), vocs(), vocsBasePath(basePath)]
});

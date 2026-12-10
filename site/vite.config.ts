import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { vocs } from 'vocs/vite';

import { basePath } from './base-path.mjs';

// vocs 2.14 builds these client URLs from the router path, which has the base path stripped.
const basePathFixes: Record<string, [string, string][]> = {
  'react/internal/markdown-url.js': [['`/assets/md${', '`${BASE}/assets/md${']],
  'react/internal/SkipToContent.client.js': [
    ["`${path.split('#')[0]}#vocs-content`", "`${BASE}${path.split('#')[0]}#vocs-content`"]
  ],
  'react/internal/AskAi.js': [['window.location.origin + path', 'window.location.origin + BASE + path']]
};

function vocsBasePath(base: string): Plugin {
  return {
    name: 'casper:vocs-base-path',
    enforce: 'pre',
    transform(code, id) {
      // Vite's dev server appends `?v=<hash>` to dependency ids.
      const path = id.split('?')[0];
      const file = Object.keys(basePathFixes).find((f) => path.endsWith(`/vocs/dist/${f}`));
      if (!file) return;
      let out = code;
      for (const [from, to] of basePathFixes[file]) {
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

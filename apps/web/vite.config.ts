import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

// Lists every emitted script, style and font in precache.json for the service worker (sw.js), so a
// cold reopen with no network has the whole app, lazy chunks included.
const precache = (): Plugin => { let id = '', out = ''; return {
  name: 'doorfare-precache',
  apply: 'build',
  configResolved(c) { out = resolve(c.root, c.build.outDir); },
  generateBundle(_options, bundle) {
    const files = Object.keys(bundle).filter(f => /\.(js|css|woff2)$/.test(f)).sort().map(f => './' + f);
    this.emitFile({type:'asset', fileName:'precache.json', source:JSON.stringify(files)});
    id = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
  },
  // Name the cache after this build, so a new deployment changes sw.js and browsers reinstall it.
  closeBundle() {
    const sw = join(out, 'sw.js');
    if (id && existsSync(sw)) writeFileSync(sw, readFileSync(sw, 'utf8').replace("'doorfare-shell-v2'", "'doorfare-shell-" + id + "'"));
  }
}; };

// Dev server proxies the API on loopback. The build is self-hosted: no CDN, fonts or remote assets.
export default defineConfig({
  plugins: [react(), tailwindcss(), precache()],
  base: './',
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, sourcemap: false }
});

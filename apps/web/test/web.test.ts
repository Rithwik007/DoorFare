import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

// Source-level checks for the browser app (decision 0023). The browser only talks to its
// own origin, imports a reviewed set of modules and never formats money or time itself.
const dir = new URL('../src/',import.meta.url);
const files = readdirSync(dir).filter(f => /\.(tsx?|css)$/.test(f)).map(f => ({f,text:readFileSync(new URL(f,dir),'utf8')}));

test('N02 R33 the web app requests only its own /api origin and loads no remote asset',()=>{
  for (const {f,text} of files) {
    const urls = [...text.matchAll(/https?:\/\/[^\s'"`)]+/g)].map(m => m[0]).filter(u => !u.startsWith('http://www.w3.org/'));
    assert.deepEqual(urls,[],f);
    for (const m of text.matchAll(/fetch\(([^,)]+)/g)) assert.equal(m[1],'path',f+' fetch target');
    assert.ok(!/XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(text),f);
    // Location only in gps.ts, which matches on the device and never sends a position (0015, 0032).
    if (f !== 'gps.ts') assert.ok(!/navigator\.geolocation|watchPosition|getCurrentPosition/.test(text),f+' reads location');
    else assert.ok(!/fetch\(|api\.|localStorage|post\(/.test(text),'gps.ts must not send or store anything');
    // Device storage only in saved.ts, under one key.
    if (f !== 'saved.ts') assert.ok(!/localStorage|sessionStorage|indexedDB/.test(text),f+' uses device storage');
  }
  const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/connect-src 'self'/);
  assert.ok(!/<link[^>]+href="https?:/.test(html));
});

test('R23 the web app imports only reviewed modules and orchestrator types',()=>{
  const allowed = new Set(['react','react-dom/client','motion/react']);
  for (const {f,text} of files) {
    for (const m of text.matchAll(/^import\s+(type\s+)?[^'"]*from\s+'([^']+)'/gm)) {
      const [,isType,name=''] = m;
      if (name.startsWith('./')) continue;
      if (name === '@doorfare/agent-orchestrator') { assert.ok(isType,f+' may import orchestrator types only'); continue; }
      assert.ok(allowed.has(name),f+' imports '+name);
    }
  }
});

test('R23 no client-side money or time formatting',()=>{
  for (const {f,text} of files) {
    assert.ok(!/toLocale(Time|Date)?String|Intl\.|new Date\(|Date\.now|toFixed\(|padStart\(|₹/.test(text),f);
  }
});

test('N02 the offline worker caches only same-origin app files, never API answers',()=>{
  const sw = readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
  assert.match(sw,/url\.origin !== self\.location\.origin/);
  assert.match(sw,/url\.pathname\.startsWith\('\/api\/'\)\) return;/);
  assert.ok(!/https?:\/\//.test(sw),'no remote URLs in the worker');
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8')) as {start_url:string;icons:{src:string}[]};
  assert.equal(manifest.start_url,'./');
  assert.ok(manifest.icons.every(i => !/^https?:/.test(i.src)));
});

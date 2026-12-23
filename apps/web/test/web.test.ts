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
  // Map images are the one thing loaded from elsewhere, from one host, as images only (decision 0040).
  assert.deepEqual([...html.matchAll(/https:\/\/[^\s;"]+/g)].map(m => m[0]),['https://tile.openstreetmap.org']);
  assert.match(html,/img-src 'self' data: https:\/\/tile\.openstreetmap\.org;/);
  assert.ok(!/referrer/i.test(html),'the tile policy needs the normal Referer header');
  assert.ok(!/<link[^>]+href="https?:/.test(html));
});

test('R23 the web app imports only reviewed modules and orchestrator types',()=>{
  const allowed = new Set(['react','react-dom/client','motion/react','leaflet']);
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

test('N02 Vercel serves the built page and forwards only /api to the Render API (decision 0035)',()=>{
  const v = JSON.parse(readFileSync(new URL('../../../vercel.json',import.meta.url),'utf8')) as
    {outputDirectory:string;buildCommand:string;installCommand:string;rewrites:{source:string;destination:string}[];headers:{source:string;headers:{key:string;value:string}[]}[]};
  assert.equal(v.outputDirectory,'apps/web/dist');
  assert.equal(v.buildCommand,'npm run build:web');
  assert.match(v.installCommand,/^npm ci --ignore-scripts/);
  // The page keeps calling its own origin; Vercel proxies, so connect-src 'self' still holds.
  const remote = v.rewrites.filter(r => /^https?:/.test(r.destination));
  assert.deepEqual(remote,[{source:'/api/:path*',destination:'https://doorfare.onrender.com/api/:path*'}]);
  assert.ok(v.rewrites.every(r => r.destination.startsWith('https://') || r.destination === '/index.html'));
  const noCache = (f:string) => v.headers.some(h => h.source === f && h.headers.some(x => x.key === 'Cache-Control' && x.value === 'no-cache'));
  assert.ok(noCache('/sw.js') && noCache('/precache.json'),'worker and its file list must not be cached by the CDN');
});

test('N02 a request open for over 4 s shows the waking note, and it clears when the request ends',()=>{
  const api = files.find(x => x.f === 'api.ts')?.text ?? '';
  assert.match(api,/setTimeout\(\(\) => \{ counted = true; slow\+\+; tell\(\); \},4000\)/);
  assert.match(api,/finally \{\s*clearTimeout\(timer\);\s*if \(counted\) \{ slow--; tell\(\); \}/);
  const shell = files.find(x => x.f === 'shell.tsx')?.text ?? '';
  assert.match(shell,/<WakeNote\/>/);
  assert.match(shell,/Waking the server/);
});

test('0040 the map library loads only when a map is opened, and OpenStreetMap is always credited',()=>{
  const of = (f:string) => files.find(x => x.f === f)?.text ?? '';
  for (const {f,text} of files) if (f !== 'map.tsx') assert.ok(!/from 'leaflet'|from '\.\/map\.tsx'/.test(text),f+' must not load the map eagerly');
  assert.match(of('go.tsx'),/lazy\(\(\) => import\('\.\/map\.tsx'\)/);
  assert.match(of('map.tsx'),/attributionControl:true/);
  assert.match(of('map.tsx'),/attribution:'<a href="'\+esc\(view\.tiles\.creditUrl\)/);
  assert.ok(!/setAttribution|leaflet-control-attribution/.test(of('styles.css')),'the credit is not hidden');
});

test('0042 a broken part, an outdated page or an error page cannot leave the traveller with a blank screen',()=>{
  const of = (f:string) => files.find(x => x.f === f)?.text ?? '', sw = readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
  assert.match(of('App.tsx'),/<Guard name=[\s\S]+<Travel\/>[\s\S]+<\/Guard>/);
  assert.match(of('go.tsx'),/import\('\.\/map\.tsx'\)[\s\S]{0,260}\.catch\(/);
  // The offline copy is replaced only by a good web page, and a web page is never kept as a script.
  assert.match(sw,/if \(r\.ok && \(r\.headers\.get\('content-type'\) \|\| ''\)\.includes\('text\/html'\)\) \{ const copy/);
  assert.match(sw,/if \(r\.ok && !\(r\.headers\.get\('content-type'\) \|\| ''\)\.includes\('text\/html'\)\)/);
  const vercel = JSON.parse(readFileSync(new URL('../../../vercel.json',import.meta.url),'utf8')) as {rewrites:{source:string;destination:string}[]};
  assert.equal(vercel.rewrites.find(r => r.destination === '/index.html')?.source,'/((?!assets/|api/).*)');
});

test('0042 only the latest search may change the page',()=>{
  const go = files.find(x => x.f === 'go.tsx')?.text ?? '';
  assert.match(go,/const mine = \+\+turn\.current, stale = \(\) => mine !== turn\.current;/);
  assert.equal(go.match(/if \(stale\(\)\) return;/g)?.length,3);
});

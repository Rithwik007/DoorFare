// Local workspace server. Binds loopback only, serves the built web app from apps/web/dist
// and the API under /api. Logs fixed event codes only: never bodies, messages or headers.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createMemory, localRules, openSqliteRepository, parseSample } from '@doorfare/agent-orchestrator';
import { randomBytes } from 'node:crypto';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { chatIntent, chatProvider } from './openai.ts';
import { hindsightPort, readHindsight } from './hindsight.ts';
import { fileMemoryPort, fileRegistry } from './memory-store.ts';

const root = resolve(import.meta.dirname, '..', '..', '..');
const parsed = parseSample(JSON.parse(readFileSync(join(root, 'sample', 'doorfare-sample.json'), 'utf8')));
if (!parsed.ok) throw new Error('sample_invalid');
const config = readConfig(process.env);
if (!config.ok) { process.stderr.write('provider_config_rejected: ' + config.code + '\n'); process.exit(1); }
const chosen = config.value;
const provider = chosen.provider === 'local_rules' ? localRules
  : () => chatProvider({id:chosen.provider, baseUrl:chosen.baseUrl, model:chosen.model, apiKey:chosen.apiKey, fetch:globalThis.fetch});
const label = chosen.provider === 'local_rules' ? 'local rule interpreter (no model)' : chosen.provider + ' · ' + chosen.model;
// Compiled public timetables (npm run build:timetable). Missing folder = trip planning off.
const compiled = join(root, 'data', 'compiled');
// Journey order: Hyderabad feeds first, then Bengaluru, then anything else alphabetically.
const order = ['hyderabad', 'hmrl', 'tgsrtc', 'bmtc'];
const rank = (f: string) => { const i = order.indexOf(f); return i < 0 ? order.length : i; };
// Shipped packs (timetables/*.json.gz) load first; a local compile (data/compiled) overrides one.
const packed = join(root, 'timetables');
const sources = new Map<string, () => string>();
if (existsSync(packed)) for (const f of readdirSync(packed).filter(n => /^[a-z0-9_-]+\.json\.gz$/.test(n)))
  sources.set(f.replace(/\.json\.gz$/, ''), () => gunzipSync(readFileSync(join(packed, f))).toString('utf8'));
if (existsSync(compiled)) for (const f of readdirSync(compiled).filter(n => /^[a-z0-9_-]+\.json$/.test(n)))
  sources.set(f.replace(/\.json$/, ''), () => readFileSync(join(compiled, f), 'utf8'));
const timetables = Object.fromEntries([...sources.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  .map(k => [k, JSON.parse(sources.get(k)?.() ?? 'null')]));
const intent = chosen.provider === 'local_rules' ? undefined
  : chatIntent({baseUrl:chosen.baseUrl, model:chosen.model, apiKey:chosen.apiKey, fetch:globalThis.fetch});
// Memory (decision 0028): Hindsight when HINDSIGHT_URL is set, otherwise the local file store.
// DOORFARE_MEMORY=off switches memory off entirely. The registry always stays local.
const hs = readHindsight(process.env);
if (!hs.ok) { process.stderr.write('memory_config_rejected: ' + hs.code + '\n'); process.exit(1); }
const state = resolve(process.env.DOORFARE_DATA_DIR ?? join(root, 'data', 'state'));
const memoryOff = (process.env.DOORFARE_MEMORY ?? '').trim().toLowerCase() === 'off';
const memoryLabel = memoryOff ? 'off' : hs.value ? 'hindsight' : 'local';
const memory = memoryOff ? undefined : createMemory(hs.value ? hindsightPort(hs.value, globalThis.fetch) : fileMemoryPort(join(state, 'memory.json')),
  fileRegistry(join(state, 'memory-owners.json')), () => 'b_' + randomBytes(12).toString('base64url'));
// Durable sessions (decision 0013): SQLite in the state folder. DOORFARE_STORE=off keeps them in memory.
const storeOff = (process.env.DOORFARE_STORE ?? '').trim().toLowerCase() === 'off';
let repository: ReturnType<typeof openSqliteRepository> | undefined;
if (!storeOff) {
  try { mkdirSync(state, {recursive:true}); repository = openSqliteRepository(join(state, 'sessions.db')); }
  catch { process.stderr.write('store_unavailable: sessions stay in memory\n'); }
}
// Local stop files for on-device GPS matching (decision 0032): data/stops/<city>.json, git-ignored.
// Missing file = GPS off for that city. Built with tools/build-stopfile.mts from downloaded feeds.
const stopFiles = new Map<string, unknown>();
const stopFile = (city: string) => {
  if (!/^[a-z0-9_-]+$/.test(city)) return null;
  if (!stopFiles.has(city)) {
    const f = join(root, 'data', 'stops', city + '.json');
    try { stopFiles.set(city, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null); } catch { stopFiles.set(city, null); }
  }
  return stopFiles.get(city) as ReturnType<NonNullable<Parameters<typeof createApp>[0]['stopFile']>>;
};
const app = createApp({stopFile, memoryLabel, ...(repository ? {repository} : {}), ...(memory ? {memory} : {}),sample:parsed.value, provider, providerLabel:label, timeoutMs:chosen.provider === 'local_rules' ? 5000 : 60000, timetables,
  ...(intent ? {intent} : {})});

const dist = join(root, 'apps', 'web', 'dist');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.svg':'image/svg+xml', '.json':'application/json', '.woff2':'font/woff2',
  '.webmanifest':'application/manifest+json'};
const port = Number(process.env.PORT ?? 8787);
// Loopback by default. A deployment sets HOST=0.0.0.0 behind its HTTPS proxy.
const host = process.env.HOST ?? '127.0.0.1';

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  res.setHeader('x-content-type-options', 'nosniff');
  if (url.pathname === '/api/health') {
    res.writeHead(200, {'content-type':'application/json', 'cache-control':'no-store'});
    res.end(JSON.stringify({ok:true, timetables:Object.keys(timetables)}));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    let size = 0; const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => { size += c.length; if (size > 16384) req.destroy(); else chunks.push(c); });
    req.on('end', async () => {
      let body: unknown = null;
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { body = null; }
      const out = body === null ? {status:400, body:{error:'invalid_json'}} : await app.handle(req.method ?? 'GET', url.pathname, body);
      res.writeHead(out.status, {'content-type':'application/json', 'cache-control':'no-store'});
      res.end(JSON.stringify(out.body));
    });
    return;
  }
  const file = normalize(join(dist, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  const target = file.startsWith(dist + sep) && existsSync(file) && statSync(file).isFile() ? file : join(dist, 'index.html');
  if (!existsSync(target)) { res.writeHead(503, {'content-type':'text/plain'}); res.end('Build the web app first: npm.cmd run build:web'); return; }
  res.writeHead(200, {'content-type':types[extname(target)] ?? 'application/octet-stream'});
  res.end(readFileSync(target));
}).listen(port, host, () => process.stdout.write('DoorFare workspace on http://' + host + ':' + port + ' · provider: ' + label + ' · timetables: ' + (Object.keys(timetables).join(', ') || 'none') + ' · memory: ' + memoryLabel + ' · sessions: ' + (repository ? 'sqlite' : 'memory') + '\n'));

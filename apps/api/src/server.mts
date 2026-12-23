// Local workspace server. Binds loopback only, serves the built web app from apps/web/dist
// and the API under /api. Logs fixed event codes only: never bodies, messages or headers.
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createMemory, decodeTimetable, findPlaces, localRules, openSqliteRepository, parseSample } from '@doorfare/agent-orchestrator';
import { randomBytes } from 'node:crypto';
import { createApp } from './app.ts';
import { mapFile } from './geometry.ts';
import { staticFile } from './static.ts';
import { liveSource, vehicleSource } from './gtfsrt.ts';
import { readConfig } from './config.ts';
import { chatIntent, chatProvider } from './openai.ts';
import { hindsightPort, hindsightTimeout, readHindsight } from './hindsight.ts';
import { fileMemoryPort, fileRegistry, keyedRegistry } from './memory-store.ts';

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
// The compact form of either (tools/build-region.mts) costs a fraction of the memory, so it wins (decision 0037).
const load = (k: string) => existsSync(join(compiled, k + '.dft')) ? decodeTimetable(readFileSync(join(compiled, k + '.dft'))) : JSON.parse(sources.get(k)?.() ?? 'null');
const timetables = Object.fromEntries([...sources.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  .map(k => [k, load(k)]));
const region = existsSync(join(compiled, 'india.dft')) ? load('india') : undefined;
// The first search builds its name index; do that before anyone is waiting for it.
if (region) findPlaces(region, 'hyderabad', 1);
const intent = chosen.provider === 'local_rules' ? undefined
  : chatIntent({baseUrl:chosen.baseUrl, model:chosen.model, apiKey:chosen.apiKey, fetch:globalThis.fetch});
// Memory (decision 0028): Hindsight when HINDSIGHT_URL is set, otherwise the local file store.
// DOORFARE_MEMORY=off switches memory off entirely. The registry always stays local.
const hs = readHindsight(process.env);
if (!hs.ok) { process.stderr.write('memory_config_rejected: ' + hs.code + '\n'); process.exit(1); }
const state = resolve(process.env.DOORFARE_DATA_DIR ?? join(root, 'data', 'state'));
const memoryOff = (process.env.DOORFARE_MEMORY ?? '').trim().toLowerCase() === 'off';
const memoryLabel = memoryOff ? 'off' : hs.value ? 'hindsight' : 'local';
// DOORFARE_MEMORY_SECRET (32+ characters) derives bank aliases from owner ids (decision 0033), so a
// deployment without a persistent disk keeps finding each traveller's Hindsight bank after a restart.
const secret = (process.env.DOORFARE_MEMORY_SECRET ?? '').trim();
if (secret && secret.length < 32) { process.stderr.write('memory_config_rejected: secret_short\n'); process.exit(1); }
const owners = fileRegistry(join(state, 'memory-owners.json'));
const memory = memoryOff ? undefined : createMemory(hs.value ? hindsightPort(hs.value, globalThis.fetch, hindsightTimeout(process.env)) : fileMemoryPort(join(state, 'memory.json')),
  secret ? keyedRegistry(owners, secret) : owners, () => 'b_' + randomBytes(12).toString('base64url'));
// Durable sessions (decision 0013): SQLite in the state folder. DOORFARE_STORE=off keeps them in memory.
const storeOff = (process.env.DOORFARE_STORE ?? '').trim().toLowerCase() === 'off';
let repository: ReturnType<typeof openSqliteRepository> | undefined;
if (!storeOff) {
  try { mkdirSync(state, {recursive:true}); repository = openSqliteRepository(join(state, 'sessions.db')); }
  catch { process.stderr.write('store_unavailable: sessions stay in memory\n'); }
}
// Local stop files for on-device GPS matching (decision 0032): data/stops/<city>.json, git-ignored.
// Missing file = GPS off for that city. Built with tools/build-stopfile.mts from downloaded feeds.
const stopsDir = resolve(process.env.DOORFARE_STOPS_DIR ?? join(root, 'data', 'stops'));
const stopFiles = new Map<string, unknown>();
const stopFile = (city: string) => {
  if (!/^[a-z0-9_-]+$/.test(city)) return null;
  if (!stopFiles.has(city)) {
    // Plain or gzipped; DOORFARE_STOPS_DIR points elsewhere (on Render: /etc/secrets, uploaded as secret files).
    // <city>.json.gz.b64 is gzip as base64 text, for hosts whose secret files take pasted text only.
    const f = join(stopsDir, city + '.json'), gz = f + '.gz', b64 = gz + '.b64';
    try { stopFiles.set(city, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8'))
      : existsSync(gz) ? JSON.parse(gunzipSync(readFileSync(gz)).toString('utf8'))
      : existsSync(b64) ? JSON.parse(gunzipSync(Buffer.from(readFileSync(b64, 'utf8').replace(/\s+/g, ''), 'base64')).toString('utf8'))
      : null); } catch { stopFiles.set(city, null); }
  }
  return stopFiles.get(city) as ReturnType<NonNullable<Parameters<typeof createApp>[0]['stopFile']>>;
};
// Live bus updates (decision 0039). DOORFARE_LIVE=off keeps the server from ever asking for them.
const liveOff = (process.env.DOORFARE_LIVE ?? '').trim().toLowerCase() === 'off';
const live = region && !liveOff ? liveSource('https://maps.reclaim.city', ['apsrtc', 'tgsrtc'], globalThis.fetch) : undefined;
const vehicles = live ? vehicleSource('https://maps.reclaim.city', ['apsrtc', 'tgsrtc'], globalThis.fetch) : undefined;
const geo = join(compiled, 'india.geo'), map = region && existsSync(geo) ? mapFile(geo) : undefined;
const app = createApp({...(vehicles ? {vehicles} : {}), ...(map ? {map} : {}), ...(live ? {live} : {}), ...(region ? {region} : {}), stopFile, memoryLabel, ...(repository ? {repository} : {}), ...(memory ? {memory} : {}),sample:parsed.value, provider, providerLabel:label, timeoutMs:chosen.provider === 'local_rules' ? 5000 : 60000, timetables,
  ...(intent ? {intent} : {})});

const dist = join(root, 'apps', 'web', 'dist');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.svg':'image/svg+xml', '.json':'application/json', '.woff2':'font/woff2',
  '.webmanifest':'application/manifest+json'};
const port = Number(process.env.PORT ?? 8787);
// Loopback by default. A deployment sets HOST=0.0.0.0 behind its HTTPS proxy.
const host = process.env.HOST ?? '127.0.0.1';

const answer = (req: IncomingMessage, res: ServerResponse) => {
  // Only the path is used; a malformed address must not throw (decision 0042).
  const url = {pathname:(req.url ?? '/').split(/[?#]/, 1)[0] ?? '/'};
  res.setHeader('x-content-type-options', 'nosniff');
  if (url.pathname === '/api/health') {
    res.writeHead(200, {'content-type':'application/json', 'cache-control':'no-store'});
    res.end(JSON.stringify({ok:true, timetables:Object.keys(timetables)}));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    let size = 0; const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => { size += c.length; if (size <= 16384) chunks.push(c); else if (size > 1_000_000) req.destroy(); });
    req.on('end', async () => {
      if (size > 16384) { res.writeHead(413, {'content-type':'application/json', 'cache-control':'no-store'}); res.end('{"error":"too_large"}'); return; }
      let body: unknown = null;
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { body = null; }
      // Any thrown error becomes a fixed 500 instead of an unhandled rejection that ends the process.
      let out: {status:number; body:unknown};
      try { out = body === null ? {status:400, body:{error:'invalid_json'}} : await app.handle(req.method ?? 'GET', url.pathname, body); }
      catch { process.stderr.write('request_failed\n'); out = {status:500, body:{error:'internal_invariant'}}; }
      res.writeHead(out.status, {'content-type':'application/json', 'cache-control':'no-store'});
      res.end(JSON.stringify(out.body));
    });
    return;
  }
  const found = staticFile(dist, req.url, p => existsSync(p) && statSync(p).isFile()), target = found.file;
  if (!target) { res.writeHead(404, {'content-type':'text/plain'}); res.end('Not found'); return; }
  if (!existsSync(target)) { res.writeHead(503, {'content-type':'text/plain'}); res.end('Build the web app first: npm.cmd run build:web'); return; }
  res.writeHead(200, {'content-type':types[extname(target)] ?? 'application/octet-stream', 'cache-control':found.immutable ? 'public, max-age=31536000, immutable' : 'no-cache'});
  res.end(readFileSync(target));
};
createServer((req, res) => {
  // Nothing one request does may end the server for everyone else.
  try { answer(req, res); }
  catch { process.stderr.write('request_failed\n'); if (!res.headersSent) res.writeHead(500, {'content-type':'text/plain'}); res.end(); }
}).listen(port, host, () => process.stdout.write('DoorFare workspace on http://' + host + ':' + port + ' · provider: ' + label + ' · timetables: ' + (Object.keys(timetables).join(', ') || 'none') + ' · any-town: ' + (region ? region.stops.length + ' stops' : 'off') + ' · live buses: ' + (live ? 'on' : 'off') + ' · map: ' + (map ? 'on' : 'off') + ' · memory: ' + memoryLabel + ' · sessions: ' + (repository ? 'sqlite' : 'memory') + ' · gps stops: ' + (['hyderabad', 'bmtc'].filter(c => stopFile(c)).join(', ') || 'none') + '\n'));

// Local workspace server. Binds loopback only, serves the built web app from apps/web/dist
// and the API under /api. Logs fixed event codes only: never bodies, messages or headers.
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { localRules, parseSample } from '@doorfare/agent-orchestrator';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { chatProvider } from './openai.ts';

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
const rank = (f: string) => { const i = order.indexOf(f.replace(/\.json$/, '')); return i < 0 ? order.length : i; };
const timetables = Object.fromEntries(existsSync(compiled) ? readdirSync(compiled).filter(f => /^[a-z0-9_-]+\.json$/.test(f))
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  .map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(compiled, f), 'utf8'))]) : []);
const app = createApp({sample:parsed.value, provider, providerLabel:label, timeoutMs:chosen.provider === 'local_rules' ? 5000 : 60000, timetables});

const dist = join(root, 'apps', 'web', 'dist');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.svg':'image/svg+xml', '.json':'application/json', '.woff2':'font/woff2'};
const port = Number(process.env.PORT ?? 8787);
// Loopback by default. A deployment sets HOST=0.0.0.0 behind its HTTPS proxy.
const host = process.env.HOST ?? '127.0.0.1';

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  res.setHeader('x-content-type-options', 'nosniff');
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
}).listen(port, host, () => process.stdout.write('DoorFare workspace on http://' + host + ':' + port + ' · provider: ' + label + ' · timetables: ' + (Object.keys(timetables).join(', ') || 'none') + '\n'));

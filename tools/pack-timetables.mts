// Pack compiled timetables (data/compiled/*.json) into timetables/<key>.json.gz for deployment.
// Refuses anything that still looks like a coordinate (decision 0009): compiled files keep
// stop names, zones and walking seconds only.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = join(import.meta.dirname, '..');
const from = join(root, 'data', 'compiled'), to = join(root, 'timetables');
for (const f of readdirSync(from).filter(n => /^[a-z0-9_-]+\.json$/.test(n))) {
  const text = readFileSync(join(from, f), 'utf8');
  if (/\d+\.\d{4,}/.test(text)) { process.stderr.write(f + ': coordinate-like value found, not packed\n'); process.exit(1); }
  JSON.parse(text);
  const out = gzipSync(text, { level: 9 });
  writeFileSync(join(to, f + '.gz'), out);
  process.stdout.write(f + '.gz ' + out.length + ' bytes\n');
}

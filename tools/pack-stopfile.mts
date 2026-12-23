// Packs data/stops/<city>.json into data/stops/<city>.json.gz.b64 (gzip as base64 text) for upload
// as a host secret file (decision 0033). Output stays in the git-ignored data folder. Prints sizes
// only, never content.  Usage: node tools/pack-stopfile.mts hyderabad bmtc
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = resolve(import.meta.dirname, '..', 'data', 'stops');
for (const city of process.argv.slice(2)) {
  if (!/^[a-z0-9_-]+$/.test(city)) { process.stderr.write('bad city key\n'); process.exit(1); }
  const text = readFileSync(join(dir, city + '.json'), 'utf8');
  JSON.parse(text);
  const out = gzipSync(text, {level:9}).toString('base64');
  writeFileSync(join(dir, city + '.json.gz.b64'), out, 'utf8');
  process.stdout.write(city + '.json.gz.b64 · ' + Math.round(out.length / 1024) + ' KB\n');
}

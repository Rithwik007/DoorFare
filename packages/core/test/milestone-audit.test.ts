import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = import.meta.dirname;
const audit = readFileSync(join(dir,'../../../docs/milestone-1-coverage.md'),'utf8');

test('REPLAY every milestone clause has named evidence', () => {
  const rows = audit.split('\n').filter(line => /^\| (?:R16|A05) \|/.test(line));
  assert.ok(rows.length >= 10);
  assert.ok(!audit.includes('MISSING'),'MISSING clause in milestone audit');
  for (const row of rows) assert.match(row,/`(?:R16|A05-core) [^`]+`/);
});

test('REPLAY every referenced name exists as a gated test declaration', () => {
  const names = new Set<string>();
  for (const file of readdirSync(dir).filter(f => f.endsWith('.test.ts'))) {
    const source = readFileSync(join(dir,file),'utf8');
    for (const m of source.matchAll(/^test\(['"]((?:R16|A05-core) [^'"]+)['"],/gm)) {
      if (m[1]) names.add(m[1]);
    }
  }
  const references = [...audit.matchAll(/`([^`]+)`/g)];
  assert.ok(references.length);
  for (const [,name] of references) assert.ok(name && names.has(name),name);
});

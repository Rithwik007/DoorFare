import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditPackages, checkSource, manifestErrors } from '../../../tools/boundaries.mts';

const owner = 'packages/agent-orchestrator';
const file = owner + '/src/index.ts';
test('R34 only the orchestrator may consume Zod and prefixed Node builtins in production', () => {
  for (const dep of ['node:crypto','node:fs','zod','@doorfare/core','@doorfare/reality-checker','@doorfare/storage'])
    assert.deepEqual(checkSource(file, "import '" + dep + "'"), [], dep);
  for (const dep of ['fs','crypto','node:not_real','zod/v4','openai',
    '@doorfare/core/src/leg.ts','../../core/src/index.ts','../../../apps/web/src/index.ts'])
    assert.ok(checkSource(file, "export * from '" + dep + "'").length, dep);
  assert.deepEqual(manifestErrors(owner, {dependencies:{zod:'4.6.7'}}), []);
  assert.ok(manifestErrors(owner, {dependencies:{zod:'^4.6.7'}}).length);
  for (const pkg of ['packages/core','packages/reality-checker']) {
    assert.ok(manifestErrors(pkg, {dependencies:{zod:'4.6.7'}}).length);
    for (const dep of ['node:crypto','zod']) assert.ok(checkSource(pkg+'/src/index.ts', "import('"+dep+"')").length);
  }
  for (const target of ['apps/web/src/index.ts','packages/core/src/index.ts','node_modules/other/index.d.ts'])
    assert.ok(checkSource(file, "import 'zod'", () => target).length);
  const audit = auditPackages();
  assert.ok(audit.files.includes(file));
  assert.deepEqual(audit.errors, []);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditPackages, checkSource, manifestErrors } from '../../../tools/boundaries.mts';

const checker = 'packages/reality-checker/src/index.ts';
const core = 'packages/core/src/index.ts';

test('BOUNDARY real workspace sources, tests and package manifests obey the dependency table', () => {
  const audit = auditPackages();
  assert.ok(audit.files.includes(core));
  assert.ok(audit.files.includes(checker));
  assert.deepEqual(audit.errors, []);
});

test('BOUNDARY resolves local and public entry imports and ignores prose and comments', () => {
  assert.deepEqual(checkSource(checker, [
    "import type { Journey } from '@doorfare/core'",
    "export * from './transfers.ts'",
    "const c = import('@doorfare/core')",
    "// import 'node:fs'",
    "const text = \"require('node:fs')\""
  ].join('\n')), []);
  assert.deepEqual(checkSource(core, "export { plan } from './planner.ts'"), []);
});

test('BOUNDARY rejects static, dynamic, type, export, require and unresolved loads', () => {
  for (const code of [
    "import 'node:fs'", "import '@doorfare/storage'", "export * from '@doorfare/core/src/time.ts'",
    "import type { Secret } from '../../core/src/time.ts'", "type X = import('../../core/src/index.ts').Day",
    "import db = require('node:sqlite')", "require('node:fs')", "import('node:fs')", "import(name)",
    "require(name)", "import './does-not-exist.ts'", "export * from './Transfers.ts'",
    "import '../../../apps/web/src/page.ts'", "import '@doorfare/CORE'"
  ]) assert.ok(checkSource(checker, code).length, code);
  for (const code of ["import '@doorfare/core'", "import 'node:path'", "import '../../reality-checker/src/index.ts'"])
    assert.ok(checkSource(core, code).length, code);
});

test('BOUNDARY aliases, app edges, deep relative imports and wrong public targets fail by resolved owner', () => {
  const forbidden = [
    [checker, "import '#store'", 'packages/storage/src/index.ts'],
    [checker, "import '@doorfare/core'", 'packages/core/src/time.ts'],
    [checker, "import '@doorfare/core'", 'packages/storage/src/index.ts'],
    [checker, "import '../../core/src/index.ts'", core],
    ['packages/future/src/main.ts', "import '#web'", 'apps/web/src/index.ts'],
    ['packages/future/test/helper.ts', "import '#web'", 'apps/web/src/index.ts'],
    ['apps/web/src/index.ts', "export * from '@doorfare/core'", core],
  ] as const;
  for (const [owner, code, target] of forbidden)
    assert.ok(checkSource(owner, code, () => target).length, owner);
});

test('BOUNDARY production and test imports differ, and manifests cannot grant new permissions', () => {
  const code = "import { test } from 'node:test'";
  assert.deepEqual(checkSource('packages/core/test/example.ts', code), []);
  assert.ok(checkSource(core, code).length);
  assert.deepEqual(checkSource('packages/core/test/example.ts', "import ts from 'typescript'"), []);
  assert.ok(checkSource(core, "import ts from 'typescript'").length);
  assert.ok(manifestErrors('packages/core', { dependencies: { 'node-lib': '1' } }).length);
  assert.ok(manifestErrors('packages/reality-checker', { optionalDependencies: { '@doorfare/storage': '*' } }).length);
  assert.deepEqual(manifestErrors('packages/reality-checker', {}), []);
});

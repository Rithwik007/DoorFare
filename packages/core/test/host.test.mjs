import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const banned = new Set([
  'Date', 'Intl', 'Temporal', 'performance', 'fetch', 'process', 'require', 'fs',
  'timers', 'localStorage', 'sessionStorage', 'setTimeout', 'clearTimeout', 'setInterval',
  'clearInterval', 'setImmediate', 'clearImmediate', 'requestAnimationFrame', 'cancelAnimationFrame',
  'queueMicrotask', 'globalThis', 'window', 'document', 'navigator', 'console', 'eval', 'Function'
]);

test('time: every core source stays independent of host APIs', () => {
  const root = join(import.meta.dirname, '..', 'src');
  const files = readdirSync(root,{recursive:true,withFileTypes:true}).filter(f => f.isFile());
  assert.ok(files.length > 0);
  for (const f of files) {
    const path = join(f.parentPath, f.name);
    const text = readFileSync(path, 'utf8');
    const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
    function inspect(node) {
      if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
        assert.ok(!banned.has(node.text), f.name + ' uses ' + node.text);
      }
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        assert.match(node.moduleSpecifier.text, /^\.\/[\w-]+\.ts$/, f.name);
      }
      assert.notEqual(node.kind, ts.SyntaxKind.ImportKeyword, f.name + ' dynamic import');
      ts.forEachChild(node, inspect);
    }
    inspect(tree);
  }
});

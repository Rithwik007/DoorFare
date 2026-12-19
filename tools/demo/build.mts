import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { parseSample } from '../../packages/core/src/index.ts';
import { unsafe } from '../privacy.mts';

const here = import.meta.dirname;
const root = join(here, '../..');
const core = join(root, 'packages/core/src');
const read = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');

function emit(path: string) {
  const result = ts.transpileModule(read(path), {
    fileName: path,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      removeComments: true, newLine: ts.NewLineKind.LineFeed
    },
    reportDiagnostics: true
  });
  if (result.diagnostics?.length || /<\/script/i.test(result.outputText)) throw Error('Unsafe compiler output');
  return result.outputText.trimEnd();
}

// Resolve only literal sibling imports. The inline runtime never consults a host loader.
function dependencies(js: string) {
  const names = new Set<string>();
  const source = ts.createSourceFile('bundle.js', js, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  function visit(node: ts.Node) {
    if (node.kind === ts.SyntaxKind.ImportKeyword || ts.isImportDeclaration(node) ||
        ts.isExportDeclaration(node)) throw Error('Unresolved import');
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require') {
      const arg = node.arguments[0];
      if (!arg || !ts.isStringLiteral(arg) || node.arguments.length !== 1 ||
          !/^\.\/[a-z0-9-]+\.ts$/.test(arg.text)) throw Error('Non-local module');
      names.add(arg.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return names;
}

function coreTable() {
  const allowed = new Set(readdirSync(core).map(name => './' + name));
  const entries = new Map<string, string>();
  function include(name: string) {
    if (entries.has(name)) return;
    if (!allowed.has(name)) throw Error('Missing core module');
    const js = emit(join(core,name));
    entries.set(name, js);
    for (const child of dependencies(js)) include(child);
  }
  include('./index.ts');
  return [...entries.keys()].sort().map(name =>
    JSON.stringify(name) + ': function(exports, require) {\n' + entries.get(name) + '\n}'
  ).join(',\n');
}

export function verifyDemo(html: string) {
  if (unsafe(html) || /https?:|(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker)\b/i.test(html))
    throw Error('Network or private data in demo');
  const script = html.split('<script>')[1]?.split('</script>')[0];
  if (!script || (html.match(/<script\b/gi) ?? []).length !== 2 ||
      (html.match(/<\/script>/gi) ?? []).length !== 2) throw Error('Unexpected scripts');
  const shell = html.replace(script, '');
  if (/<(?:link|base|iframe|object|embed|img|audio|video|source|track|image|use)\b|\s(?:src|srcset|href|action|poster|ping|background|data|on\w+)\s*=|@import|(?:url|image-set)\s*\(|http-equiv\s*=\s*["']?refresh/i.test(shell))
    throw Error('External resource in demo');
  const ids = [...script.matchAll(/^"([^"]+)": function\(exports, require\)/gm)].map(m => m[1]);
  const allowed = readdirSync(core).map(name => './' + name);
  if (!ids.includes('./index.ts') || new Set(ids).size !== ids.length ||
      ids.some(id => !id || !allowed.includes(id) || !/^\.\/[a-z0-9-]+\.ts$/.test(id)))
    throw Error('Invalid module table');
  for (const name of dependencies(script)) if (!ids.includes(name)) throw Error('Missing module');
}

export function buildDemo() {
  const sample: unknown = JSON.parse(read(join(root, 'sample/doorfare-sample.json')));
  const data = JSON.stringify(sample);
  if (!parseSample(sample).ok || unsafe(data) || /"(lat|lon|lng|latitude|longitude|coordinates)"\s*:/i.test(data))
    throw Error('Invalid or private sample');
  const runtime = [
    '(() => {', '"use strict";', 'const modules = {', coreTable(), '};',
    'const cache = new Map();',
    'function require(id) {',
    '  if (!Object.hasOwn(modules, id)) throw Error("Missing local module");',
    '  if (!cache.has(id)) {',
    '    const exports = {};',
    '    cache.set(id, exports);',
    '    modules[id](exports, require);',
    '  }',
    '  return cache.get(id);',
    '}',
    emit(join(here,'page.ts')),
    'start(require("./index.ts"));', '})();'
  ].join('\n');
  const html = read(join(here,'template.html'))
    .replace('<!--sample-->', () => data.replaceAll('<','\\u003c'))
    .replace('<!--runtime-->', () => runtime);
  verifyDemo(html);
  return html;
}

if (import.meta.main) {
  const html = buildDemo();
  mkdirSync(join(root, 'demo'), {recursive:true});
  writeFileSync(join(root, 'demo/doorfare.html'), html, 'utf8');
  console.log('demo/doorfare.html', Buffer.byteLength(html), 'bytes');
}

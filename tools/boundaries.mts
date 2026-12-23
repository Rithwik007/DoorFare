// Test tooling only. Rules apply to production imports and re-exports regardless of syntax.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { isBuiltin } from 'node:module';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const agent = 'packages/agent-orchestrator';
const rules: Readonly<Record<string, readonly string[]>> = {
  'packages/core': [],
  'packages/reality-checker': ['core'],
  'packages/storage': ['core'],
  'packages/timetable': [],
  'packages/agent-orchestrator': ['core', 'reality-checker', 'timetable', 'storage'],
  'apps/api': ['agent-orchestrator'],
  'apps/web': ['agent-orchestrator']
};
// The Node API may use prefixed builtins (http, crypto) like the orchestrator.
const nodeHosts = new Set([agent, 'packages/storage', 'apps/api']);

function owner(file: string) {
  return file.split('/').slice(0, 2).join('/');
}

function testing(file: string) {
  return /^(test|test-support)$/.test(file.split('/')[2] ?? '');
}

function allowed(from: string, name: string) {
  return rules[from]?.some(pkg => name === '@doorfare/' + pkg) ?? false;
}

export function manifestErrors(from: string, manifest: Record<string, unknown>) {
  const errors: string[] = [];
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, version] of Object.entries(manifest[key] ?? {})) {
      if (from === agent && key === 'dependencies' && name === 'zod' && version === '4.6.7') continue;
      if (!allowed(from, name)) errors.push(from + ' disallows ' + name);
    }
  }
  return errors;
}

type Resolve = (name: string, file: string) => string | undefined;
function resolveWithConfig(file: string): Resolve {
  const base = join(root, owner(file));
  const test = join(base, 'tsconfig.test.json');
  const config = testing(file) && existsSync(test) ? test : join(base, 'tsconfig.json');
  const read = ts.readConfigFile(config, ts.sys.readFile);
  if (read.error) throw Error('Cannot read compiler config for ' + owner(file));
  const { options } = ts.parseJsonConfigFileContent(read.config, ts.sys, base, {}, config);
  return (name, from) => {
    const module = ts.resolveModuleName(name, join(root, from), options, ts.sys,
      undefined, undefined, ts.ModuleKind.ESNext).resolvedModule;
    if (!module) return undefined;
    const target = realpathSync.native(module.resolvedFileName);
    return relative(root, target).split(sep).join('/');
  };
}

function permitted(file: string, name: string, resolveImport: Resolve) {
  const from = owner(file);
  if (name.startsWith('node:')) return (testing(file) || nodeHosts.has(from)) && isBuiltin(name);
  const target = resolveImport(name, file);
  if (!target || (target.startsWith('apps/') && owner(target) !== from)) return false;
  if (from === agent && name === 'zod')
    return target === 'node_modules/zod/index.d.cts' || target === agent + '/node_modules/zod/index.d.cts';
  if (testing(file) && name === 'typescript') return target === 'node_modules/typescript/lib/typescript.d.ts';
  if (name.startsWith('./') || name.startsWith('../')) {
    // Compare the spelling as well as the real owner, even on case-insensitive filesystems.
    const written = relative(root, resolve(root, file, '..', name)).split(sep).join('/');
    if (written !== target) return false;
    if (testing(file) && target.startsWith('tools/')) return true;
    return owner(target) === from && (testing(file) || target.startsWith(from + '/src/'));
  }
  return allowed(from, name) && target === 'packages/' + name.slice('@doorfare/'.length) + '/src/index.ts';
}

export function checkSource(file: string, source: string, resolveImport = resolveWithConfig(file)) {
  const errors: string[] = [];
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  function check(arg: ts.Node | undefined) {
    const name = arg && ts.isStringLiteralLike(arg) ? arg.text : undefined;
    if (!name || !permitted(file, name, resolveImport)) errors.push(file + ' disallows ' + (name ?? 'computed import'));
  }
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) check(node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node)) {
      check(ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined);
    } else if (ts.isExternalModuleReference(node)) {
      check(node.expression);
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword
        || (ts.isIdentifier(callee) && callee.text === 'require')
        || (ts.isPropertyAccessExpression(callee) && callee.name.text === 'require')) check(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return errors;
}

function walk(dir: string, files: string[]) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (['node_modules', 'coverage', 'dist'].includes(entry.name)) continue;
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) walk(path, files);
    else if (/\.[cm]?[jt]sx?$/.test(path)) files.push(path);
  }
}

export function auditPackages() {
  const files: string[] = [], errors: string[] = [];
  walk('packages', files);
  if (existsSync(join(root, 'apps', 'api'))) walk('apps/api', files);
  const configs = new Map<string, Resolve>();
  for (const file of files) {
    const from = owner(file);
    const key = from + (testing(file) ? '/test' : '/src');
    const resolver = configs.get(key) ?? resolveWithConfig(file);
    configs.set(key, resolver);
    errors.push(...checkSource(file, readFileSync(join(root, file), 'utf8'), resolver));
  }
  for (const entry of readdirSync(join(root, 'packages'))) {
    const from = 'packages/' + entry;
    const path = join(root, from, 'package.json');
    if (existsSync(path)) errors.push(...manifestErrors(from, JSON.parse(readFileSync(path, 'utf8'))));
  }
  const api = join(root, 'apps', 'api', 'package.json');
  if (existsSync(api)) errors.push(...manifestErrors('apps/api', JSON.parse(readFileSync(api, 'utf8'))));
  return { files, errors };
}

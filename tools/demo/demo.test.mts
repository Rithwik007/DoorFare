import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import * as core from '../../packages/core/src/index.ts';
import { unsafe } from '../privacy.mts';

const root = join(import.meta.dirname, '../..');
const file = (path: string) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const page = () => file('demo/doorfare.html');
const sampleText = file('sample/doorfare-sample.json');
const golden = (name: string) => file('packages/core/test-support/golden/' + name + '.txt').trimEnd();

test('DEMO committed page matches a deterministic local build and contains only core modules', async () => {
  const html = page();
  const { buildDemo } = await import('./build.mts');
  assert.ok(buildDemo() === html && buildDemo() === html, 'rebuild the offline demo');
  assert.equal(unsafe(html), false);
  assert.doesNotMatch(html, /https?:|\b(?:fetch|XMLHttpRequest|WebSocket|serviceWorker|localStorage|sessionStorage|geolocation)\b/i);
  const names = [...html.matchAll(/^"(\.\/[\w-]+\.ts)": function/gm)].map(m => m[1]);
  const allowed = readdirSync(join(root, 'packages/core/src')).map(n => './' + n);
  assert.ok(names.includes('./index.ts') && names.includes('./replay-view.ts'));
  assert.ok(names.every(n => n && allowed.includes(n)));
  assert.equal(new Set(names).size, names.length);
  const embedded = extract(html, 'script type="application/json" id="sample"');
  assert.ok(JSON.stringify(JSON.parse(embedded)) === JSON.stringify(JSON.parse(sampleText)));
  assert.equal(unsafe(embedded), false);
  assert.doesNotMatch(embedded, /"(lat|lon|lng|latitude|longitude|coordinates)"\s*:/i);
  console.log('DEMO bytes', Buffer.byteLength(html), 'core modules', names.length);
});

test('DEMO guard rejects external resources, unlisted modules and dynamic imports', async () => {
  const { verifyDemo } = await import('./build.mts');
  const html = page();
  for (const extra of ['<img src="remote.png">','<link href="site.css">','<style>x{background:url(remote)}</style>',
    '<iframe></iframe>', '<meta http-equiv="refresh" content="0">', 'https:' + '/example.invalid']) {
    assert.throws(() => verifyDemo(html.replace('</head>', extra + '</head>')));
  }
  for (const statement of ['require("./missing.ts")','import("x")','import x from "foreign"', 'fetch("x")']) {
    assert.throws(() => verifyDemo(html.replace('<script>', '<script>' + statement + ';')));
  }
  assert.throws(() => verifyDemo(html.replace('"./index.ts": function', '"../escape.ts": function')));
});

// Only expose the DOM surface used by the local page. No loader, network or storage.
class Element {
  value = '';
  className = '';
  hidden = false;
  children: (Element | string)[] = [];
  attrs = new Map<string,string>();
  events = new Map<string, (event: {preventDefault(): void}) => void>();
  get textContent(): string {
    return this.children.map(child => typeof child === 'string' ? child : child.textContent).join('');
  }
  set textContent(value: string) { this.children = [value]; }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  removeAttribute(name: string) { this.attrs.delete(name); }
  append(...children: (Element | string)[]) { this.children.push(...children); }
  replaceChildren(...children: (Element | string)[]) { this.children = children; }
  addEventListener(name: string, fn: (event: {preventDefault(): void}) => void) { this.events.set(name, fn); }
  trigger(name: string) {
    const fn = this.events.get(name);
    assert.ok(fn, 'missing handler ' + name);
    fn({preventDefault() {}});
  }
  focus() {}
}
function extract(html: string, tag: string) {
  const part = html.split('<' + tag + '>')[1]?.split('</script>')[0];
  assert.ok(part);
  return part;
}
function openPage() {
  const html = page();
  const elements = new Map<string,Element>();
  for (const id of html.matchAll(/\bid="([\w-]+)"/g)) if (id[1]) elements.set(id[1], new Element());
  function get(id: string) {
    const node = elements.get(id);
    assert.ok(node, 'missing element ' + id);
    return node;
  }
  get('sample').textContent = extract(html, 'script type="application/json" id="sample"');
  runInNewContext(extract(html, 'script'), {
    document: {getElementById: get, createElement: () => new Element()}
  }, {timeout: 5000, contextCodeGeneration: {strings: false, wasm: false}});
  return {get, edit(value: string) {
    get('arrival').value = value;
    get('editor').trigger('submit');
  }};
}

const scenarios = [
  ['04:30:00','04:45','04:45','KBS-3A at 04:45','05:12','KBS-3A at 04:55'],
  ['04:30:01','04:45:01','04:55','KBS-3A at 04:55','05:22','356-M at 05:00'],
  ['04:37:00','04:52','04:55','KBS-3A at 04:55','05:22','356-M at 05:00'],
  ['05:00:00','05:15','05:15','347-C KBS-LMG-CKBR at 05:15','05:38:25','352-B at 05:20'],
  ['08:00:01','08:15:01','—','—','—','—']
] as const;

function compareVisible(get: ReturnType<typeof openPage>['get'], edit: string | null) {
  const sample = core.parseSample(JSON.parse(sampleText));
  assert.ok(sample.ok);
  const report = core.replayView(sample.value, edit);
  const selected = core.plan(sample.value, edit);
  assert.ok(report.ok && selected.ok);
  const actual = core.renderReplay(report.value);
  if (edit === null || edit === '04:30:00') assert.equal(actual, golden(edit ? '0430' : 'default'));
  const lines = actual.split('\n');
  assert.equal(get('status').textContent, lines[0]);
  assert.equal(get('unknown').textContent, lines[1]);
  assert.equal(get('section-title').textContent, lines[3]);
  assert.equal(get('journey-title').textContent, report.value.selected === 'default' ? 'Default journey' : 'Your what-if journey');
  const explanations = core.explainPlan(sample.value, selected.value);
  assert.ok(get('connection').textContent.includes(explanations.connection.text));
  assert.ok(get('connection').textContent.includes(explanations.connection.code));
  const displayed = ['journey','fares','connection','comparison','backup'].map(id => get(id).textContent).join('\n');
  for (const line of [...report.value.journey, ...report.value.fares, report.value.comparison]) {
    if (line) assert.ok(displayed.includes(line), 'missing replay content: ' + line);
  }
  for (const reason of Object.values(explanations)) if (reason) assert.ok(displayed.includes(reason.code));
  if (report.value.comparison) assert.ok(displayed.includes('gate_comparison'));
  assert.equal(get('fares').textContent.includes('104,500 paise (₹1,045 indicative)'), !!selected.value.primary);
  console.log('DEMO', edit ?? 'default', explanations.connection.text);
}

for (const [input, ready, earliest, service, gate, backup] of scenarios) {
  test('DEMO visible replay and recommendation for ' + input, () => {
    const {get, edit} = openPage();
    edit(input);
    compareVisible(get, input);
    assert.deepEqual(['ready','earliest','service','gate','alternative'].map(id => get(id).textContent),
      [ready,earliest,service,gate,backup]);
    assert.equal(get('error').textContent, '');
  });
}

test('DEMO invalid edits keep the last result, short form works and reset and reopen restore the default', () => {
  const {get,edit} = openPage();
  compareVisible(get, null);
  assert.equal(get('arrival').value, '04:37');
  edit('04:30');
  compareVisible(get, '04:30:00');
  for (const [input,code] of [['24:00','hour_range'],['04:60','minute_range'],['04:37:60','second_range'],['','edit_format'],['4:30','edit_format']]) {
    assert.ok(input !== undefined && code);
    edit(input);
    assert.equal(get('error').textContent, core.arrivalError(code));
    assert.equal(get('error-code').textContent, 'invalid_arrival');
    assert.equal(get('arrival').attrs.get('aria-invalid'), 'true');
    assert.equal(get('gate').textContent, '05:12');
    assert.equal(get('service').textContent, 'KBS-3A at 04:45');
  }
  get('reset').trigger('click');
  assert.equal(get('error').textContent, '');
  assert.equal(get('arrival').value, '04:37');
  compareVisible(get, null);
  edit('08:00:01');
  assert.equal(get('gate').textContent, '—');
  compareVisible(openPage().get, null);
});

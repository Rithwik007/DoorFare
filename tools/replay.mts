import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arrivalError, parseSample, renderReplay, replayView } from '../packages/core/src/index.ts';
import type { Sample } from '../packages/core/src/index.ts';
import { unsafe } from './privacy.mts';

const root = join(import.meta.dirname,'..');
type Options = { arrival:string|null; json:boolean };
type Output = { success:boolean; text:string };
const error = (text: string): Output => ({success:false,text});

export function checkCount(status: number|null, tap: string): number {
  if (status !== 0 || /^not ok |^ok \d+ .*# (?:SKIP|TODO)\b/im.test(tap)) return 0;
  const passes = [...tap.matchAll(/^ok \d+ - (R16|A05-core)\b/gm)];
  return new Set(passes.map(m => m[1])).size === 2 ? passes.length : 0;
}

function requiredChecks() {
  const tests = ['packages/core/test/*.test.*'];
  // Only a Node test worker can add this extra failing test. The real suite always runs.
  if (process.env.NODE_TEST_CONTEXT && process.env.DOORFARE_TEST_ADD_FAILURE === '1')
    tests.push('packages/core/test-support/forced-replay-failure.ts');
  const result = spawnSync(process.execPath,[
    '--test','--test-isolation=none','--test-reporter=tap','--test-name-pattern=^(R16|A05-core)\\b',...tests
  ],{cwd:root,encoding:'utf8',env:{...process.env,NODE_TEST_CONTEXT:undefined}});
  return result.error ? 0 : checkCount(result.status,result.stdout);
}

export function replayArguments(args: string[]): Options|null {
  let arrival = null, json = false;
  for (let i=0;i<args.length;i++) {
    if (args[i] === '--json' && !json) json = true;
    else if (args[i] === '--arrival' && arrival === null) {
      const value = args[++i];
      if (value === undefined || value.startsWith('--')) return null;
      arrival = value;
    } else return null;
  }
  return {arrival,json};
}

export function outputFor(sample: Sample, checksPassed: number, options: Options): Output {
  const report = replayView(sample,options.arrival);
  if (!report.ok) {
    return error(['hour_range','minute_range','second_range','edit_format'].includes(report.error)
      ? arrivalError(report.error) : 'The sample could not be replayed.');
  }
  const text = options.json ? JSON.stringify({checksPassed,...report.value})
    : checksPassed+' required checks passed.\n'+renderReplay(report.value);
  return {success:true,text};
}

function run(): Output {
  const count = requiredChecks();
  if (!count) return error('Required checks failed. Replay withheld.');
  const options = replayArguments(process.argv.slice(2));
  if (!options) return error('Use replay [--arrival HH:MM[:SS]] [--json].');
  try {
    const sample = parseSample(JSON.parse(readFileSync(join(root,'sample','doorfare-sample.json'),'utf8')));
    if (sample.ok) return outputFor(sample.value,count,options);
  } catch {
    // Never print file contents or parser diagnostics.
  }
  return error('The sample could not be replayed.');
}

if (import.meta.main) {
  const result = run();
  const output = unsafe(result.text) ? error('Privacy check failed. Replay withheld.') : result;
  const stream = output.success ? process.stdout : process.stderr;
  stream.write(output.text+'\n','utf8');
  if (!output.success) process.exitCode = 1;
}

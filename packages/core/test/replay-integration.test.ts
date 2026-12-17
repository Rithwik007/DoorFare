import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

function run(args: string[], fail = false) {
  return spawnSync(process.execPath,['tools/replay.mts',...args],{
    cwd:join(import.meta.dirname,'../../..'),encoding:'utf8',
    env:{...process.env,DOORFARE_TEST_ADD_FAILURE:fail ? '1' : undefined}
  });
}

test('REPLAY actual default and edited commands show the correct connection and reject invalid input', () => {
  for (const [args,line] of [
    [[], 'They differ by 7 minutes, so planning uses the later time, 04:37.'],
    [['--arrival','04:30:00'],'You entered 04:30 as your arrival.'],
    [['--arrival','04:30:01'],'the 04:45 bus is one second too early']
  ] as const) {
    const out = run([...args]);
    assert.equal(out.status,0);
    assert.equal(out.stderr,'');
    assert.match(out.stdout,/^\d+ required checks passed\.\r?\nPrivate schedule replay · boarding unverified/);
    assert.ok(out.stdout.includes(line));
    assert.ok(out.stdout.includes('₹1,045 indicative'));
  }
  for (const [edit,reason] of [['24:00:00','Use an hour from 00 to 23.'],['04:37:60','Use seconds from 00 to 59.']] as const) {
    const out = run(['--arrival',edit]);
    assert.equal(out.status,1);
    assert.equal(out.stdout,'');
    assert.equal(out.stderr.trim(),reason+' The last valid result is kept.');
  }
});

test('REPLAY a real failing mandatory check withholds the entire journey', () => {
  const out = run(['--json'],true);
  assert.equal(out.status,1);
  assert.equal(out.stdout,'');
  assert.equal(out.stderr.trim(),'Required checks failed. Replay withheld.');
});

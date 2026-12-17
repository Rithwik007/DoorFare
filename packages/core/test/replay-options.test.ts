import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../test-support/sample.ts';

const tool = () => import('../../../tools/replay.mts');

test('REPLAY counts only passing R16 and A05-core checks and refuses failure, no matches or a missing family', async () => {
  const { checkCount } = await tool();
  const pair = 'ok 1 - R16 a\nok 2 - A05-core b\n';
  assert.equal(checkCount(0,pair+'ok 3 - other\n'),2);
  assert.equal(checkCount(1,pair),0);
  assert.equal(checkCount(null,pair),0);
  assert.equal(checkCount(0,'ok 1 - other\n'),0);
  assert.equal(checkCount(0,'ok 1 - R16 a\n'),0);
  assert.equal(checkCount(0,pair+'ok 3 - R16 skipped # SKIP\n'),0);
  assert.equal(checkCount(0,pair+'not ok 3 - A05-core c\n'),0);
});

test('REPLAY options are limited to one arrival and one JSON flag in either order', async () => {
  const { replayArguments } = await tool();
  assert.deepEqual(replayArguments([]),{arrival:null,json:false});
  for (const args of [['--arrival','04:30','--json'],['--json','--arrival','04:30']])
    assert.deepEqual(replayArguments(args),{arrival:'04:30',json:true});
  for (const args of [['--json','--json'],['--arrival'],['--other'],['--arrival','04:30','--arrival','05:00']])
    assert.equal(replayArguments(args),null);
});

test('REPLAY text and machine output use the same public projection and privacy filter', async () => {
  const { outputFor } = await tool();
  const text = outputFor(sample,15,{arrival:null,json:false});
  assert.equal(text.success,true);
  assert.ok(text.text.startsWith('15 required checks passed.\nPrivate schedule replay · boarding unverified'));
  const data = outputFor(sample,15,{arrival:'04:30',json:true});
  assert.ok(data.success);
  const parsed = JSON.parse(data.text);
  assert.equal(parsed.checksPassed,15);
  assert.equal(parsed.selected,'scenario');
  assert.equal(parsed.rows[1].estimatedGateArrival,'05:12');
  assert.equal(parsed.indicativePaise,104500);
  assert.doesNotMatch(data.text,/sample:|policy:|scenario:|days:|displayedSeats|selected_options|[a-f0-9]{40}/);
  const invalid = outputFor(sample,15,{arrival:'24:00:00',json:false});
  assert.deepEqual(invalid,{success:false,text:'Use an hour from 00 to 23. The last valid result is kept.'});
});

test('REPLAY TAP zero-todo summary is distinct from a pending test directive', async () => {
  const { checkCount } = await tool();
  const body = 'ok 1 - R16 one\nok 2 - A05-core two\n';
  const summary = '1..2\n# tests 2\n# suites 0\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.equal(checkCount(0,body+summary),2);
  assert.equal(checkCount(0,body+'ok 3 - R16 pending # TODO\n'),0);
});

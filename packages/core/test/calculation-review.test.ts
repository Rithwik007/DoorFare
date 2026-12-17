import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';
import { sampleText } from '../test-support/sample.ts';
import { unsafe } from '../../../tools/privacy.mts';

test('SAMPLE only the two approved scheduled observations can enter the comparison', () => {
  const raw = JSON.parse(sampleText);
  for (const field of ['listing','timetable']) {
    const other = {...raw.intercity,[field]:'103021'};
    assert.equal(core.parseSample({...raw,intercity:other}).ok,false,'unapproved schedule accepted');
  }
});

test('SAMPLE filter detects quoted decimal pairs, encoded separators and walking host fragments', () => {
  const decimal = ['0','12345'].join('.');
  for (const pair of [JSON.stringify([decimal,'-'+decimal]),decimal+'%2C'+decimal,
    ['routing','openstreetmap'].join('.'),decimal+'\n'+decimal]) {
    assert.ok(unsafe(pair),'private pattern escaped detection');
  }
});

test('D10 inconsistent onward trip positions for an identical path cannot change backup exclusion', () => {
  const day = '2000-01-01';
  const row = {alias:'sample:synthetic_a',legs:[
    {day,reference:'sample:synthetic_feeder',from:'place:synthetic_a',to:'place:synthetic_b'},
    {day,reference:'sample:synthetic_bus',from:'place:synthetic_b',to:'place:synthetic_c'}
  ],tripIndex:1,changes:1,departure:{day,seconds:'100'},gate:null,leaveBy:null,components:[]};
  bad(core.rankPaths([row,{...row,alias:'sample:synthetic_b',tripIndex:0}]),'invalid_path');
});

test('D10 shape checks reject forged totals, calendar data, disconnected legs and array holes', () => {
  const day = '2000-01-01';
  const leg = {day,reference:'sample:synthetic_ref',from:'place:synthetic_a',to:'place:synthetic_b'};
  const row = {alias:'sample:synthetic_a',legs:[leg],tripIndex:0,changes:1,
    departure:{day,seconds:'100'},gate:null,leaveBy:null,components:[]};
  for (const invalid of [null,[],{...row,legs:[leg,leg]},{...row,legs:[null]},{...row,legs:[{...leg,day:0}]},
    {...row,components:[{amount:1}]},{...row,total:0},{...row,tripIndex:1},{...row,changes:-1},
    {...row,leaveBy:{day,seconds:'101'}},{...row,alias:'sample:Wrong'}])
    bad(core.rankPaths([invalid]),'invalid_path');
  bad(core.rankPaths(Array(1)),'invalid_path');
});

test('SAMPLE public entry points reject detached copies before touching fields', () => {
  const copy = {...sample};
  // @ts-expect-error the runtime also requires the private brand
  bad(core.plan(copy),'invalid_sample');
  // @ts-expect-error spreading cannot retain the private brand
  bad(core.resolveArrival(copy),'invalid_sample');
  // @ts-expect-error decoded JSON cannot serve as a checked sample
  bad(core.firstMile(copy),'invalid_sample');
  // @ts-expect-error assessment requires the same checked data
  bad(core.assessConnection(copy,null,null,null,null),'invalid_sample');
  // @ts-expect-error assembly recomputes from a checked sample only
  bad(core.assembleSample(copy,'journey:sample','request:sample'),'invalid_sample');
  const hostile = Object.defineProperty({},'walks',{enumerable:true,get(){throw Error('getter ran');}});
  bad(core.parseSample(hostile),'sample_shape');
  bad(core.plan(sample,{}),'edit_format');
  bad(core.assessConnection(sample,{day:sample.day,seconds:'1'},null,null,null),'invalid_arrival');
  bad(core.assessConnection(sample,null,null,null,null),'invalid_arrival');
});

test('A05-core 200 seeded permutations preserve the complete serialised planner result', () => {
  let seed = 0x5eed;
  function next() {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed;
  }
  const edits = [null,'04:30:00','04:30:01','04:37:00','05:00:00','08:00:01'];
  const expected = edits.map(edit => JSON.stringify(must(core.plan(sample,edit))));
  for (let run=0;run<200;run++) {
    const raw = JSON.parse(sampleText);
    const rows: unknown[] = raw.onward;
    for (let i=rows.length-1;i>0;i--) {
      const j = next()%(i+1);
      [rows[i],rows[j]] = [rows[j],rows[i]];
    }
    const index = run%edits.length;
    const permuted = must(core.parseSample(raw));
    const result = JSON.stringify(must(core.plan(permuted,edits[index])));
    assert.ok(result === expected[index],'shuffle 0x5eed iteration '+run);
    assert.equal(unsafe(result),false);
  }
});

test('D05 every retained cutoff includes equality and refuses one second short', () => {
  const one = must(core.seconds(1));
  for (const row of sample.onward) {
    const cutoff = must(core.subtractSeconds(row.departure,sample.allowance));
    const before = must(core.subtractSeconds(cutoff,one));
    const after = core.addSeconds(cutoff,one);
    for (const edge of [before,cutoff]) {
      const result = must(core.plan(sample,core.formatElapsed(edge.seconds)));
      assert.equal(result.earliest?.alias,row.identity.reference);
    }
    const late = must(core.plan(sample,core.formatElapsed(after.seconds)));
    const rejection = late.rejections.find(r => r.alias === row.identity.reference);
    assert.ok(rejection && rejection.reason === 'too_early');
    assert.equal(rejection.shortBy.value.toJSON(),'1');
  }
});

test('D05 calendar uncertainty and excessive transfer walks never become advice', () => {
  const raw = JSON.parse(sampleText);
  for (const row of raw.onward) row.mask = 'days:0001000';
  const view = must(core.plan(must(core.parseSample(raw))));
  assert.equal(view.status,'no_feasible');
  assert.equal(view.blocking?.reason,'calendar_unverified');
  assert.equal(view.rejections.length,42);
  assert.ok(view.rejections.every(r => r.reason === 'calendar_unverified'));
  const long = must(core.parseSample({...raw,walks:{...raw.walks,transfer:900.1}}));
  bad(core.plan(long),'transfer_walk_exceeds_allowance');
  bad(core.assembleSample(must(core.parseSample(raw)),'journey:sample','request:sample'),'no_recorded_path');
});

test('A01-core displayed seats have no effect and the results never expose an inventory field', () => {
  const raw = JSON.parse(sampleText);
  raw.intercity.displayedSeatsUnverified = 0;
  const original = JSON.stringify(must(core.plan(sample)));
  assert.ok(JSON.stringify(must(core.plan(must(core.parseSample(raw))))) === original);
  assert.equal(original.includes('displayedSeats'),false);
  assert.equal(unsafe(JSON.stringify(must(core.assembleSample(sample,'journey:sample','request:sample')))),false);
});

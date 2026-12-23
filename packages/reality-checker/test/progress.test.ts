import assert from 'node:assert/strict';
import { test } from 'node:test';
import { progressStatus } from '../src/index.ts';
import type { ProgressReport } from '../src/index.ts';
import { must, recorded } from '../test-support/evidence.ts';

// P3 simulated traces: manual "I started / finished this leg" reports only, no location.
// Recorded plan (service seconds on 16 Dec unless noted): walk_start 57600 → 57617 (17 s),
// metro 58517 → 59352, walk_metro 59352 → 59426 (74 s), intercity 63000 → 103020,
// walk_transfer 103020 → 103509, onward 17 Dec 17700 → 19148, walk_end 19148 → 19320.
const {journey} = recorded;
const at = (seconds:number, day = '2026-12-16') => ({day,seconds:String(seconds)});
const r = (legId:string, event:'started'|'finished', s:number, day?:string):ProgressReport => ({legId:'leg:'+legId,event,at:at(s,day)});
const run = (reports:ProgressReport[], options = {}) => must(progressStatus(journey,reports,options));

test('A12 nothing reported yet: not started, pace unknown',()=>{
  assert.deepEqual(run([]),{status:'not_started',currentLegId:null,lastEvent:null,secondsBehind:null,ageSeconds:null,
    pace:{multiplier:null,samples:0,label:'unknown'},intercityArrivalDelaySeconds:null});
});

test('A12 slow walker: two walks at twice the planned time give a measured pace of 2/1, and it is bounded',()=>{
  // walk_start 34 s for 17 planned; walk_metro 148 s for 74 planned: (34 + 148) / (17 + 74) = 182/91 = 2/1.
  const slow = run([r('walk_start','started',57600),r('walk_start','finished',57634),r('metro','started',58517),
    r('metro','finished',59352),r('walk_metro','started',59352),r('walk_metro','finished',59500)]);
  assert.deepEqual(slow.pace,{multiplier:[2,1],samples:2,label:'measured'});
  // walk_metro finished 59500, planned 59426: 74 s behind.
  assert.deepEqual([slow.status,slow.secondsBehind,slow.currentLegId],['behind','74','leg:walk_metro']);
  // Three times slower is clamped to the 2/1 bound; one walk alone is not enough to report a pace.
  const slower = run([r('walk_start','started',57600),r('walk_start','finished',57651),r('walk_metro','started',59352),r('walk_metro','finished',59574)]);
  assert.deepEqual(slower.pace.multiplier,[2,1]);
  assert.deepEqual(run([r('walk_start','started',57600),r('walk_start','finished',57634)]).pace,{multiplier:null,samples:1,label:'unknown'});
});

test('A12 a 20-minute wait at the metro shows 1200 s behind; within a minute counts as on plan',()=>{
  assert.deepEqual([run([r('metro','started',59717)]).status,run([r('metro','started',59717)]).secondsBehind],['behind','1200']);
  assert.equal(run([r('metro','started',58560)]).status,'on_plan');
  assert.deepEqual([run([r('metro','started',58400)]).status,run([r('metro','started',58400)]).secondsBehind],['ahead','-117']);
});

test('A12 the overnight bus arriving 10 minutes late is reported as a 600 s delay for recovery',()=>{
  const p = run([r('intercity','started',63000),r('intercity','finished',103620)]);
  assert.deepEqual([p.intercityArrivalDelaySeconds,p.secondsBehind,p.status],['600','600','behind']);
});

test('A12 dropout and an underground gap: the last report stands, with its age; a missing "started" is allowed',()=>{
  // Reports stop after the metro is boarded (no signal underground); 15 minutes later the age is 900 s.
  const gap = run([r('metro','started',58517)],{now:at(59417)});
  assert.deepEqual([gap.currentLegId,gap.ageSeconds,gap.status],['leg:metro','900','on_plan']);
  // The next report is "finished the walk" with no "started": accepted, but not a pace sample.
  const resumed = run([r('metro','started',58517),r('walk_metro','finished',59426)]);
  assert.deepEqual([resumed.currentLegId,resumed.pace.samples],['leg:walk_metro',0]);
});

test('R34 malformed reports fail closed',()=>{
  assert.deepEqual(progressStatus(journey,[r('nowhere','started',1)]),{ok:false,error:'unknown_leg'});
  assert.deepEqual(progressStatus(journey,[r('metro','started',58517),r('walk_start','finished',58600)]),{ok:false,error:'report_order'});
  assert.deepEqual(progressStatus(journey,[r('metro','finished',59352),r('metro','started',59352)]),{ok:false,error:'report_order'});
  assert.deepEqual(progressStatus(journey,[r('metro','started',59000),r('walk_metro','started',58000)]),{ok:false,error:'report_order'});
  assert.deepEqual(progressStatus(journey,[{legId:'leg:metro',event:'arrived',at:at(1)} as unknown as ProgressReport]),{ok:false,error:'report_shape'});
  assert.deepEqual(progressStatus(journey,[{legId:'leg:metro',event:'started',at:{day:'x',seconds:'1'}}]),{ok:false,error:'report_time'});
  assert.deepEqual(progressStatus(journey,Array.from({length:65},() => r('metro','started',1))),{ok:false,error:'report_shape'});
});

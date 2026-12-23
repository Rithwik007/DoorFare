import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmations, matchFix, metres } from '../src/gps.ts';
import type { MatchState, StopPoints } from '../src/gps.ts';

// Generated positions only: an origin plus north offsets in metres. No real place.
const base = [10, 20] as const;
const north = (m:number) => [base[0] + m/111_195, base[1]] as const;
const stops:StopPoints[] = [{name:'Alpha',points:[north(0)]},{name:'Bravo',points:[north(1000)]},{name:'Close twin',points:[north(1100)]}];
const fix = (m:number, accuracy = 20) => ({lat:north(m)[0],lon:north(m)[1],accuracy});
const run = (fixes:ReturnType<typeof fix>[]) => {
  let state:MatchState = {candidate:null,count:0};
  const out:(string|null)[] = [];
  for (const f of fixes) { const r = matchFix(f,stops,state); state = r.state; out.push(r.stop); }
  return out;
};

test('P4 distance is great-circle metres',()=>{
  assert.ok(Math.abs(metres(north(0),north(1000)) - 1000) < 1);
});

test('P4 a stop is reported only after consecutive matching fixes, once',()=>{
  assert.equal(confirmations,2);
  assert.deepEqual(run([fix(10),fix(30),fix(20)]),[null,'Alpha',null]);
  // A fix in between that matches nothing resets the count.
  assert.deepEqual(run([fix(10),fix(500),fix(15)]),[null,null,null]);
});

test('P4 imprecise, invalid and ambiguous fixes are ignored, never guessed',()=>{
  assert.deepEqual(run([fix(10,400),fix(10,400)]),[null,null]);
  assert.deepEqual(run([{lat:Number.NaN,lon:0,accuracy:5},{lat:0,lon:0,accuracy:-1}]),[null,null]);
  // Between Bravo and its twin 100 m away with 120 m accuracy: both in range, so no match.
  assert.deepEqual(run([fix(1050,120),fix(1050,120)]),[null,null]);
  // Close to Bravo with good accuracy: Bravo.
  assert.deepEqual(run([fix(1010,10),fix(1005,10)]),[null,'Bravo']);
});

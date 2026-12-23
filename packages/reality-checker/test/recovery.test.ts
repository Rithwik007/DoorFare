import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand } from '@doorfare/core';
import type { Session } from '@doorfare/core';
import { proposeRecovery } from '../src/index.ts';
import { must, recorded, sample } from '../test-support/evidence.ts';

// Recorded night: the intercity bus is scheduled to arrive 28:37:00 (103020 s on 16 Dec).
// The allowance to board the local bus is 900 s, and the recorded local bus is KBS-3A at 04:55
// (17700 s on 17 Dec = 104100 s on the 16 Dec axis). Slack: 104100 − (103020 + 900) = 180 s.
// Transfer walk 489 s; final walk 171.5 s rounds to 172 s; recorded gate arrival 19148 + 172 = 19320 (05:22:00).
const {journey} = recorded;
const id = 'journey:evidence';
const lockBus = (s:Session) => must(applyCommand(s,{op:'lockLeg',journeyId:id,requestId:'request:lock_bus',expectedRevision:1,
  legId:'leg:intercity',reservation:{state:'user_says_booked',source:'policy:traveller_declared',observedAt:null}}));

test('R35 a delay within the slack needs no change and says how much slack is left',()=>{
  // 120 s late: 28:39 + 15 min = 04:54, one minute before 04:55.
  assert.deepEqual(must(proposeRecovery(journey,sample,{delaySeconds:120})),
    {code:'no_change_needed',delaySeconds:120,slackSeconds:'60',arrival:{day:'2026-12-16',seconds:'103140'}});
  // Exactly 180 s late still makes it, with zero slack; the bus leaves as you are ready.
  const edge = must(proposeRecovery(journey,sample,{delaySeconds:180}));
  assert.deepEqual([edge.code,'slackSeconds' in edge ? edge.slackSeconds : null],['no_change_needed','0']);
});

test('R09 R28 one second past the slack: ranked recovery sets that move the walk, the local bus and the final walk together',()=>{
  const r = must(proposeRecovery(journey,sample,{delaySeconds:181}));
  assert.equal(r.code,'proposals');
  if (r.code !== 'proposals') return;
  // Ready at 103201 + 900 = 104101 (04:55:01): the 04:55 has gone; next are 05:00 356-M, 05:05 KBS-3A, 05:10 KBS-3C.
  assert.deepEqual(r.proposals.map(p => [p.rank,p.route,p.departure.seconds]),[[1,'356-M','18000'],[2,'KBS-3A','18300'],[3,'KBS-3C','18600']]);
  const best = r.proposals[0];
  assert.ok(best);
  // 356-M arrives 19405; + 172 s walk = 19577 (05:26:17), 257 s later than the recorded 05:22:00.
  assert.deepEqual([best.gate.seconds,best.gateDelaySeconds,best.farePaise],['19577','257',3500]);
  assert.deepEqual(best.replacements.map(x => x.legId),['leg:walk_transfer','leg:onward','leg:walk_end']);
  const walk = best.replacements[0]?.replacement as {departure:{value:{seconds:string};evidence:{source:string}};arrival:{value:{seconds:string}}};
  // The transfer walk starts at the reported arrival 103201 and takes 489 s: 103690.
  assert.deepEqual([walk.departure.value.seconds,walk.arrival.value.seconds,walk.departure.evidence.source],['103201','103690','policy:reported_delay']);
});

test('R30 applying the best set leaves the locked bus byte for byte and is one revision',()=>{
  const locked = lockBus(recorded.session).session;
  const bus = JSON.stringify(locked.journeys[0]?.legs.find(l => l.id === 'leg:intercity'));
  const j = locked.journeys[0];
  assert.ok(j);
  const r = must(proposeRecovery(j,sample,{delaySeconds:600}));
  assert.equal(r.code,'proposals');
  if (r.code !== 'proposals' || !r.proposals[0]) return;
  const done = must(applyCommand(locked,{op:'replaceLegs',journeyId:id,requestId:'request:recover',expectedRevision:2,
    replacements:r.proposals[0].replacements}));
  assert.equal(done.response.outcome,'applied');
  assert.equal(done.response.resultRevision,3);
  const after = done.response.currentJourney;
  assert.equal(JSON.stringify(after?.legs.find(l => l.id === 'leg:intercity')),bus);
  assert.equal(after?.legs.find(l => l.id === 'leg:onward')?.departure?.value.seconds.toJSON(),r.proposals[0].departure.seconds);
});

test('R30 a locked local bus is never moved: the replan warns instead',()=>{
  const s = must(applyCommand(recorded.session,{op:'lockLeg',journeyId:id,requestId:'request:lock_local',expectedRevision:1,
    legId:'leg:onward',reservation:{state:'user_says_booked',source:'policy:traveller_declared',observedAt:null}})).session;
  const j = s.journeys[0];
  assert.ok(j);
  assert.deepEqual(must(proposeRecovery(j,sample,{delaySeconds:900})),
    {code:'locked_at_risk',delaySeconds:900,arrival:{day:'2026-12-16',seconds:'103920'},lockedLegIds:['leg:onward']});
});

test('R34 invalid delays fail closed; a delay past the last retained bus finds no continuation',()=>{
  for (const delaySeconds of [0,-1,1.5,21_601,Number.NaN]) assert.deepEqual(proposeRecovery(journey,sample,{delaySeconds}),{ok:false,error:'invalid_delay'});
  const last = Math.max(...sample.onward.map(r => Number(r.departure.seconds.toJSON()) + 86_400));
  // Late enough that even the last retained departure is gone (sample rows only; the real network has more).
  const delay = last - 103_020 - 900 + 1;
  if (delay <= 21_600) assert.equal(must(proposeRecovery(journey,sample,{delaySeconds:delay})).code,'no_continuation');
  assert.deepEqual(proposeRecovery({...journey,legs:journey.legs.slice(0,3)} as unknown as typeof journey,sample,{delaySeconds:600}),{ok:false,error:'journey_mismatch'});
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { formatAmount, parseAmount, parseSample, replayView } from '@doorfare/core';
import type { Result } from '@doorfare/core';
import { canvasView, confirm, createContext, decline, localRules, say, start } from '../src/index.ts';
import type { Conversation } from '../src/index.ts';

function must<T>(r:Result<T,string>) {
  if (!r.ok) assert.fail(r.error);
  return r.value;
}
const sample = must(parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8'))));
const host = {owner:'owner_private',sessionId:'session_private',journeyId:'journey:recorded'};

async function talk(conv:Conversation, message:string) {
  const r = await say(conv,message,localRules());
  return r;
}

// Golden values (docs/handoff/01): recorded 04:37 -> KBS-3A 04:55 -> gate 05:22, backup 356-M 05:00;
// 04:30 -> 04:45 bus, gate 05:12; 04:30:01 -> 04:55 again, gate 05:22 (ready 04:45:01 misses 04:45).
test('R22 the local interpreter answers with slot-rendered golden values',async()=>{
  let c = start(sample,host);
  const replies:string[] = [];
  for (const m of ['When do I leave?','What if I arrive at 04:30?','And at 04:30:01?','Back to the recorded plan']) {
    const r = await talk(c,m);
    assert.equal(r.turn.stop,'replied',m);
    replies.push(r.turn.text);
    c = r.conversation;
  }
  assert.deepEqual(replies,[
    'Arrive at 04:37, take KBS-3A at 04:55, reach the gate at 05:22. Backup: 356-M at 05:00.',
    'Arrive at what-if · 04:30, take what-if · KBS-3A at what-if · 04:45, reach the gate at what-if · 05:12. Backup: what-if · KBS-3A at what-if · 04:55.',
    'Arrive at what-if · 04:30:01, take what-if · KBS-3A at what-if · 04:55, reach the gate at what-if · 05:22. Backup: what-if · 356-M at what-if · 05:00.',
    'Arrive at 04:37, take KBS-3A at 04:55, reach the gate at 05:22.'
  ]);
});

test('R25 R26 delays, feasibility, slack and fare replies come from tool facts',async()=>{
  const c = start(sample,host);
  // Onward slack is 180 s (ready 04:52, bus 04:55), so 181 s is the first breaking delay.
  assert.equal((await talk(c,'What if the bus is delayed?')).turn.text,
    'The onward bus connection breaks with a delay of 3 minutes one second. The metro to bus connection breaks with a delay of 59 minutes 35 seconds.');
  assert.equal((await talk(c,'Is it feasible?')).turn.text,'Score 60, needs_evidence. Checks passed 5, failed 0, unknown 1.');
  assert.equal((await talk(c,'Why so tight?')).turn.text,'Ready at 04:52, 3 minutes to spare. Transfer allowance 15 minutes.');
  // 4,000 + 97,000 + 3,500 = 104,500 paise.
  assert.equal((await talk(c,'What is the fare?')).turn.text,'Indicative fare ₹1045. Total unknown.');
  assert.equal((await talk(c,'What if I miss it?')).turn.text,'If you miss it, the backup is 356-M at 05:00.');
  const adjusted = await talk(c,'Delay with luggage and rain');
  assert.match(adjusted.turn.text,/what-if adjusted · /);
});

test('R31 the interpreter can only propose; save and lock still need the traveller',async()=>{
  let c = start(sample,host);
  let r = await talk(c,'Lock the intercity bus');
  // Unsaved: the interpreter proposes saving first.
  assert.equal(r.turn.stop,'confirmation_needed');
  assert.equal(r.turn.pending?.operation,'create');
  c = decline(r.conversation,r.turn.pending?.approval ?? '').conversation;
  assert.equal(c.ctx.session.journeys.length,0);
  r = await talk(c,'Save this journey');
  c = confirm(r.conversation,r.turn.pending?.approval ?? '').conversation;
  r = await talk(c,'I booked the intercity bus, lock it');
  assert.equal(r.turn.pending?.operation,'lockLeg');
  assert.match(r.turn.text,/intercity bus leg/);
  c = confirm(r.conversation,r.turn.pending?.approval ?? '').conversation;
  const view = canvasView(c.ctx,{arrival:null});
  assert.equal(view.revision,2);
  assert.deepEqual(view.legs.filter(l => l.locked).map(l => l.mode),['intercity_bus']);
});

test('A08 canvas values equal core replay rows and core-formatted fares',()=>{
  const ctx = createContext(sample,host);
  for (const arrival of [null,'04:30','04:30:01','04:37']) {
    const view = canvasView(ctx,{arrival});
    const replay = must(replayView(sample,arrival));
    const row = replay.rows[arrival === null ? 0 : 1];
    assert.ok(row);
    assert.equal(view.banner,'Private schedule replay · boarding unverified');
    assert.deepEqual(view.unknowns,replay.unknown);
    assert.equal(view.plan.departure,row.departure);
    assert.equal(view.plan.gate,row.estimatedGateArrival);
    assert.equal(view.plan.service,row.recommendedService);
    assert.equal(view.arrival?.planning,row.arrival);
    assert.equal(view.legs.at(-1)?.arrive?.clock,row.estimatedGateArrival);
    assert.equal(view.whatIf,arrival !== null);
    assert.equal(view.fare.total,formatAmount(must(parseAmount({kind:'exact',paise:104500}))));
    assert.equal(view.fare.quality,'indicative_only');
  }
});

test('A08 the canvas shows the cliff, the continuation and unknowns without inventing values',()=>{
  const view = canvasView(createContext(sample,host),{arrival:null});
  const onward = view.transfers.find(t => t.label === 'Intercity bus to local bus')?.original;
  assert.ok(onward);
  assert.equal(onward.slack,'3 minutes');
  assert.equal(onward.firstBreak,'3 minutes one second');
  assert.equal(onward.fragile,true);
  const five = onward.rows.find(r => r.delaySeconds === 300);
  // 300 s delay: ready 04:57 misses 04:55; 356-M 05:00 reaches the gate 257 s later (05:26:17).
  assert.deepEqual([five?.kind,five?.continuation?.route,five?.continuation?.departure,five?.gate,five?.gateDelay],
    ['breaks','356-M','05:00','05:26:17','4 minutes 17 seconds']);
  assert.deepEqual(view.discrepancy && [view.discrepancy.listing,view.discrepancy.timetable,view.discrepancy.difference],
    ['04:30','04:37','7 minutes']);
  assert.equal(view.feasibility?.verdict,'needs_evidence');
  assert.ok(view.unknowns.includes('seat availability'));
  for (const leg of view.legs) if (leg.mode === 'walk') assert.equal(leg.fare,null);
});

test('A08 a what-if view labels changed values and leaves uncomputed times empty',()=>{
  const view = canvasView(createContext(sample,host),{arrival:'04:30'});
  const transfer = view.legs.find(l => l.from === 'Kempegowda drop-off');
  assert.equal(transfer?.depart?.whatIf,true);
  assert.equal(transfer?.arrive,null);
  assert.match(view.comparison ?? '',/04:45 bus becomes catchable/);
  assert.equal(view.legs.find(l => l.mode === 'metro')?.depart?.whatIf,false);
});

test('R27 conditions produce adjusted gauges and keep the original beside them',()=>{
  const view = canvasView(createContext(sample,host),{arrival:null,
    conditions:[{kind:'luggage',label:'carried'},{kind:'weather',label:'rain'},{kind:'late_night',enabled:true}]});
  const onward = view.transfers.find(t => t.label === 'Intercity bus to local bus');
  assert.ok(onward?.adjusted);
  assert.equal(onward.original?.slack,'3 minutes');
  assert.notEqual(onward.adjusted.slack,onward.original?.slack);
  assert.deepEqual(view.conditions,['luggage','weather','late_night']);
});

test('R35 a reported delay is previewed by the checker without writing anything',()=>{
  const ctx = createContext(sample,host);
  // Onward slack 180 s. Two minutes late: 180 - 120 = 60 s to spare, holds.
  const two = canvasView(ctx,{arrival:null,reportedDelayMinutes:2});
  const holds = two.transfers[1]?.original?.rows.find(r => r.delaySeconds === 120);
  assert.deepEqual([two.reportedDelaySeconds,holds?.kind,holds?.slack,holds?.gate],[120,'holds','1 minute','05:22:00']);
  // Seven minutes late: ready 04:59, the 04:55 is gone; 356-M 05:00 reaches the gate 05:26:17.
  const seven = canvasView(ctx,{arrival:null,reportedDelayMinutes:7});
  const breaks = seven.transfers[1]?.original?.rows.find(r => r.delaySeconds === 420);
  assert.deepEqual([breaks?.kind,breaks?.slack,breaks?.continuation?.route,breaks?.gate],['breaks','short by 4 minutes','356-M','05:26:17']);
  assert.equal(seven.transfers[1]?.original?.rows.length,5);
  // A standard offset is not duplicated, and nothing in the session changed.
  assert.equal(canvasView(ctx,{arrival:null,reportedDelayMinutes:5}).transfers[1]?.original?.rows.length,4);
  assert.equal(ctx.session.journeys.length,0);
  for (const bad of [0,241,1.5,-3]) assert.throws(() => canvasView(ctx,{arrival:null,reportedDelayMinutes:bad}),/reported_delay/);
});

test('VALIDATION #3 people see whole minutes, rounded the safe way',()=>{
  const view = canvasView(createContext(sample,host),{arrival:null});
  const metro = view.legs.find(l => l.mode === 'metro');
  const firstWalk = view.legs[0];
  // Departure 16:15:17 shows 16:15 (leave no later than). Arrival 16:00:17 shows 16:01 (not before).
  assert.deepEqual([metro?.depart?.clock,metro?.depart?.display],['16:15:17','16:15']);
  assert.deepEqual([firstWalk?.arrive?.clock,firstWalk?.arrive?.display],['16:00:17','16:01']);
  const onward = view.transfers[1]?.original;
  assert.equal(onward?.slackShort,'3 minutes');
  const five = onward?.rows.find(r => r.delaySeconds === 300);
  // 05:26:17 rounds up to 05:27; 257 s later rounds up to 5 minutes; -120 s is short by 2 minutes.
  assert.deepEqual([five?.gateShort,five?.gateDelayShort,five?.slackShort],['05:27','5 minutes','short by 2 minutes']);
  const one = onward?.rows.find(r => r.delaySeconds === 1);
  // 179 s spare rounds down to 2 minutes.
  assert.equal(one?.slackShort,'2 minutes');
});

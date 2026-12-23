import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseSample } from '@doorfare/core';
import { acceptRecovery, activateTrip, canvasView, checkProgress, confirm, localRules, previewRecovery, resume, say, start } from '../src/index.ts';
import type { Conversation } from '../src/index.ts';

const parsed = parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8')));
if (!parsed.ok) throw new Error('sample');
const sample = parsed.value;
const host = {owner:'owner_recovery',sessionId:'session_recovery',journeyId:'journey:recorded'};
const rev = (c:Conversation) => c.ctx.session.journeys[0]?.revision ?? 0;

// Save the recorded plan and lock the booked intercity bus, as a traveller would.
async function savedAndLocked() {
  const s = await say(start(sample,host),'Save this journey',localRules());
  assert.ok(s.turn.pending);
  const saved = confirm(s.conversation,s.turn.pending.approval).conversation;
  const l = await say(saved,'I booked the intercity bus, lock it',localRules());
  assert.ok(l.turn.pending);
  const locked = confirm(l.conversation,l.turn.pending.approval).conversation;
  assert.equal(rev(locked),2);
  return locked;
}

test('R35 a small delay needs no change; nothing is written',async()=>{
  const c = await savedAndLocked();
  const r = previewRecovery(c,2);
  assert.ok(r.ok);
  assert.equal(r.view.code,'no_change_needed');
  // 28:37 + 2 min = 04:39 next morning; + 15 min allowance = 04:54, one minute before the 04:55.
  assert.deepEqual([r.view.readyAt,r.view.slack],['04:39','1 minute']);
  assert.equal(r.view.text,'The bus can be 2 minutes late and you still make your local bus, with 1 minute to spare. No change needed.');
  assert.equal(rev(r.conversation),2);
});

test('R28 R30 R31 a late bus: ranked options, zero writes until confirmed, locks unchanged, retry replays',async()=>{
  const c = await savedAndLocked();
  const bus = JSON.stringify(c.ctx.session.journeys[0]?.legs.find(l => l.id === 'leg:intercity'));
  const r = previewRecovery(c,10);
  assert.ok(r.ok);
  // 28:37 + 10 min = 04:47 arrival; ready at 05:02 → 05:05 KBS-3A, 05:10 KBS-3C, 05:15 347-C.
  // Gate = stop arrival + 172 s walk, against the recorded gate 19320 s (05:22:00):
  // KBS-3A 19748 + 172 = 19920 (05:32:00, +600 s); KBS-3C 20049 + 172 = 20221 (05:37:01, +901 s);
  // 347-C 20133 + 172 = 20305 (05:38:25, +985 s).
  assert.deepEqual(r.view.options.map(o => [o.route,o.departure,o.gate,o.later,o.fare]),[
    ['KBS-3A','05:05','05:32','10 minutes','₹35'],
    ['KBS-3C','05:10','05:37:01','15 minutes one second','₹35'],
    ['347-C KBS-LMG-CKBR','05:15','05:38:25','16 minutes 25 seconds','₹35']]);
  assert.equal(rev(r.conversation),2,'a preview writes nothing');
  assert.equal(r.conversation.ctx.session.receipts.length,c.ctx.session.receipts.length);
  const pick = r.view.options[1];
  assert.ok(pick);
  const done = acceptRecovery(r.conversation,pick.approval);
  assert.deepEqual([done.outcome.status,rev(done.conversation)],['applied',3]);
  const j = done.conversation.ctx.session.journeys[0];
  assert.equal(JSON.stringify(j?.legs.find(l => l.id === 'leg:intercity')),bus,'the booked bus is byte for byte unchanged');
  // The canvas shows the new local bus from the saved journey.
  const v = canvasView(done.conversation.ctx,{arrival:null});
  const onward = v.legs.find(l => l.mode === 'local_bus');
  assert.deepEqual([onward?.depart?.clock,v.revision,v.legs.find(l => l.mode === 'intercity_bus')?.locked],['05:10',3,true]);
  assert.deepEqual([onward?.service,v.recovered],['KBS-3C',{service:'KBS-3C',departure:'05:10',gate:'05:37:01'}]);
  assert.equal(canvasView(c.ctx,{arrival:null}).recovered,null);
  // Another option from the same preview is now stale; the same approval replays.
  const other = r.view.options[0];
  assert.ok(other);
  assert.equal(acceptRecovery(done.conversation,other.approval).outcome.code,'no_pending_approval');
  const again = acceptRecovery(done.conversation,pick.approval);
  assert.deepEqual([again.outcome.status,rev(again.conversation)],['replayed',3]);
  // Restart: the recovered journey replays exactly from history.
  const back = resume(sample,host,again.conversation.history);
  assert.ok(back.ok);
  assert.equal(JSON.stringify(back.value.ctx.session.journeys),JSON.stringify(again.conversation.ctx.session.journeys));
});

test('R31 a confirmation after the journey changed is stale and sends nothing',async()=>{
  const c = await savedAndLocked();
  const r = previewRecovery(c,10);
  assert.ok(r.ok);
  const first = r.view.options[0];
  assert.ok(first);
  // Activation moves the revision on, so the held option no longer matches.
  const moved = activateTrip(r.conversation).conversation;
  const late = acceptRecovery(moved,first.approval);
  assert.deepEqual([late.outcome.status,late.outcome.code,rev(late.conversation)],['rejected','stale_confirmation',3]);
});

test('R07 starting the trip is an explicit command; a repeated tap replays; nothing saved, nothing to start',async()=>{
  const c = await savedAndLocked();
  const on = activateTrip(c);
  assert.deepEqual([on.outcome.status,rev(on.conversation),on.conversation.ctx.session.journeys[0]?.plan],['applied',3,'active']);
  const again = activateTrip(on.conversation);
  assert.deepEqual([again.outcome.status,rev(again.conversation)],['replayed',3]);
  assert.equal(activateTrip(start(sample,host)).outcome.code,'nothing_saved');
  const none = previewRecovery(start(sample,host),10);
  assert.ok(none.ok);
  assert.equal(none.view.code,'nothing_saved');
  assert.deepEqual(previewRecovery(c,0),{ok:false,code:'invalid_delay'});
});

test('A12 R35 progress reports: behind before the bus is a risk only; a late arrival prepares a recovery preview',async()=>{
  const c = await savedAndLocked();
  const r = (legId:string, event:'started'|'finished', seconds:number, day = '2026-12-16') => ({legId:'leg:'+legId,event,at:{day,seconds:String(seconds)}});
  // Slow walks: 34 s for 17 planned, 148 s for 74 planned.
  const slow = checkProgress(c,[r('walk_start','started',57600),r('walk_start','finished',57634),r('walk_metro','started',59352),r('walk_metro','finished',59500)]);
  assert.ok(slow.ok);
  assert.deepEqual([slow.view.status,slow.view.pace,slow.view.bookedBusAtRisk],['behind','walks are taking 2× the planned time (2 walks)',false]);
  // A metro boarded 3600 s late: the walk then ends after 63000, past the booked bus's departure.
  const risk = checkProgress(c,[r('walk_metro','finished',59426+3600)]);
  assert.ok(risk.ok);
  assert.equal(risk.view.bookedBusAtRisk,true);
  assert.match(risk.view.text,/DoorFare will not move a booked bus/);
  // The overnight bus reported arriving 10 minutes late: the same options as a 10-minute re-plan, nothing written.
  const late = checkProgress(c,[r('intercity','finished',103620)]);
  assert.ok(late.ok);
  assert.deepEqual(late.view.recovery?.options.map(o => o.route),['KBS-3A','KBS-3C','347-C KBS-LMG-CKBR']);
  assert.equal(rev(late.conversation),2);
  assert.deepEqual(checkProgress(start(sample,host),[]),{ok:false,code:'nothing_saved'});
  assert.deepEqual(checkProgress(c,[r('nowhere','started',1)]),{ok:false,code:'unknown_leg'});
});

test('0031 the central agent re-plans, offers one option, reads and proposes preferences, all as host tools',async()=>{
  const c = await savedAndLocked();
  // "running 10 min late" → replanUnlocked(10): the same three options as the re-plan panel, nothing written.
  const late = await say(c,'My bus is running 10 min late',localRules());
  assert.equal(late.turn.stop,'confirmation_needed');
  assert.deepEqual(late.turn.recovery?.options.map(o => o.route),['KBS-3A','KBS-3C','347-C KBS-LMG-CKBR']);
  assert.match(late.turn.text,/Option 2: KBS-3C at 05:10, at the gate by 05:37:01\./);
  assert.equal(rev(late.conversation),2);
  // "take option 2" → acceptReplan(2): shown alone for the traveller to confirm; still nothing written.
  const pick = await say(late.conversation,'ok take option 2',localRules());
  assert.deepEqual([pick.turn.stop,pick.turn.recovery?.options.map(o => o.route),rev(pick.conversation)],['confirmation_needed',['KBS-3C'],2]);
  const approval = pick.turn.recovery?.options[0]?.approval;
  assert.ok(approval);
  // Only the traveller's tap applies it.
  const done = acceptRecovery(pick.conversation,approval);
  assert.deepEqual([done.outcome.status,rev(done.conversation)],['applied',3]);
  // Nothing on offer: choosing an option is a closed tool error, not a guess.
  assert.equal((await say(start(sample,host),'take option 1',localRules())).turn.stop,'tool_error:no_recovery_on_offer');
});

test('0031 host tools refuse numbers and preferences the traveller did not state',async()=>{
  const {scriptedProvider} = await import('../src/index.ts');
  const c = await savedAndLocked();
  // The model invents 25 minutes; the message says 10.
  const invented = await say(c,'bus is 10 min late',scriptedProvider([{reply:() => ({kind:'call',tool:'replanUnlocked',delayMinutes:25})}]));
  assert.equal(invented.turn.stop,'delay_not_in_message');
  // The model proposes "extra buffers" for a message about walking slowly.
  const wrong = await say(c,'remember that I walk slowly',scriptedProvider([{reply:() => ({kind:'call',tool:'writePreference',key:'transfer_buffer',value:'extra'})}]));
  assert.equal(wrong.turn.stop,'preference_not_stated');
  const right = await say(c,'remember that I walk slowly',localRules());
  assert.deepEqual([right.turn.stop,right.turn.preference],['confirmation_needed',{key:'walking_speed',value:'slower'}]);
  // Reading memory: only labels, and "No memory used" when there is none.
  const none = await say(c,'what do you remember about me?',localRules());
  assert.equal(none.turn.text,'No memory used. Nothing is remembered for you.');
  const some = await say(c,'what do you remember about me?',localRules(),{memory:{used:true,preferences:{walking_speed:'slower',transfer_buffer:'extra'}}});
  assert.equal(some.turn.text,'From memory: you prefer a slower walking pace and extra time at both ends.');
});

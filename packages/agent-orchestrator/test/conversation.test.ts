import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyCommand, assembleSample, parseSample } from '@doorfare/core';
import type { Result } from '@doorfare/core';
import { canvasView, confirm, decline, memoryRepository, resume, say, scriptedProvider, start, withSession } from '../src/index.ts';
import type { Conversation, Payload, ScriptStep } from '../src/index.ts';

function must<T>(r:Result<T,string>) {
  if (!r.ok) assert.fail(r.error);
  return r.value;
}
const sample = must(parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8'))));
const host = {owner:'owner_private',sessionId:'session_private',journeyId:'journey:recorded'};

// A scripted model finds facts by label, as a real model would. It never sees a handle.
function slot(p:Payload, label:string) {
  const f = p.facts.filter(x => x.label === label).at(-1);
  if (!f) assert.fail('no fact '+label);
  return '{{'+f.id+'}}';
}
const summary = (p:Payload) => ({kind:'reply',template:'Arrive at '+slot(p,'planning arrival')+', take '+
  slot(p,'recommended service')+' at '+slot(p,'recommended departure')+', gate at '+slot(p,'estimated gate arrival')+'.'});
const call = (step:object):ScriptStep => ({reply:()=>step});
const fresh = () => start(sample,host);
const revisionOf = (c:Conversation) => c.ctx.session.journeys[0]?.revision ?? 0;

test('R22 a conversation opens with the recorded plan and no provider call',()=>{
  const c = fresh();
  assert.equal(c.ledger.fallbackLabel,'recorded');
  assert.equal(c.turn,1);
  assert.equal(revisionOf(c),0);
});

test('R23 a grounded reply is rendered locally from facts, in the recorded wording',async()=>{
  const p = scriptedProvider([{reply:summary}]);
  const {turn} = await say(fresh(),'When do I leave?',p);
  assert.equal(turn.stop,'replied');
  assert.equal(turn.text,'Arrive at 04:37, take KBS-3A at 04:55, gate at 05:22.');
  assert.equal(p.sent.length,1);
  assert.doesNotMatch(JSON.stringify(p.sent),/[pd]_[0-9a-f]{32}|Galleria|KBS-3A|journey:|leg:/);
});

test('R25 the 04:30 what-if, one second later, and back to the recorded plan',async()=>{
  let c = fresh();
  const p = scriptedProvider([
    call({kind:'call',tool:'planJourney',arrival:'04:30'}),{reply:summary},
    call({kind:'call',tool:'planJourney',arrival:'04:30:01'}),{reply:summary},
    call({kind:'call',tool:'planJourney',arrival:null}),{reply:summary}
  ]);
  const a = await say(c,'What if I arrive at 04:30?',p);
  assert.equal(a.turn.text,'Arrive at what-if · 04:30, take what-if · KBS-3A at what-if · 04:45, gate at what-if · 05:12.');
  assert.equal(a.turn.label,'what-if');
  const b = await say(a.conversation,'And at 04:30:01?',p);
  assert.match(b.conversation.ledger.fallback,/one second too early/);
  assert.equal(b.turn.text,'Arrive at what-if · 04:30:01, take what-if · KBS-3A at what-if · 04:55, gate at what-if · 05:22.');
  const d = await say(b.conversation,'Back to the recorded plan',p);
  assert.equal(d.turn.text,'Arrive at 04:37, take KBS-3A at 04:55, gate at 05:22.');
  assert.equal(d.turn.label,'recorded');
  assert.equal(revisionOf(d.conversation),0);
  c = d.conversation;
  assert.equal(c.turn,4);
});

test('R23 a reply with a literal number falls back to the checked explanation',async()=>{
  const p = scriptedProvider([{reply:()=>({kind:'reply',template:'Arrive at 05:12 and take the bus.'})}]);
  const {turn,conversation} = await say(fresh(),'When?',p);
  assert.equal(turn.stop,'reply_rejected:ungrounded_literal');
  assert.equal(turn.text,conversation.ledger.fallback);
});

test('R23 A08 a reply about a missed bus never carries the times of the bus that was missed',async()=>{
  // Both wrong sentences came from the real model on 24 December 2026: every value was a checked fact,
  // but 05:22 and the 3 minutes belong to KBS-3A, the bus the traveller has just missed.
  const good = 'If you miss KBS-3A, the backup is 356-M at 05:00.';
  const gate = (p:Payload) => slot(p,'estimated gate arrival'), backup = (p:Payload) => slot(p,'backup service'),
    at = (p:Payload) => slot(p,'backup departure'), main = (p:Payload) => slot(p,'recommended service');
  const ask = async (template:(p:Payload)=>string, message = 'What if I miss the city bus?') =>
    (await say(fresh(),message,scriptedProvider([{reply:p => ({kind:'reply',template:template(p)})}]))).turn;
  for (const wrong of [
    (p:Payload) => 'If you miss '+main(p)+' take '+backup(p)+' at '+at(p)+' and reach the gate at '+gate(p)+'.',
    (p:Payload) => 'If you miss '+backup(p)+' you can take '+main(p)+' or backup for arrival at '+gate(p)+'.',
    (p:Payload) => 'Take '+backup(p)+' at '+at(p)+'. Reach the gate at '+gate(p)+'.',
    (p:Payload) => 'Reach the gate at '+gate(p)+' if you miss '+main(p)+'.'
  ]) {
    const turn = await ask(wrong);
    assert.equal(turn.stop,'reply_rejected:misplaced_slot');
    assert.equal(turn.text,good);
  }
  // Right sentences still pass, including the whole plan with its backup last.
  const right = await ask(p => 'If you miss '+main(p)+' take '+backup(p)+' at '+at(p)+'.');
  assert.deepEqual([right.stop,right.text],['replied','If you miss KBS-3A take 356-M at 05:00.']);
  const whole = await ask(p => 'Take '+main(p)+' at '+slot(p,'recommended departure')+', gate at '+gate(p)+'. Backup: '+backup(p)+' at '+at(p)+'.','Which bus?');
  assert.deepEqual([whole.stop,whole.text],['replied','Take KBS-3A at 04:55, gate at 05:22. Backup: 356-M at 05:00.']);
  // Any other rejected reply to the same question gets the same useful answer; other questions keep the old one.
  assert.equal((await ask(() => 'Arrive at 05:22.')).text,good);
  assert.notEqual((await ask(() => 'Arrive at 05:22.','When do I leave?')).text,good);
});

test('R22 an arrival the traveller never typed is refused before any tool runs',async()=>{
  const p = scriptedProvider([call({kind:'call',tool:'planJourney',arrival:'04:03'})]);
  const {turn,conversation} = await say(fresh(),'What if I arrive at 04:30?',p);
  assert.equal(turn.stop,'arrival_not_in_message');
  assert.equal(turn.calls.length,0);
  assert.equal(conversation.ledger.fallbackLabel,'recorded');
});

test('R31 a model proposal cannot approve, supply handles or call unknown tools',async()=>{
  for (const bad of [{kind:'call',tool:'confirm'},{kind:'call',tool:'createJourney',approve:true},
    {kind:'call',tool:'explain',planHandle:'x'},{kind:'approve'},'yes',null,{kind:'call',tool:'replanUnlocked'}]) {
    const {turn,conversation} = await say(fresh(),'yes confirm',scriptedProvider([{reply:()=>bad}]));
    assert.equal(turn.stop,'invalid_proposal');
    assert.equal(revisionOf(conversation),0);
  }
});

test('R33 disclosure denial sends nothing',async()=>{
  const p = scriptedProvider([{reply:summary}]);
  // A synthetic pair built at runtime, so no coordinate-shaped literal is tracked (decision 0009).
  const pair = ['1','2345'].join('.')+', '+['6','7890'].join('.');
  const {turn} = await say(fresh(),'I am at '+pair,p);
  assert.equal(turn.stop,'disclosure_denied:coordinate_detected');
  assert.equal(p.sent.length,0);
});

test('R34 timeouts, provider errors and script mismatches fall back locally',async()=>{
  const slow = await say(fresh(),'When?',scriptedProvider([{fail:'hang'}]),{timeoutMs:20});
  assert.equal(slow.turn.stop,'provider_timeout');
  assert.equal(slow.turn.text,slow.conversation.ledger.fallback);
  const broke = await say(fresh(),'When?',scriptedProvider([{fail:'throw'}]));
  assert.equal(broke.turn.stop,'provider_error');
  const wrong = await say(fresh(),'When?',scriptedProvider([{expect:()=>false,reply:summary}]));
  assert.equal(wrong.turn.stop,'provider_error');
  const empty = await say(fresh(),'When?',scriptedProvider([]));
  assert.equal(empty.turn.stop,'provider_error');
});

test('R34 the loop stops on a repeated call and at the iteration limit',async()=>{
  const twice = await say(fresh(),'Why?',scriptedProvider([call({kind:'call',tool:'explain'}),call({kind:'call',tool:'explain'})]));
  assert.equal(twice.turn.stop,'repeated_call');
  assert.equal(twice.turn.calls.length,1);
  const luggage = [{kind:'luggage',label:'carried'}], rain = [{kind:'weather',label:'rain'}];
  const steps = [{kind:'call',tool:'explain'},{kind:'call',tool:'readItinerary'},
    {kind:'call',tool:'checkFeasibility',conditions:luggage},{kind:'call',tool:'listAlternatives',conditions:luggage},
    {kind:'call',tool:'simulateDelays',conditions:luggage},{kind:'call',tool:'checkFeasibility',conditions:rain},
    {kind:'call',tool:'listAlternatives',conditions:rain},{kind:'call',tool:'simulateDelays',conditions:rain},
    {kind:'call',tool:'checkFeasibility'}].map(call);
  const p = scriptedProvider(steps);
  const {turn} = await say(fresh(),'Tell me everything',p);
  assert.equal(turn.stop,'iteration_limit');
  assert.equal(turn.iterations,8);
  assert.equal(p.sent.length,8);
  assert.equal(turn.text.length>0,true);
});

test('R22 a tool error surfaces only its closed code',async()=>{
  const p = scriptedProvider([call({kind:'call',tool:'planJourney',arrival:'04:30'}),call({kind:'call',tool:'createJourney'})]);
  const {turn,conversation} = await say(fresh(),'Save it if I arrive at 04:30',p);
  assert.equal(turn.stop,'tool_error:scenario_not_committable');
  assert.equal(conversation.pending,null);
  assert.equal(revisionOf(conversation),0);
});

async function proposeCreate(c=fresh()) {
  const r = await say(c,'Please save this journey',scriptedProvider([call({kind:'call',tool:'createJourney'})]));
  assert.equal(r.turn.stop,'confirmation_needed');
  assert.ok(r.turn.pending);
  return {...r,pending:r.turn.pending};
}
async function saveJourney() {
  const r = await proposeCreate();
  const done = confirm(r.conversation,r.pending.approval);
  assert.equal(done.outcome.status,'applied');
  return done.conversation;
}

test('R31 a draft needs a traveller confirmation and the model cannot give one',async()=>{
  const {conversation,pending,turn} = await proposeCreate();
  assert.equal(revisionOf(conversation),0);
  assert.equal(conversation.ctx.session.receipts.length,0);
  assert.equal(pending.operation,'create');
  assert.equal(pending.baseRevision,0);
  assert.match(turn.text,/Nothing is booked/);
  // A chat message such as "yes" is only a new turn. It retires the pending approval.
  const p = scriptedProvider([{reply:summary}]);
  const next = await say(conversation,'yes, confirm it',p);
  assert.equal(next.conversation.pending,null);
  assert.equal(revisionOf(next.conversation),0);
  const late = confirm(next.conversation,pending.approval);
  assert.deepEqual([late.outcome.status,late.outcome.code],['rejected','no_pending_approval']);
  assert.equal(revisionOf(late.conversation),0);
});

test('R31 confirming applies exactly one revision and a retry replays the receipt',async()=>{
  const {conversation,pending} = await proposeCreate();
  const done = confirm(conversation,pending.approval);
  assert.equal(done.outcome.status,'applied');
  assert.equal(revisionOf(done.conversation),1);
  assert.equal(done.conversation.ctx.session.receipts.length,1);
  assert.equal(done.conversation.pending,null);
  assert.equal(done.conversation.ledger.revision,1);
  const again = confirm(done.conversation,pending.approval);
  assert.equal(again.outcome.status,'replayed');
  assert.equal(revisionOf(again.conversation),1);
  assert.equal(again.conversation.ctx.session.receipts.length,1);
});

test('R31 declining leaves revision, receipts and the journey untouched',async()=>{
  const {conversation,pending} = await proposeCreate();
  const no = decline(conversation,pending.approval);
  assert.equal(no.outcome.status,'declined');
  assert.equal(revisionOf(no.conversation),0);
  assert.equal(no.conversation.ctx.session.receipts.length,0);
  assert.equal(no.conversation.pending,null);
  assert.equal(confirm(no.conversation,pending.approval).outcome.code,'no_pending_approval');
  assert.equal(decline(no.conversation,pending.approval).outcome.code,'no_pending_approval');
});

test('R31 a stale decision sends no command',async()=>{
  const {conversation,pending} = await proposeCreate();
  const elsewhere = must(assembleSample(sample,host.journeyId,'request:elsewhere'));
  const moved = {...conversation,ctx:withSession(conversation.ctx,elsewhere.session)};
  const late = confirm(moved,pending.approval);
  assert.deepEqual([late.outcome.status,late.outcome.code],['rejected','stale_confirmation']);
  assert.equal(late.conversation.ctx.session.receipts.length,1);
  assert.equal(late.conversation.pending,null);
  const wrong = confirm(conversation,'a'.repeat(64));
  assert.equal(wrong.outcome.code,'no_pending_approval');
  assert.equal(revisionOf(wrong.conversation),0);
});

test('R31 a confirmed lock records a declaration on one leg and a retry replays',async()=>{
  const saved = await saveJourney();
  // The model sees leg aliases in recorded order. The fourth leg is the intercity bus.
  const r = await say(saved,'I booked the long bus',scriptedProvider([call({kind:'call',tool:'lockLeg',leg:'leg_d'})]));
  assert.equal(r.turn.stop,'confirmation_needed');
  const pending = r.turn.pending;
  assert.ok(pending);
  assert.equal(pending.operation,'lockLeg');
  assert.equal(pending.baseRevision,1);
  assert.equal(revisionOf(r.conversation),1);
  const done = confirm(r.conversation,pending.approval);
  assert.equal(done.outcome.status,'applied');
  assert.equal(revisionOf(done.conversation),2);
  const journey = done.conversation.ctx.session.journeys[0];
  assert.ok(journey);
  assert.deepEqual(journey.legs.filter(l => l.lock).map(l => l.id),['leg:intercity']);
  assert.equal(journey.legs.find(l => l.id === 'leg:intercity')?.reservation.state,'user_says_booked');
  const again = confirm(done.conversation,pending.approval);
  assert.equal(again.outcome.status,'replayed');
  assert.equal(revisionOf(again.conversation),2);
  assert.equal(again.conversation.ctx.session.receipts.length,2);
});

test('R31 unknown aliases and non-transit legs cannot be locked',async()=>{
  const saved = await saveJourney();
  const unknown = await say(saved,'Lock it',scriptedProvider([call({kind:'call',tool:'lockLeg',leg:'leg_z'})]));
  assert.equal(unknown.turn.stop,'unknown_leg_alias');
  const walk = await say(saved,'Lock the walk',scriptedProvider([call({kind:'call',tool:'lockLeg',leg:'leg_a'})]));
  assert.equal(walk.turn.stop,'tool_error:invalid_input');
  assert.equal(revisionOf(walk.conversation),1);
  const twice = await say(saved,'Save again',scriptedProvider([call({kind:'call',tool:'createJourney'})]));
  assert.equal(twice.turn.stop,'tool_error:stale_revision');
});

test('R33 turn records keep codes only, never the traveller message',async()=>{
  const p = scriptedProvider([{reply:summary}]);
  const {conversation} = await say(fresh(),'secret phrase about my trip',p);
  assert.doesNotMatch(JSON.stringify(conversation.records),/secret|trip|Arrive/);
  assert.equal(conversation.records.length,1);
});

test('R34 identical scripts produce identical results',async()=>{
  const run = async () => {
    const p = scriptedProvider([call({kind:'call',tool:'planJourney',arrival:'04:30'}),{reply:summary}]);
    const r = await say(fresh(),'What if 04:30?',p);
    return JSON.stringify({turn:r.turn,records:r.conversation.records,sent:p.sent});
  };
  assert.equal(await run(),await run());
  assert.ok(applyCommand);
});

test('R17 R32 a saved and locked journey survives a restart: replay restores it and a retry still replays',async()=>{
  const saved = await saveJourney();
  const r = await say(saved,'I booked the long bus',scriptedProvider([call({kind:'call',tool:'lockLeg',leg:'leg_d'})]));
  const pending = r.turn.pending;
  assert.ok(pending);
  const done = confirm(r.conversation,pending.approval).conversation;
  assert.deepEqual(done.history.map(e => [e.outcome,e.resultRevision]),[['applied',1],['applied',2]]);
  // Store the history, then rebuild everything from it alone.
  const repo = memoryRepository();
  for (const e of done.history) repo.append('owner_private:session_private',e);
  const back = resume(sample,host,repo.load('owner_private:session_private'));
  assert.ok(back.ok);
  assert.equal(revisionOf(back.value),2);
  assert.deepEqual(JSON.parse(JSON.stringify(back.value.ctx.session)),JSON.parse(JSON.stringify(done.ctx.session)));
  assert.deepEqual(canvasView(back.value.ctx,{arrival:null}),canvasView(done.ctx,{arrival:null}));
  // The traveller taps confirm again after the restart: the stored receipt replays, nothing new is written.
  const again = confirm(back.value,pending.approval);
  assert.equal(again.outcome.status,'replayed');
  assert.equal(again.conversation.ctx.session.receipts.length,2);
  // A tampered history is refused rather than repaired.
  const bad = done.history.map((e,i) => i === 1 ? {...e,reason:'locked_leg'} : e);
  assert.deepEqual(resume(sample,host,bad),{ok:false,code:'corrupted_history'});
});

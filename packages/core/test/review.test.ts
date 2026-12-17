import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, must, wire } from '../test-support/assertions.ts';
import { bus, walk, journeyId, time, exact, journey } from '../test-support/legs.ts';
import { create, lock, replace, send, started } from '../test-support/commands.ts';
import { verified } from '../test-support/identities.ts';

const previewInput = { journeyId, legId:walk().id, replacement:walk() };

test('R09 review: a what-if arrival cannot become evidence in a committed leg', () => {
  const edited = { value:time('70000').value, evidence:{ basis:'estimated',source:'scenario:edit',observedAt:null } };
  for (const leg of [{...bus(),arrival:edited},{...bus(),departure:edited}]) {
    bad(core.parseLeg(leg),'scenario_time_forbidden');
    const session = core.newSession();
    const result = send(session,create([leg]));
    assert.equal(result.session,session);
    assert.equal(result.response.reason,'scenario_time_forbidden');
  }
});

test('R17 review: a well-shaped deferred lock is an action rejection with a receipt', () => {
  const before = started();
  const cmd = { ...lock(),reservation:{...lock().reservation,state:'provider_verified'} };
  const first = send(before,cmd);
  assert.equal(first.response.reason,'provider_verification_deferred');
  assert.equal(first.session.receipts.length,2);
  assert.equal(send(first.session,lock()).response.reason,'request_id_conflict');
  const newer = send(first.session,replace());
  const retry = send(newer.session,cmd);
  assert.equal(retry.response.reason,'provider_verification_deferred');
  assert.equal(retry.response.replay,true);
  assert.equal(retry.response.resultRevision,1);
  assert.equal(retry.response.currentRevision,2);
  assert.equal(send(newer.session,{...cmd,requestId:'request:synthetic_stale'}).response.reason,'revision_conflict');
  const invalid = send(before,{ ...cmd,reservation:{ ...cmd.reservation,source:0 } });
  assert.equal(invalid.response.reason,'id_type');
  assert.equal(invalid.session,before);
});

test('R17 copied state, prototype lookalikes and fabricated journeys cannot enter the processor', () => {
  const real = send(started(),lock()).session;
  const fake = Object.freeze({ ...real, journeys:[], receipts:[] });
  // @ts-expect-error Session history is opaque even when its public fields match.
  bad(core.applyCommand(fake,create()),'invalid_session');
  // @ts-expect-error Preview also checks provenance at runtime.
  bad(core.preview(fake,previewInput),'invalid_session');
  bad(core.applyCommand(Object.create(real),create()),'invalid_session');
  const copy = { ...must(core.parseJourney(journey())), legs:[] };
  // @ts-expect-error Only a validated journey can supply a total.
  bad(core.journeyTotal(copy),'journey_shape');
  // @ts-expect-error A forged object does not bypass identity parsing.
  bad(core.identityKey({kind:'verified', label:'synthetic'}),'missing_operator');
  const raw = { ...verified(),trip:undefined };
  bad(core.parseVerified(raw),'id_type');
});

test('R17 command and preview validation do not read accessors or accept malformed arrays', () => {
  const session = started();
  const trap = () => { throw Error('accessor called'); };
  const badLegs = [walk()];
  Object.defineProperty(badLegs,'0',{get:trap});
  const cmd = Object.defineProperty(replace(),'replacement',{get:trap});
  for (const [input,reason] of [
    [cmd,'command_shape'], [create(badLegs),'journey_legs'],
    [{ ...lock(),legId:1 },'id_type'], [{ ...lock(),extra:0 },'command_shape'],
    [{ ...create(),extra:0 },'command_shape'],[replace(1,'request:synthetic_bad',{}),'leg_shape'],
    [replace(1,'request:synthetic_x',{ ...walk(),seller:undefined }),'id_type'],
    [{ ...lock(),reservation:{...lock().reservation,observedAt:{epochSeconds:NaN}} },'epoch_integer']
  ] as const) {
    const result = send(session,input);
    assert.equal(result.response.reason,reason);
    assert.equal(result.session,session);
    assert.equal(result.response.currentRevision,1);
  }
  bad(core.preview(session,{...previewInput,journeyId:null}),'id_type');
  bad(core.preview(session,{...previewInput,replacement:{}}),'leg_shape');
  bad(core.preview(session,{...previewInput,legId:'leg:synthetic_missing'}),'leg_not_found');
  assert.equal(send(session,lock(1,'request:synthetic_missing','leg:synthetic_missing')).response.reason,'leg_not_found');
});

test('R17 preview and application agree on overflow, missed departure and invalid creation', () => {
  const session = started();
  for (const [replacement,reason] of [
    [{ ...walk(),cost:exact(Number.MAX_SAFE_INTEGER) },'paise_overflow'],
    [{ ...walk(),departure:time('16619','2000-03-01') },'journey_order']
  ] as const) {
    bad(core.preview(session,{ ...previewInput,replacement }),reason);
    const result = send(session,replace(1,'request:synthetic_unusable',replacement));
    assert.equal(result.response.reason,reason);
    assert.equal(result.response.currentJourney,session.journeys[0]);
  }
  for (const [legs,reason] of [[[],'journey_legs'],[[bus(),bus()],'duplicate_leg']] as const) {
    const rejected = send(core.newSession(),create([...legs]));
    assert.equal(rejected.response.reason,reason);
    assert.equal(rejected.response.currentRevision,0);
  }
});

test('R09 forged replacement via snapshot round trip cannot overwrite any commitment', () => {
  const locked = send(started(),lock()).session;
  const current = locked.journeys[0];
  const original = current?.legs[0];
  assert.ok(original?.lock);
  const altered = { ...bus(), departure:time('61000'),reservation:lock().reservation,
    lock:{...original.lock,departure:time('61000').value} };
  const detached = must(core.parseLeg(altered));
  assert.notDeepEqual(detached, original);
  const alteredCmd = replace(2,'request:synthetic_swap',wire(detached),bus().id);
  const rejected = send(locked,alteredCmd);
  assert.equal(rejected.response.reason,'locked_leg');
  assert.equal(rejected.response.currentJourney,current);
  assert.equal(send(locked,create([wire(detached)],'request:synthetic_create')).response.reason,'revision_conflict');
  bad(core.parseLeg({ ...altered,lock:{...altered.lock,identity:{kind:'verified'}} }),'missing_operator');
  const source = bus();
  const state = started([source,walk()]);
  source.identity.stops.reverse();
  source.departure.value.seconds = '99999';
  assert.deepEqual(wire(state.journeys[0]?.legs[0]),bus());
});

test('A05-core both transfer outcomes are selectable with the lock tests', () => {
  const allowance = must(core.seconds(900));
  const instant = (day:string,seconds:string) => must(core.parseService({day,seconds}));
  const first = instant('2000-03-01','17100'), later = instant('2000-03-01','17700');
  assert.equal(core.canTransfer(instant('2000-02-29','102600'),allowance,first),true);
  assert.equal(core.canTransfer(instant('2000-02-29','102601'),allowance,first),false);
  assert.equal(core.canTransfer(instant('2000-02-29','103020'),allowance,first),false);
  assert.equal(core.canTransfer(instant('2000-02-29','103020'),allowance,later),true);
});

test('R09 review: scenario evidence cannot be hidden in a priced component', () => {
  const cost = { name:'synthetic_estimate',basis:'estimated',source:'scenario:edit',
    amount:{kind:'estimated',low:1,high:2} };
  bad(core.parseLeg({...walk(),cost}),'scenario_cost_forbidden');
});

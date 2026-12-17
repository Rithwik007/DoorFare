import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, frozen, must, wire } from '../test-support/assertions.ts';
import { a, b, c, incomplete, verified } from '../test-support/identities.ts';
import { bus, walk, journeyId, exact, time, unknown } from '../test-support/legs.ts';
import { create, replace, lock, send, started } from '../test-support/commands.ts';

const req = (s:string) => 'request:synthetic_' + s;
const edit = { ...walk(), departure:time('16621','2000-03-01') };
const proposal = (replacement:unknown = edit, legId = walk().id) => ({ journeyId, legId, replacement });

test('R17 row 1 invalid identity or payload consumes nothing even for a known key', () => {
  const session = started();
  const original = session.journeys[0];
  for (const cmd of [null, {}, { ...replace(), journeyId:'wrong' }]) {
    const result = send(session,cmd);
    assert.equal(result.session,session);
    assert.equal(result.response.currentRevision,null);
    assert.equal(result.response.currentJourney,null);
  }
  for (const [cmd,reason] of [
    [{ journeyId },'id_type'], [{ ...replace(),requestId:'' },'id_empty'],
    [{ ...replace(),expectedRevision:-0 },'expected_revision'],
    [{ ...replace(),expectedRevision:1.5 },'expected_revision'],
    [{ ...replace(),extra:true },'command_shape'], [{ ...replace(),legId:'bad' },'id_namespace'],
    [{ ...create(),legs:[{}] },'leg_shape'],[{ ...create(),legs:null },'journey_legs'],
    [{ ...lock(),reservation:null },'reservation_shape'],[{ ...replace(),op:'unlock' },'operation']
  ] as const) {
    const result = send(session,cmd);
    assert.equal(result.session,session);
    assert.equal(result.response.reason,reason);
    assert.equal(result.response.currentRevision,1);
    assert.equal(result.response.currentJourney,original);
    assert.equal(result.response.replay,false);
  }
  assert.equal(send(session,replace()).response.outcome,'applied');
});

test('R17 row 2 retries return the original result revision after subsequent edits', () => {
  const base = started();
  const first = replace(1,req('winner'),edit);
  const applied = send(base,first);
  const third = send(applied.session,lock(2));
  const retry = send(third.session,first);
  assert.equal(retry.session,third.session);
  assert.deepEqual(retry.response,{outcome:'applied',reason:'applied',replay:true,
    resultRevision:2,currentRevision:3,currentJourney:third.response.currentJourney});
  const retryCreate = send(third.session,create());
  assert.equal(retryCreate.response.replay,true);
  assert.equal(retryCreate.response.resultRevision,1);
  assert.equal(retryCreate.response.currentRevision,3);
});

test('R17 row 3 different payload takes priority over revision and leaves receipt intact', () => {
  const cmd = replace();
  const first = send(started(),cmd);
  for (const changed of [{ ...cmd,replacement:edit },{ ...cmd,expectedRevision:2 },lock(1,cmd.requestId)]) {
    const conflict = send(first.session,changed);
    assert.equal(conflict.response.reason,'request_id_conflict');
    assert.equal(conflict.response.currentRevision,2);
    assert.equal(conflict.response.currentJourney,first.response.currentJourney);
    assert.equal(conflict.session,first.session);
  }
  assert.equal(send(first.session,cmd).response.replay,true);
});

test('R17 row 4 stale, future, duplicate create and absent journeys retain rejections', () => {
  for (const cmd of [replace(0),lock(0),replace(5)]) {
    const result = send(core.newSession(),cmd);
    assert.equal(result.response.reason,'revision_conflict');
    assert.equal(result.response.currentRevision,0);
    assert.equal(result.response.currentJourney,null);
    assert.equal(result.session.receipts.length,1);
    const created = send(result.session,create());
    const retry = send(created.session,cmd);
    assert.equal(retry.response.resultRevision,0);
    assert.equal(retry.response.currentRevision,1);
    assert.equal(retry.response.replay,true);
  }
  for (const cmd of [replace(0),replace(2),create(undefined,req('again')),{...create(),requestId:req('other'),expectedRevision:1}]) {
    const prior = started();
    const result = send(prior,cmd);
    assert.equal(result.response.reason,'revision_conflict');
    assert.equal(result.response.currentJourney,prior.journeys[0]);
    assert.equal(result.session.receipts.length,2);
    assert.equal(send(result.session,cmd).response.replay,true);
  }
});

test('R17 row 5 invalid actions persist and replay the original rejection after revision changes', () => {
  const prior = started();
  const cmd = replace(1,req('bad'),{ ...walk(),from:a });
  const failed = send(prior,cmd);
  assert.equal(failed.response.reason,'disconnected');
  assert.equal(failed.response.currentJourney,prior.journeys[0]);
  assert.equal(failed.session.receipts.length,2);
  assert.equal(send(failed.session,replace(1,cmd.requestId)).response.reason,'request_id_conflict');
  const success = send(failed.session,replace(1,req('fresh')));
  const retry = send(success.session,cmd);
  assert.equal(retry.session,success.session);
  assert.deepEqual(retry.response,{outcome:'rejected',reason:'disconnected',replay:true,
    resultRevision:1,currentRevision:2,currentJourney:success.response.currentJourney});
  assert.equal(send(prior,replace(1,req('missing'),edit,'leg:synthetic_other')).response.reason,'leg_not_found');
  assert.equal(send(prior,replace(1,req('rename'),bus())).response.reason,'replacement_id');
});

test('R17 row 6 create and accept two competing valid edits exactly once', () => {
  const empty = core.newSession();
  const created = send(empty,create());
  assert.equal(created.response.resultRevision,1);
  assert.equal(empty.journeys.length,0);
  assert.equal(empty.receipts.length,0);
  assert.equal(created.session.receipts.length,1);
  const winner = send(created.session,replace(1,req('one'),edit));
  assert.equal(winner.response.resultRevision,2);
  assert.equal(winner.response.outcome,'applied');
  assert.equal(winner.response.replay,false);
  assert.equal(winner.session.receipts.length,2);
  assert.equal(winner.response.currentJourney?.revision,2);
  const loser = send(winner.session,replace(1,req('two')));
  assert.equal(loser.response.reason,'revision_conflict');
  assert.equal(loser.response.currentRevision,2);
  assert.equal(loser.response.currentJourney,winner.response.currentJourney);
  assert.equal(loser.session.receipts.length,3);
  for (const state of [empty,created,winner,loser]) frozen(state);
});

test('R17 canonical payload retains field presence, array order and exact elapsed seconds', () => {
  const huge = '9'.repeat(40);
  const updated = { ...walk(),arrival:time(huge) };
  const cmd = replace(1,req('canonical'),updated);
  const state = send(started(),cmd).session;
  const reversed = (x:object) => Object.fromEntries(Object.entries(x).reverse());
  const reordered = reversed({ ...cmd, replacement:reversed({ ...updated, arrival:reversed(updated.arrival) }) });
  assert.equal(send(state,reordered).response.replay,true);
  for (const input of [{ ...updated,seller:null }, { ...updated,arrival:time(huge.slice(0,-1)+'8') }])
    assert.equal(send(state,{...cmd,replacement:input}).response.reason,'request_id_conflict');
  const circle = { ...bus(), identity:{...verified(),stops:[a,b,c,b],alight:3} };
  const created = started([circle,walk()]);
  const changed = { ...circle,identity:{...circle.identity,stops:[a,c,b,b]} };
  assert.equal(send(created,create([changed,walk()])).response.reason,'request_id_conflict');
  const another = send(created,{ ...create(),journeyId:'journey:synthetic_other' });
  assert.equal(another.response.outcome,'applied');
  assert.equal(another.session.journeys.length,2);
  assert.equal(send(another.session,create([circle,walk()])).response.replay,true);
});

test('R17 preview is read-only and acceptance uses its base revision and a fresh key', () => {
  const session = started();
  const before = JSON.stringify(session);
  const priced = { ...edit,cost:exact(4) };
  const preview = must(core.preview(session,proposal(priced)));
  assert.equal(JSON.stringify(session),before);
  assert.equal(preview.baseRevision,1);
  assert.equal(preview.proposed.revision,1);
  assert.equal(preview.difference.legId,walk().id);
  assert.equal(preview.difference.lockedAffected,false);
  assert.deepEqual(preview.difference.before.amount,exact(11).amount);
  assert.deepEqual(preview.difference.after.amount,exact(15).amount);
  assert.deepEqual(wire(preview.difference.departure),{before:null,after:edit.departure});
  assert.deepEqual(preview.difference.arrival,{before:null,after:null});
  frozen(preview);
  const cmd = replace(preview.baseRevision,req('accept'),priced);
  const accepted = send(session,cmd);
  assert.deepEqual(accepted.response.currentJourney?.legs,preview.proposed.legs);
  assert.equal(accepted.session.receipts.length,2);
  assert.equal(send(send(session,lock()).session,cmd).response.reason,'revision_conflict');
  bad(core.preview(session,{...proposal(),requestId:req('unused')}),'preview_shape');
  bad(core.preview(session,proposal({...edit,from:a})),'disconnected');
  bad(core.preview(core.newSession(),proposal()),'revision_conflict');
});

test('R09 locked edits fail in preview, replacement, duplicate create and second locks', () => {
  for (const identity of [verified(),incomplete()]) {
    const initial = started([{ ...bus(),identity },walk()]);
    const committed = send(initial,lock());
    const prior = committed.response.currentJourney;
    assert.ok(prior?.legs[0]?.lock);
    const protectedLeg = prior.legs[0];
    const attempt = replace(2,req('booked'),bus(),bus().id);
    const failed = send(committed.session,attempt);
    assert.equal(failed.response.reason,'locked_leg');
    assert.equal(failed.response.currentJourney,prior);
    assert.equal(failed.response.currentRevision,2);
    assert.equal(send(failed.session,attempt).response.replay,true);
    const preview = core.preview(committed.session,proposal(bus(),bus().id));
    assert.deepEqual(preview,{ ok:false,error:'locked_leg',lockedAffected:true,legId:bus().id });
    assert.equal(send(committed.session,lock(2,req('twice'))).response.reason,'already_locked');
    const duplicate = send(committed.session,{ ...create(),expectedRevision:2,requestId:req('start_again') });
    assert.equal(duplicate.response.reason,'revision_conflict');
    assert.equal(duplicate.response.currentJourney,prior);
    const smuggled = wire(protectedLeg);
    assert.equal(send(core.newSession(),create([smuggled])).response.reason,'fresh_leg_required');
    assert.equal(send(initial,replace(1,req('smuggle'),smuggled,bus().id)).response.reason,'fresh_leg_required');
    bad(core.preview(initial,proposal(smuggled,bus().id)),'fresh_leg_required');
    assert.equal(send(initial,{...lock(),reservation:{...unknown,state:'provider_verified'}}).response.reason,
      'provider_verification_deferred');
    assert.equal(send(initial,{...lock(),reservation:{...unknown,state:'cancelled'}}).response.reason,'lock_state');
  }
});

test('R07 no implicit booking or change to plan, progress, tracking or another reservation', () => {
  const session = started();
  const locked = send(session,lock());
  const proposed = must(core.preview(locked.session,proposal()));
  const accepted = send(locked.session,replace(2,req('other'),edit));
  for (const j of [session.journeys[0],locked.response.currentJourney,proposed.proposed,accepted.response.currentJourney]) {
    assert.ok(j);
    assert.equal(j.plan,'draft');
    for (const leg of j.legs) {
      assert.equal(leg.progress,'upcoming');
      assert.equal(leg.tracking,'timetable_only');
    }
    assert.deepEqual(j.legs[1]?.reservation,unknown);
  }
  assert.deepEqual(session.journeys[0]?.legs[0]?.reservation,unknown);
  assert.equal(accepted.response.currentJourney?.legs[0],locked.response.currentJourney?.legs[0]);
  for (const patch of [{progress:'onboard'},{tracking:'phone_location'},
    {reservation:{...unknown,state:'walk_up_intended'}},{reservation:{...unknown,source:'policy:synthetic_new'}}]) {
    const replacement = { ...walk(),...patch };
    assert.equal(send(session,replace(1,req('infer'),replacement)).response.reason,'fresh_leg_required');
    bad(core.preview(session,proposal(replacement)),'fresh_leg_required');
  }
  for (const patch of [{progress:'onboard'},{tracking:'inferred'},{reservation:{...unknown,state:'cancelled'}}])
    assert.equal(send(core.newSession(),create([{...walk(),...patch}])).response.reason,'fresh_leg_required');
});

test('A05-core lock survives both orderings and 28:37 rollover on the original day', () => {
  const d='place:synthetic_d', e='place:synthetic_e';
  const metro={ ...bus(),id:'leg:synthetic_metro',mode:'metro',from:b,to:c,identity:verified(b,c),
    departure:time('50000'),arrival:time('55000') };
  const intercity={ ...bus(),from:c,to:d,identity:verified(c,d) };
  const last=walk('leg:synthetic_last',d,e);
  const base=started([walk('leg:synthetic_first',a,b),metro,intercity,last]);
  const locked=send(base,lock());
  const leg=locked.response.currentJourney?.legs[2];
  assert.ok(leg?.lock && leg.identity?.kind === 'verified' && leg.arrival);
  const bytes=JSON.stringify(leg);
  assert.equal(leg.identity.day,'2000-02-29');
  assert.deepEqual(must(core.renderService(leg.arrival.value)), {
    day:'2000-03-01',hour:4,minute:37,second:0,dayOffset:1,label:'next day'
  });
  const forbidden=replace(2,req('protected'),{...intercity,departure:time('61000')},intercity.id);
  const valid=replace(2,req('last'),{...last,departure:time('16620','2000-03-01')},last.id);
  for (const order of [[forbidden,valid],[valid,forbidden]]) {
    let state=locked.session, wins=0;
    for (const cmd of order) {
      const result=send(state,cmd);
      if (result.response.outcome === 'applied') {
        wins++;
        assert.equal(cmd,valid);
      } else {
        assert.equal(cmd,forbidden);
        assert.equal(result.response.reason,wins ? 'revision_conflict' : 'locked_leg');
      }
      state=result.session;
      assert.equal(JSON.stringify(result.response.currentJourney?.legs[2]),bytes);
      assert.equal(result.response.currentJourney?.legs[2],leg);
    }
    assert.equal(wins,1);
    const final=must(core.parseJourney(wire(state.journeys[0])));
    assert.equal(final.revision,3);
    assert.deepEqual(wire(final.legs[3]),valid.replacement);
  }
});

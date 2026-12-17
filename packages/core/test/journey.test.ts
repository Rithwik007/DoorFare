import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, frozen, must, wire } from '../test-support/assertions.ts';
import { a, b, c, incomplete, source } from '../test-support/identities.ts';
import { bus, walk, journey, missing, exact, time, unknown } from '../test-support/legs.ts';

test('R16 journey preserves every leg field and round trips through strict JSON', () => {
  const input = journey([{ ...bus(), seller: 'seller:synthetic_agent' }, walk()]);
  const j = must(core.parseJourney(input));
  frozen(j);
  assert.deepEqual(wire(j), input);
  assert.deepEqual(must(core.parseJourney(wire(j))), j);
  const sold = must(core.parseLeg({ ...bus(), seller: 'seller:synthetic_other' }));
  assert.deepEqual(sold.identity, j.legs[0]?.identity);
  assert.notEqual(sold.seller, sold.provider);
  assert.deepEqual(must(core.parseLeg({ ...bus(), identity: incomplete() })).identity, incomplete());
  assert.equal(must(core.parseLeg({ ...bus(), seller:null })).seller, null);
  assert.equal(must(core.parseLeg(bus())).seller, undefined);
});

test('R16 strict journey and leg wire formats reject derived data and malformed input', () => {
  for (const input of [null, [], {}, { ...journey(), total: 0 }, { ...journey(), age: 0 }])
    bad(core.parseJourney(input), 'journey_shape');
  for (const input of [null, {}, { ...walk(), total:0 }, { ...walk(), duration:1 }])
    bad(core.parseLeg(input), 'leg_shape');
  for (const field of Object.keys(bus())) {
    if (field === 'cost') continue;
    const input = Object.fromEntries(Object.entries(bus()).filter(([name]) => name !== field));
    bad(core.parseLeg(input), 'leg_shape');
  }
  for (const revision of [0,-0,-1,1.2,NaN,Infinity,'1',Number.MAX_SAFE_INTEGER+1])
    bad(core.parseJourney({ ...journey(), revision }), 'journey_revision');
  for (const legs of [[],null,new Array(2)]) bad(core.parseJourney({ ...journey(), legs }), 'journey_legs');
  bad(core.parseJourney({ ...journey(), id:'synthetic' }), 'id_namespace');
  bad(core.parseJourney(journey([{}])), 'leg_shape');
  bad(core.parseLeg({ ...walk(), mode:'flight' }), 'mode');
  for (const field of ['id','provider','seller','from','to'])
    bad(core.parseLeg({ ...bus(), [field]:'wrong' }), 'id_namespace');
  bad(core.parseLeg({ ...bus(), arrival:time('1.5') }), 'seconds_format');
  bad(core.parseLeg({ ...bus(), departure:{ ...time('1'), age:1 } }), 'label_shape');
  bad(core.parseLeg({ ...bus(), cost:exact(-1) }), 'paise_negative');
  bad(core.parseLeg({ ...bus(), reservation:{ ...unknown, state:'user_says_booked' } }), 'lock_required');
});

test('R16 transit requires identity, provider, correct day and the selected stops', () => {
  for (const mode of ['metro','local_bus','intercity_bus']) {
    const transit = { ...bus(), mode };
    assert.equal(must(core.parseLeg(transit)).mode, mode);
    bad(core.parseLeg({ ...transit, identity:null }), 'identity_required');
    bad(core.parseLeg({ ...transit, identity:{} }), 'verified_shape');
    bad(core.parseLeg({ ...transit, from:c }), 'identity_endpoints');
    bad(core.parseLeg({ ...transit, to:c }), 'identity_endpoints');
    bad(core.parseLeg({ ...transit, provider:'operator:synthetic_wrong' }), 'identity_operator');
    bad(core.parseLeg({ ...transit, departure:time('1','2000-02-28') }), 'identity_day');
    bad(core.parseLeg({ ...transit, arrival:time('16620','2000-03-01') }), 'identity_day');
  }
  for (const mode of ['walk','personal_lift'])
    bad(core.parseLeg({ ...walk(), mode, cost:missing, identity:incomplete() }), 'identity_forbidden');
});

test('R16 continuity and temporal order use aligned seconds without guessing unknowns', () => {
  bad(core.parseJourney(journey([walk(),walk()])), 'duplicate_leg');
  bad(core.parseJourney(journey([bus(), { ...walk(), from:a }])), 'disconnected');
  bad(core.parseLeg({ ...bus(), arrival:time('59999') }), 'leg_order');
  const next = (seconds:string) => ({ ...walk(), departure:time(seconds,'2000-03-01') });
  bad(core.parseJourney(journey([bus(), next('16619')])), 'journey_order');
  for (const inputs of [[bus(), next('16620')], [bus(), walk()], [{...bus(),arrival:null},next('16619')],
    [{ ...bus(), departure:null },walk()], [{ ...bus(), arrival:time('60000') }]])
    assert.equal(must(core.parseJourney(journey(inputs))).legs.length,inputs.length);
  const loop = { ...bus(), identity:{ ...bus().identity, stops:[a,b,a], alight:2 }, to:a };
  assert.equal(must(core.parseLeg(loop)).to, a);
});

test('R07 all modes account for cost, missing rides and free rides remain different', () => {
  const lift = { ...walk(), mode:'personal_lift' };
  for (const row of [lift, bus(), { ...bus(),mode:'metro' }, { ...bus(),mode:'local_bus' }]) {
    bad(core.parseLeg({ ...row,cost:null }), 'cost_required');
    const partial = Object.fromEntries(Object.entries(row).filter(([name]) => name !== 'cost'));
    bad(core.parseLeg(partial), 'cost_required');
    assert.deepEqual(must(core.parseLeg({ ...row,cost:missing })).cost,missing);
  }
  const total = (...legs:unknown[]) => must(core.journeyTotal(must(core.parseJourney(journey(legs)))));
  assert.equal(total(walk()).kind, 'missing');
  assert.equal(total({ ...lift,cost:missing }).kind,'missing');
  assert.deepEqual(total({ ...lift,cost:exact(0) }).amount,exact(0).amount);
  const known = total({ ...bus(),cost:missing }, { ...lift,cost:exact(3) });
  assert.equal(known.kind,'subtotal');
  assert.deepEqual(known.missing,['synthetic_gap']);
  assert.deepEqual(known.amount,exact(3).amount);
  const range = { name:'synthetic_range', source, basis:'estimated', amount:{kind:'estimated',low:2,high:4} };
  assert.deepEqual(total(bus(),{ ...lift,cost:range }).amount,{kind:'estimated',low:13,high:15});
  bad(core.journeyTotal(must(core.parseJourney(journey([bus(),{...lift,cost:exact(Number.MAX_SAFE_INTEGER)}])))), 'paise_overflow');
});

test('R07 plan, reservation, progress and tracking parse independently', () => {
  assert.deepEqual(core.defaults,{plan:'draft',progress:'upcoming',tracking:'timetable_only',reservation:unknown});
  frozen(core.defaults);
  for (const plan of ['draft','saved','active','completed','ended'])
    assert.equal(must(core.parseJourney({ ...journey(),plan })).plan,plan);
  bad(core.parseJourney({ ...journey(),plan:'booked' }),'plan_state');
  for (const progress of ['upcoming','approaching','onboard','alighted','skipped'])
    assert.equal(must(core.parseLeg({ ...walk(),progress })).progress,progress);
  for (const tracking of ['feed_matched','inferred','phone_location','timetable_only','unavailable'])
    assert.equal(must(core.parseLeg({ ...walk(),tracking })).tracking,tracking);
  bad(core.parseLeg({ ...walk(),progress:'active' }),'progress_state');
  bad(core.parseLeg({ ...walk(),tracking:'onboard' }),'tracking_state');
  for (const state of ['unknown','walk_up_intended','user_says_booked','ticket_imported','cancelled']) {
    const r = { state, source:'policy:synthetic', observedAt:{ epochSeconds:0 } };
    assert.deepEqual(must(core.parseReservation(r)),r);
  }
  bad(core.parseReservation({ ...unknown,state:'provider_verified' }),'provider_verification_deferred');
  bad(core.parseReservation({ ...unknown,state:'active' }),'reservation_state');
  bad(core.parseReservation({ ...unknown,source:'scenario:edit' }),'id_namespace');
  bad(core.parseReservation({ ...unknown,observedAt:{ epochSeconds:0.2 } }),'epoch_integer');
  bad(core.parseReservation({ ...unknown,extra:1 }),'reservation_shape');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import * as internal from '../src/leg.ts';
import { bad, frozen, must, wire } from '../test-support/assertions.ts';
import { incomplete, verified, c } from '../test-support/identities.ts';
import { bus, walk, journey, unknown, time, missing } from '../test-support/legs.ts';

const booked = { state:'user_says_booked', source:'policy:synthetic_booking', observedAt:null };

test('R09 explicit lock freezes the whole service and original departure', () => {
  const input = bus();
  const locked = must(internal.lockLeg(input, booked));
  frozen(locked);
  const { lock, identity } = locked;
  assert.ok(lock && identity);
  assert.deepEqual(lock.identity, verified());
  assert.deepEqual(wire(lock.departure), input.departure.value);
  assert.equal(lock.from, input.from);
  assert.equal(lock.to, input.to);
  assert.deepEqual(locked.reservation, booked);
  input.identity.stops.reverse();
  assert.deepEqual(lock.identity, verified());
  assert.throws(() => Object.assign(lock, { departure:null }), TypeError);
  assert.throws(() => Object.assign(identity, { trip:'trip:synthetic_other' }), TypeError);
  assert.deepEqual(must(core.parseLeg(wire(locked))), locked);
  const parsed = must(core.parseJourney(journey([wire(locked),walk()])));
  assert.deepEqual(must(core.parseJourney(wire(parsed))),parsed);
  bad(internal.lockLeg(wire(locked),booked),'already_locked');
});

test('R09 imported replay lock freezes only pinned identity plus departure and endpoints', () => {
  const reservation = { ...booked, state:'ticket_imported', observedAt:{epochSeconds:0} };
  const leg = { ...bus(), identity:incomplete() };
  const locked = must(internal.lockLeg(leg,reservation));
  assert.equal(locked.lock?.identity, leg.identity.reference);
  assert.deepEqual(locked.reservation,reservation);
  assert.deepEqual(must(core.parseLeg(wire(locked))),locked);
  frozen(locked);
  bad(core.parseLeg({ ...leg, reservation, lock: { ...locked.lock, identity:'sample:synthetic_other',
    departure:leg.departure.value } }), 'lock_mismatch');
});

test('R09 lock eligibility rejects other states, unavailable service and missing departure', () => {
  for (const state of ['unknown','walk_up_intended','cancelled'])
    bad(internal.lockLeg(bus(),{ ...booked,state }), 'lock_state');
  bad(internal.lockLeg(bus(),{ ...booked,state:'provider_verified' }), 'provider_verification_deferred');
  bad(internal.lockLeg(bus(),{ ...booked,source:'policy:unspecified' }), 'lock_source');
  bad(internal.lockLeg(bus(),{ state:booked.state }), 'reservation_shape');
  bad(internal.lockLeg(walk(),booked), 'lock_transit');
  bad(internal.lockLeg({ ...walk(),mode:'personal_lift',cost:missing },booked), 'lock_transit');
  bad(internal.lockLeg({ ...bus(),departure:null },booked), 'lock_departure');
  bad(internal.lockLeg({ ...bus(),identity:null },booked), 'identity_required');
  assert.ok(!('unlock' in core) && !('unlockLeg' in core) && !('lockLeg' in core));
});

test('R09 snapshot parsing checks native seconds, original identity, provider and both places', () => {
  const original = bus();
  const lock = { identity:verified(),departure:original.departure.value,
    provider:original.provider,from:original.from,to:original.to };
  const locked = { ...original,lock,reservation:booked };
  must(core.parseLeg(locked));
  for (const patch of [{ departure:time('60001').value },{ from:c },{ to:c },
    { identity:{ ...verified(),trip:'trip:synthetic_other' } }, { provider:'operator:synthetic_other' }])
    bad(core.parseLeg({ ...locked,lock:{ ...lock,...patch } }), 'lock_mismatch');
  for (const badLock of [true,{}, { ...lock, extra:true }])
    bad(core.parseLeg({ ...locked,lock:badLock }), 'lock_shape');
  bad(core.parseLeg({ ...locked,lock:null }), 'lock_required');
  bad(core.parseLeg({ ...locked,reservation:unknown }), 'lock_state');
  bad(core.parseLeg({ ...locked,departure:null }), 'lock_departure');
  bad(core.parseLeg({ ...locked,lock:{...lock,departure:time('bad').value} }), 'seconds_format');
});

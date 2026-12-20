import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '@doorfare/core';
import { evidenceReasons, fareLedger, resolveTime } from '../src/index.ts';
import { sumPrices } from '../src/ledger.ts';
import { checkRecord, must, recorded } from '../test-support/evidence.ts';

const exact = (paise: number) => ({ kind: 'exact', paise });
const range = (low: number, high: number) => ({ kind: 'estimated', low, high });
const missing = { kind: 'missing' };
type Input = ReturnType<typeof exact> | ReturnType<typeof range> | typeof missing;

// All synthetic legs are personal lifts. No invented service or price is attached to a real route.
function synthetic(...amounts: Input[]) {
  return {
    id: 'journey:synthetic', revision: 1, plan: 'draft',
    legs: amounts.map((amount, i) => ({
      id: 'leg:synthetic_' + i, mode: 'personal_lift', provider: 'label:synthetic',
      from: 'place:synthetic_' + i, to: 'place:synthetic_' + (i + 1),
      identity: null, departure: null, arrival: null, lock: null,
      progress: core.defaults.progress, tracking: core.defaults.tracking, reservation: core.defaults.reservation,
      cost: {
        name: 'Synthetic', source: 'policy:synthetic_' + i,
        basis: amount.kind === 'exact' ? 'published' : amount.kind, amount
      }
    }))
  };
}

function syntheticJourney(...amounts: Input[]) {
  return must(core.parseJourney(synthetic(...amounts)));
}

function withoutOnward() {
  const legs = recorded.journey.legs.map(leg => leg.mode === 'local_bus'
    ? { ...leg, cost: { ...leg.cost, amount: missing, basis: 'missing' } } : leg);
  return must(core.parseJourney(JSON.parse(JSON.stringify({ ...recorded.journey, legs }))));
}

function ledger(journey: core.Journey, fares: readonly core.PlanResult['intercityFare'][] = [],
  evaluation: core.Observation | null = null) {
  const before = JSON.stringify({ journey, fares, evaluation });
  const result = must(fareLedger(journey, fares, evaluation));
  assert.equal(JSON.stringify({ journey, fares, evaluation }), before);
  assert.deepEqual(result.knownAmount, must(core.journeyTotal(journey)).amount);
  assert.equal(result.verifiedTotalPaise, null);
  for (const row of result.legs) {
    if (row.classification === 'unpriced' || row.classification === 'not_applicable')
      assert.equal(row.amount, null);
  }
  assert.equal(result.unpricedCount, result.unpricedLegIds.length);
  checkRecord(result);
  return result;
}

test('R29 indicative_exact reproduces all 104500 paise with D42 labels, never checkout proof', () => {
  const result = ledger(recorded.journey, recorded.fares);
  assert.equal(result.status, 'complete');
  assert.deepEqual(result.knownAmount, recorded.total.amount);
  assert.deepEqual(result.knownAmount, exact(104500));
  assert.equal(result.basis, 'indicative-mixed');
  assert.equal(result.indicativeTotalPaise, 104500);
  assert.equal(result.estimatedRangePaise, null);
  assert.equal(result.unpricedCount, 0);
  assert.deepEqual(result.legs.map(r => r.legId), recorded.journey.legs.map(l => l.id));
  const rides = result.legs.filter(r => r.classification === 'indicative');
  assert.deepEqual(rides.map(r => [r.reason, r.amount, r.basis, r.source, r.ageSeconds]), [
    ['indicative_exact', exact(4000), 'published', 'metro timetable reference', null],
    ['indicative_exact', exact(97000), 'observed', 'operator listing', null],
    ['indicative_exact', exact(3500), 'published', 'onward timetable reference', null]
  ]);
  assert.equal(result.legs[3]?.observedAtEpochSeconds, recorded.fares[1]?.observedAt?.epochSeconds);
  assert.throws(() => Object.assign(result.legs[3]?.amount ?? {}, { paise: 0 }), TypeError);
  assert.throws(() => Object.assign(result.legs, { length: 0 }), TypeError);
});

test('R29 walk_no_cost is outside pricing and never creates an unpriced leg or free fare', () => {
  const result = ledger(recorded.journey);
  const walks = result.legs.filter(r => r.classification === 'not_applicable');
  assert.equal(walks.length, 4);
  for (const walk of walks) {
    assert.equal(walk.reason, 'walk_no_cost');
    assert.equal(walk.basis, null);
    assert.equal(walk.source, null);
  }
  assert.deepEqual(result.unpricedLegIds, []);
  assert.equal(result.legs[3]?.observedAtEpochSeconds, null);
});

test('R29 missing_fare removes the onward 3500, retains an indicative subtotal and its missing leg', () => {
  const result = ledger(withoutOnward(), recorded.fares);
  assert.equal(result.status, 'subtotal_with_unpriced');
  assert.deepEqual(result.unpricedLegIds, ['leg:onward']);
  assert.equal(result.unpricedCount, 1);
  assert.equal(result.legs[5]?.classification, 'unpriced');
  assert.equal(result.legs[5]?.basis, 'missing');
  assert.equal(result.legs[5]?.reason, 'missing_fare');
  assert.equal(result.indicativeTotalPaise, 101000);
  assert.deepEqual(result.knownAmount, exact(101000));
  assert.equal(result.estimatedRangePaise, null);
});

test('R29 nothing_priced never manufactures an amount or a zero subtotal', () => {
  const result = ledger(syntheticJourney(missing, missing));
  assert.equal(result.status, 'nothing_priced');
  assert.deepEqual(result.knownAmount, missing);
  assert.deepEqual(result.unpricedLegIds, ['leg:synthetic_0', 'leg:synthetic_1']);
  assert.equal(result.indicativeTotalPaise, null);
  assert.equal(result.estimatedRangePaise, null);
  assert.throws(() => Object.assign(result.unpricedLegIds, { length: 0 }), TypeError);
});

test('R29 explicit zero is known, even next to an unpriced contribution', () => {
  const result = ledger(syntheticJourney(exact(0), missing));
  assert.equal(result.status, 'subtotal_with_unpriced');
  assert.equal(result.indicativeTotalPaise, 0);
  assert.deepEqual(result.knownAmount, exact(0));
  assert.deepEqual(result.unpricedLegIds, ['leg:synthetic_1']);
  assert.deepEqual(result.legs[0]?.amount, exact(0));
});

test('R29 estimated_range preserves both bounds and never double counts the exact group', () => {
  const result = ledger(syntheticJourney(range(3, 8), exact(11), range(7, 9), missing));
  assert.equal(result.status, 'subtotal_with_unpriced');
  assert.equal(result.legs[0]?.reason, 'estimated_range');
  assert.equal(result.legs[0]?.classification, 'estimated_range');
  assert.deepEqual(result.legs[0]?.amount, range(3, 8));
  assert.equal(result.indicativeTotalPaise, 11);
  assert.deepEqual(result.estimatedRangePaise, { minimum: 10, maximum: 17 });
  assert.deepEqual(result.knownAmount, range(21, 28));
  const collapsed = ledger(syntheticJourney(range(9, 9)));
  assert.deepEqual(collapsed.knownAmount, range(9, 9));
  assert.equal(collapsed.indicativeTotalPaise, null);
  assert.equal(collapsed.status, 'complete');
});

test('R29 inverted_range and malformed non-walk costs are rejected via core parsers', () => {
  const inverted = synthetic(range(8, 7));
  // @ts-expect-error malformed wire input can still arrive from JavaScript
  assert.deepEqual(fareLedger(inverted), { ok: false, error: 'inverted_range' });
  const raw = synthetic(missing);
  // @ts-expect-error only a walk may omit its component
  assert.deepEqual(fareLedger({ ...raw, legs: [{ ...raw.legs[0], cost: null }] }),
    { ok: false, error: 'invalid_journey' });
});

test('R29 paise_overflow rejects an unsafe high bound, and exact safe limits survive', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const result = ledger(syntheticJourney(exact(max - 2), exact(2)));
  assert.deepEqual(result.knownAmount, exact(max));
  const estimates = ledger(syntheticJourney(range(1, max - 1), range(1, 1)));
  assert.deepEqual(estimates.estimatedRangePaise, { minimum: 2, maximum: max });
  for (const last of [range(1, 2), exact(2)])
    assert.deepEqual(fareLedger(syntheticJourney(exact(max - 1), last)), { ok: false, error: 'paise_overflow' });
  // @ts-expect-error imprecise wire paise are invalid
  assert.deepEqual(fareLedger(synthetic(exact(max + 1))), { ok: false, error: 'paise_unsafe' });
});

test('R29 D42 joins by source and component, rejects ambiguous metadata and recomputes age', () => {
  const item = recorded.fares[1];
  assert.ok(item?.observedAt);
  const evaluation = must(core.parseObservation({ epochSeconds: item.observedAt.epochSeconds + 17 }));
  const result = ledger(recorded.journey, [...recorded.fares].reverse(), evaluation);
  assert.deepEqual(result.legs.map(r => r.ageSeconds), [null, null, null, '17', null, null, null]);
  assert.equal(ledger(recorded.journey, [item, item], evaluation).legs[3]?.ageSeconds, null);
  assert.equal(ledger(recorded.journey, [item], item.observedAt).legs[3]?.ageSeconds, '0');
  const changed = syntheticJourney(exact(11));
  const component = changed.legs[0]?.cost;
  assert.ok(component);
  const stale = { ...item, component: { ...component, amount: must(core.parseAmount(exact(12))) } };
  const noLink = ledger(changed, [stale], evaluation);
  assert.equal(noLink.legs[0]?.observedAtEpochSeconds, null);
  assert.equal(noLink.legs[0]?.source, null);
});

test('R29 all public ledger reasons have a producing input', () => {
  const rows = [...ledger(withoutOnward()).legs, ...ledger(syntheticJourney(range(3, 9))).legs];
  assert.deepEqual([...new Set(rows.map(row => row.reason))].sort(), [...evidenceReasons.ledger].sort());
});

test('R29 preclassified synthetic verified amounts plus ranges stay separate and exact', () => {
  // Arithmetic only. The public journey projection has no authority to grant verification.
  const items = synthetic(exact(11), exact(7), range(2, 3), range(4, 8)).legs
    .map(leg => must(core.parseComponent(leg.cost)));
  const verified = items.slice(0, 2);
  const estimates = items.slice(2);
  const totals = must(sumPrices({ verified, indicative: [], estimates }));
  assert.equal(totals.verifiedTotalPaise, 18);
  assert.equal(totals.indicativeTotalPaise, null);
  assert.deepEqual(totals.estimatedRangePaise, { minimum: 6, maximum: 11 });
  assert.deepEqual(totals.knownAmount, range(24, 29));
  const reduced = must(sumPrices({ verified: verified.slice(0, 1), indicative: [], estimates }));
  assert.equal(reduced.verifiedTotalPaise, 11);
  assert.deepEqual(reduced.knownAmount, range(17, 22));
  checkRecord(totals);
});

test('R29 incompatible price groups and edited observation links cannot imply verification', () => {
  const estimates = synthetic(range(2, 7)).legs.map(l => must(core.parseComponent(l.cost)));
  assert.deepEqual(sumPrices({ verified: estimates, indicative: [], estimates: [] }),
    { ok: false, error: 'invalid_journey' });
  const prices = synthetic(exact(Number.MAX_SAFE_INTEGER), exact(1)).legs.map(l => must(core.parseComponent(l.cost)));
  assert.deepEqual(sumPrices({ verified: prices, indicative: [], estimates: [] }),
    { ok: false, error: 'paise_overflow' });
  const row = recorded.fares[1];
  assert.ok(row?.observedAt);
  const bad = { ...row, component: { ...row.component, source: 'policy:synthetic_other' } };
  assert.equal(ledger(recorded.journey, [bad], row.observedAt).legs[3]?.ageSeconds, null);
});

test('R29 every public rejection code has an invalid input', () => {
  const results = [
    // @ts-expect-error a JavaScript caller cannot pass an unknown event kind
    resolveTime('other', []),
    // @ts-expect-error negative paise cannot enter a journey
    fareLedger(synthetic(exact(-1))),
    // @ts-expect-error detached inverted range
    fareLedger(synthetic(range(9, 8))),
    // @ts-expect-error detached unsafe amount
    fareLedger(synthetic(exact(Number.MAX_SAFE_INTEGER + 1))),
    fareLedger(syntheticJourney(exact(Number.MAX_SAFE_INTEGER), exact(1)))
  ];
  assert.deepEqual(results.map(result => result.ok ? 'unexpected_success' : result.error).sort(),
    [...evidenceReasons.errors].sort());
});

test('R29 ambiguous reused sources and future observations keep age unknown', () => {
  const raw = synthetic(exact(12), exact(12));
  const journey = must(core.parseJourney({ ...raw, legs: raw.legs.map(l => ({ ...l, cost: raw.legs[0]?.cost })) }));
  const component = journey.legs[0]?.cost;
  assert.ok(component);
  const observedAt = must(core.parseObservation({ epochSeconds: 80 }));
  const link = { component, observedAt, age: null };
  assert.deepEqual(ledger(journey, [link], observedAt).legs.map(l => l.ageSeconds), [null, null]);
  const earlier = must(core.parseObservation({ epochSeconds: 79 }));
  assert.equal(ledger(syntheticJourney(exact(12)), [link], earlier).legs[0]?.ageSeconds, null);
  assert.deepEqual(fareLedger(journey, [], { epochSeconds: 0.5 }), { ok: false, error: 'invalid_journey' });
});

import {
  align, compareInstants, identityKey, parseComponent, parseSeconds, sourceName, subtractSeconds
} from '@doorfare/core';
import type { Journey, Leg, LegId, Paise, PlanResult, Seconds, ServiceInstant } from '@doorfare/core';
import type { AdjustedTransfer } from './conditions.ts';
import type { FareLedger } from './ledger.ts';
import { check } from './score.ts';
import type { Check } from './score.ts';

export function stamp(t: ServiceInstant) {
  return Object.freeze({ day: t.day, seconds: t.seconds.toJSON() });
}

export function boarded(journey: Journey) {
  return journey.legs.filter(l => l.mode !== 'walk' && l.mode !== 'personal_lift');
}

// Core constructs each immutable leg in canonical field order. Its compact lock alone
// does not include arrival or cost. The original committed leg supplies those fields.
export function locks(legs: readonly Leg[], baseline?: Journey,
  selection?: { id: LegId; primary: PlanResult['primary'] }): Check[] {
  const original = baseline?.legs.filter(l => l.lock) ?? [];
  const ids = new Set([...original, ...legs.filter(l => l.lock)].map(l => l.id));
  const count = { lockedCount: ids.size };
  if (!ids.size) return [check('locks_preserved', [], 'pass', 'no_locks', count)];
  return [...ids].map(id => {
    const before = original.find(l => l.id === id), after = legs.find(l => l.id === id);
    if (!baseline) return check('locks_preserved', [id], 'unknown', 'missing_lock_baseline', count);
    const selected = selection?.id === id ? selection.primary : undefined;
    if (!after || selected === null) return check('locks_preserved', [id], 'fail', 'lock_missing', count);
    const a = before?.identity && identityKey(before.identity);
    const b = after.identity && identityKey(after.identity);
    // A what-if can change the selected onward service while the committed journey stays intact.
    const key = selected && identityKey(selected.identity);
    const identityChanged = !a?.ok || !b?.ok || a.value !== b.value
      || (key !== undefined && (!key.ok || key.value !== a.value));
    const differs = (x: unknown, y: unknown) => JSON.stringify(x) !== JSON.stringify(y);
    const departureChanged = differs(before?.departure, after.departure)
      || (selected !== undefined && differs(before?.departure?.value, selected.departure.value));
    const arrivalChanged = differs(before?.arrival, after.arrival)
      || (selected !== undefined && differs(before?.arrival?.value, selected.stop.value));
    const price = selected && parseComponent(selected.fare.component);
    const fareChanged = differs(before?.cost, after.cost)
      || (price !== undefined && (!price.ok || differs(before?.cost, price.value)));
    const same = !identityChanged && !departureChanged && !arrivalChanged && !fareChanged && !differs(before, after);
    return check('locks_preserved', [id], same ? 'pass' : 'fail', same ? 'lock_preserved' : 'lock_changed', {
      ...count, identityChanged, departureChanged, arrivalChanged, fareChanged
    });
  });
}

export function budget(ledger: FareLedger, capPaise: Paise) {
  const facts = { ledger, capPaise };
  const amount = ledger.knownAmount;
  if (ledger.unpricedCount || amount.kind === 'missing')
    return check('budget_cap', ledger.unpricedLegIds, 'unknown', 'missing_fare', facts);
  const ids = ledger.legs.filter(l => l.amount).map(l => l.legId);
  if (amount.kind === 'estimated' && amount.low <= capPaise && capPaise < amount.high)
    return check('budget_cap', ids, 'unknown', 'range_crosses_cap', facts);
  const fits = (amount.kind === 'exact' ? amount.paise : amount.high) <= capPaise;
  return check('budget_cap', ids, fits ? 'pass' : 'fail', fits ? 'within_budget' : 'over_budget', facts);
}

export function deadline(id: LegId, arrival: Leg['arrival'], limit: ServiceInstant) {
  const deadline = stamp(limit);
  if (!arrival) return check('deadline', [id], 'unknown', 'gate_unknown', { gate: null, deadline });
  const fits = compareInstants(arrival.value, limit) <= 0;
  return check('deadline', [id], fits ? 'pass' : 'fail', fits ? 'deadline_met' : 'deadline_missed', {
    gate: stamp(arrival.value), deadline, basis: arrival.evidence.basis,
    source: sourceName(arrival.evidence.source), age: null
  });
}

function duration(leg: Leg) {
  if (!leg.departure || !leg.arrival) return null;
  const axis = align(leg.departure.value, leg.arrival.value);
  const diff = subtractSeconds({ day: axis.day, seconds: axis.right }, axis.left);
  return diff.ok ? diff.value.seconds : null;
}

export function walkLimit(legs: readonly Leg[], rows: readonly AdjustedTransfer[], limit: Seconds) {
  const limitSeconds = limit.toJSON();
  const missing: LegId[] = [];
  let longest: { leg: Leg; value: Seconds; adjusted: boolean } | undefined;
  const above = (a: Seconds, b: Seconds, day: ServiceInstant['day']) =>
    compareInstants({ day, seconds: a }, { day, seconds: b }) > 0;
  for (const [i, leg] of legs.entries()) {
    if (leg.mode !== 'walk') continue;
    const row = rows.find(r => r.original.fromLegId === legs[i-1]?.id && r.original.toLegId === legs[i+1]?.id);
    const adjusted = row?.reason === 'applied';
    let value = duration(leg);
    if (row) {
      const walk = parseSeconds(row.adjustedWalkSeconds);
      value = (adjusted || row.reason === 'no_conditions') && walk.ok ? walk.value : null;
    }
    if (!value || !leg.departure || !leg.arrival) missing.push(leg.id);
    else if (!longest || above(value, longest.value, leg.departure.value.day)) longest = { leg, value, adjusted };
  }
  const day = longest?.leg.departure?.value.day;
  const exceeds = longest && day && above(longest.value, limit, day);
  if (missing.length && !exceeds)
    return check('max_single_walk', missing, 'unknown', 'walk_unknown', { limitSeconds, walkSeconds: null });
  return check('max_single_walk', longest ? [longest.leg.id] : [], exceeds ? 'fail' : 'pass',
    exceeds ? 'walk_too_long' : 'walk_allowed', {
      limitSeconds, walkSeconds: longest?.value.toJSON() ?? null,
      basis: longest?.adjusted ? 'estimated' : longest?.leg.arrival?.evidence.basis ?? 'missing',
      source: longest?.adjusted ? 'assumed' : sourceName(longest?.leg.arrival?.evidence.source ?? ''), age: null
    });
}

import {
  ageAt, journeyTotal, parseComponent, parseJourney, parseObservation, sourceName, sumComponents
} from '@doorfare/core';
import type {
  Amount, Basis, Component, Journey, LegId, Observation, Paise, PlanResult, Result, Total
} from '@doorfare/core';
import type { evidenceReasons } from './reasons.ts';

type ObservationRecord = PlanResult['intercityFare'];
type LedgerError = Exclude<typeof evidenceReasons.errors[number], 'invalid_time_input'>;
type PriceGroups = Readonly<{
  verified: readonly Component[];
  indicative: readonly Component[];
  estimates: readonly Component[];
}>;
type Prices = Readonly<{
  evidenceQuality: 'indicative_only' | 'verified_only' | 'mixed';
  verifiedTotalPaise: Paise | null;
  indicativeTotalPaise: Paise | null;
  estimatedRangePaise: Readonly<{ minimum: Paise; maximum: Paise }> | null;
  knownAmount: Amount;
  basis: Total['basis'];
}>;

function reject(reason: string): Readonly<{ ok: false; error: LedgerError }> {
  const error = reason === 'inverted_range' || reason === 'paise_overflow' || reason === 'paise_unsafe'
    ? reason : 'invalid_journey';
  return Object.freeze({ ok: false, error });
}

// Internal arithmetic over already classified inputs. No public API accepts a verification claim.
export function sumPrices(groups: PriceGroups): Result<Prices, LedgerError> {
  const { verified, indicative, estimates } = groups;
  const combined = sumComponents([...verified, ...indicative, ...estimates]);
  if (!combined.ok) return reject(combined.error);
  const proven = sumComponents(verified), listed = sumComponents(indicative), ranges = sumComponents(estimates);
  if (!proven.ok || !listed.ok || !ranges.ok
    || [...verified, ...indicative].some(c => c.amount.kind !== 'exact')
    || estimates.some(c => c.amount.kind !== 'estimated')) return reject('invalid_journey');
  const range = ranges.value.amount;
  return Object.freeze({ ok: true, value: Object.freeze({
    evidenceQuality: verified.length === 0 ? 'indicative_only'
      : indicative.length || estimates.length ? 'mixed' : 'verified_only',
    verifiedTotalPaise: proven.value.amount.kind === 'exact' ? proven.value.amount.paise : null,
    indicativeTotalPaise: listed.value.amount.kind === 'exact' ? listed.value.amount.paise : null,
    estimatedRangePaise: range.kind === 'estimated' ? Object.freeze({ minimum: range.low, maximum: range.high }) : null,
    knownAmount: combined.value.amount, basis: combined.value.basis
  }) });
}

type LedgerReason = typeof evidenceReasons.ledger[number];
type FareDetails = Readonly<{
  legId: LegId;
  basis: Basis | null;
  source: string | null;
  observedAtEpochSeconds: number | null;
  ageSeconds: string | null;
  reason: LedgerReason;
}>;

export type FareLine = FareDetails & Readonly<
  | { classification: 'not_applicable'; reason: 'walk_no_cost'; amount: null }
  | { classification: 'unpriced'; reason: 'missing_fare'; amount: null }
  | { classification: 'indicative'; reason: 'indicative_exact'; amount: Extract<Amount, { kind: 'exact' }> }
  | { classification: 'estimated_range'; reason: 'estimated_range'; amount: Extract<Amount, { kind: 'estimated' }> }
>;

export type FareLedger = Prices & Readonly<{
  status: 'complete' | 'subtotal_with_unpriced' | 'nothing_priced';
  legs: readonly FareLine[];
  unpricedCount: number;
  unpricedLegIds: readonly LegId[];
}>;

// D42 has no leg identifier. Reuse an observation only for a unique, unchanged component.
function observation(cost: Component, components: readonly Component[], fares: readonly ObservationRecord[]) {
  if (components.filter(c => c.source === cost.source).length !== 1) return null;
  const matches = fares.filter(f => f?.component?.source === cost.source);
  const item = matches[0];
  if (matches.length !== 1 || !item?.observedAt) return null;
  const linked = parseComponent(item.component);
  if (!linked.ok || linked.value.basis !== cost.basis || linked.value.name !== cost.name
    || JSON.stringify(linked.value.amount) !== JSON.stringify(cost.amount)) return null;
  const parsed = parseObservation(item.observedAt);
  return parsed.ok ? parsed.value : null;
}

export function fareLedger(journey: Journey, fares: readonly ObservationRecord[] = [],
  evaluation: Observation | null = null): Result<FareLedger, LedgerError> {
  const checked = journeyTotal(journey);
  if (!checked.ok) {
    // A detached malformed input can fail the brand check before its amount is inspected.
    const detail = checked.error === 'journey_shape' ? parseJourney(journey) : checked;
    return reject(detail.ok ? 'invalid_journey' : detail.error);
  }
  if (!Array.isArray(fares) || (evaluation !== null && !parseObservation(evaluation).ok))
    return reject('invalid_journey');

  const legs: FareLine[] = [], unpriced: LegId[] = [];
  const indicative: Component[] = [], estimates: Component[] = [];
  for (const { id: legId, cost } of journey.legs) {
    // Core validates that only a walk can lack the component itself.
    if (!cost) {
      legs.push(Object.freeze({
        legId, classification: 'not_applicable', reason: 'walk_no_cost', amount: null,
        basis: null, source: null, observedAtEpochSeconds: null, ageSeconds: null
      }));
      continue;
    }
    const { amount, basis, source } = cost;
    const observedAt = observation(cost, checked.value.components, fares);
    const age = ageAt({ basis, source, observedAt }, evaluation);
    const fields = {
      legId, basis, source: sourceName(source),
      observedAtEpochSeconds: observedAt?.epochSeconds ?? null, ageSeconds: age?.toJSON() ?? null
    };
    switch (amount.kind) {
      case 'missing':
        unpriced.push(legId);
        legs.push(Object.freeze({ ...fields, classification: 'unpriced', reason: 'missing_fare', amount: null }));
        break;
      case 'estimated':
        estimates.push(cost);
        legs.push(Object.freeze({ ...fields, classification: 'estimated_range', reason: 'estimated_range', amount }));
        break;
      case 'exact':
        indicative.push(cost);
        legs.push(Object.freeze({ ...fields, classification: 'indicative', reason: 'indicative_exact', amount }));
        break;
    }
  }
  // No approved proof exists in a core journey or D42 record. Never promote an exact price.
  const totals = sumPrices({ verified: [], indicative, estimates });
  if (!totals.ok) return totals;
  const status = checked.value.kind === 'missing' ? 'nothing_priced'
    : checked.value.kind === 'subtotal' ? 'subtotal_with_unpriced' : 'complete';
  return Object.freeze({ ok: true, value: Object.freeze({
    ...totals.value, status, legs: Object.freeze(legs),
    unpricedCount: unpriced.length, unpricedLegIds: Object.freeze(unpriced)
  }) });
}

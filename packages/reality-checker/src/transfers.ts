import {
  addSeconds, align, canTransfer, compareInstants, explainPlan, identityKey, plan, sourceName, subtractSeconds
} from '@doorfare/core';
import type {
  Identity, Journey, Labelled, Leg, LegId, Reading, Result, Sample, Seconds, ServiceInstant
} from '@doorfare/core';

type Time = Labelled<ServiceInstant>;

function label({ evidence }: Labelled<ServiceInstant | Seconds>) {
  return { basis: evidence.basis, source: sourceName(evidence.source), age: null };
}

function instant(time: Time) {
  return Object.freeze({ day: time.value.day, seconds: time.value.seconds.toJSON(), ...label(time) });
}

function duration(time: Reading<Seconds>) {
  return Object.freeze({ seconds: time.value.toJSON(), ...label(time) });
}

type Departure = Readonly<{
  departure: ReturnType<typeof instant>;
  slackSeconds: string;
  feasible: boolean;
}>;

export type TransferRecord = Readonly<{
  id: string;
  fromLegId: LegId;
  toLegId: LegId;
  arrival: ReturnType<typeof instant>;
  walk: ReturnType<typeof duration>;
  allowance: ReturnType<typeof duration>;
  lastMissed: Departure | null;
} & (Departure | { departure: null; slackSeconds: null; feasible: false })>;

function change(from: Leg, to: Leg, arrival: Time, walk: Reading<Seconds>, allowance: Reading<Seconds>) {
  return {
    id: from.id + '>' + to.id, fromLegId: from.id, toLegId: to.id,
    arrival: instant(arrival), walk: duration(walk), allowance: duration(allowance)
  };
}

function departure(arrival: Time, allowance: Reading<Seconds>, out: Time, slackSeconds: string): Departure {
  return Object.freeze({
    departure: instant(out), slackSeconds, feasible: canTransfer(arrival.value, allowance.value, out.value)
  });
}

// Match a recorded pair before overlaying an edit. A hypothetical trip never enters the journey.
function matchesService(leg: Leg, service: Identity) {
  const actual = leg.identity && identityKey(leg.identity);
  const expected = identityKey(service);
  return actual?.ok && expected.ok && actual.value === expected.value;
}

function matches(actual: Time | null, expected: Time): actual is Time {
  return actual !== null && actual.value.day === expected.value.day
    && compareInstants(actual.value, expected.value) === 0
    && actual.evidence.source === expected.evidence.source && actual.evidence.basis === expected.evidence.basis;
}

function matchesWalk(walk: Leg | undefined, start: Time, length: Reading<Seconds>) {
  return walk?.mode === 'walk' && matches(walk.departure, start)
    && matches(walk.arrival, { value: addSeconds(start.value, length.value), evidence: length.evidence });
}

const mismatch = Object.freeze({ ok: false, error: 'journey_mismatch' } as const);
type PlanningError = Extract<ReturnType<typeof plan>, { ok: false }>['error'];
type Records = Result<readonly TransferRecord[], PlanningError | 'journey_mismatch'>;

// The journey holds the recorded legs. Only the matching sample supplies transfer policy.
export function transferRecords(journey: Journey | { readonly legs: readonly [] },
  sample: Sample, edit: unknown = null): Records {
  const rows: TransferRecord[] = [];
  const boarded = journey.legs.flatMap((leg, index) =>
    leg.mode === 'walk' || leg.mode === 'personal_lift' ? [] : [{ leg, index }]);
  if (boarded.length < 2) return Object.freeze({ ok: true, value: Object.freeze(rows) });

  const baseline = plan(sample);
  if (!baseline.ok) return baseline;
  const base = baseline.value;
  const { first, intercityDeparture } = base;
  for (const [i, { leg: from, index }] of boarded.entries()) {
    const next = boarded[i + 1];
    if (!next) break;
    if (next.index !== index + 2) return mismatch;
    const to = next.leg, walk = journey.legs[index + 1];
    if (from.mode === 'metro' && to.mode === 'intercity_bus') {
      if (!matchesService(from, sample.metro.identity) || !matchesService(to, sample.intercity.identity)
        || !matches(from.arrival, first.metroArrival) || !matches(to.departure, intercityDeparture)
        || !matchesWalk(walk, from.arrival, first.postWalk)) return mismatch;
      // The terminal reading already includes the walk. The reporting cutoff remains unknown.
      const axis = align(first.terminal.value, to.departure.value);
      const slack = subtractSeconds({ day: axis.day, seconds: axis.right }, axis.left);
      if (!slack.ok) return slack;
      rows.push(Object.freeze({
        ...change(from, to, from.arrival, first.postWalk, first.postWalk),
        ...departure(from.arrival, first.postWalk, to.departure, slack.value.seconds.toJSON()),
        lastMissed: null
      }));
    } else if (from.mode === 'intercity_bus' && to.mode === 'local_bus') {
      if (!base.arrival.planning || !base.primary
        || !matchesService(from, sample.intercity.identity) || !matchesService(to, base.primary.identity)
        || !matches(from.arrival, base.arrival.planning)
        || !matches(to.departure, base.primary.departure) || !matchesWalk(walk, from.arrival, base.transferWalk))
        return mismatch;
      const calculation = edit === null ? baseline : plan(sample, edit);
      if (!calculation.ok) return calculation;
      const view = calculation.value;
      const { arrival, primary, missed, allowance } = explainPlan(sample, view).connection.facts;
      if (!arrival || (primary && !primary.slack)) return mismatch;
      const lastMissed = missed
        ? departure(arrival, allowance, missed.departure, '-' + missed.shortBy.value.toJSON()) : null;
      const selected = primary?.slack
        ? departure(arrival, allowance, primary.departure, primary.slack.toJSON())
        : { departure: null, slackSeconds: null, feasible: false } as const;
      rows.push(Object.freeze({
        ...change(from, to, arrival, view.transferWalk, allowance), ...selected, lastMissed
      }));
    } else return mismatch;
  }
  return Object.freeze({ ok: true, value: Object.freeze(rows) });
}

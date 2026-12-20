import {
  ageAt, align, compareInstants, parseLabelled, parseObservation, parseSeconds, parseService,
  resolveArrival, sourceName, subtractSeconds
} from '@doorfare/core';
import type { Basis, Day, Labelled, Observation, Result, Sample, Seconds, ServiceInstant } from '@doorfare/core';
import { evidenceReasons } from './reasons.ts';

type Event = 'arrival' | 'departure';
export type TimeReading = Labelled<ServiceInstant> & Readonly<{ age: Seconds | null }>;
type Instant = Readonly<{ day: Day; seconds: string }>;
type ReportedReading = Instant & Readonly<{
  source: string | null;
  basis: Basis;
  observedAtEpochSeconds: number | null;
  ageSeconds: string | null;
  ageStatus: 'known' | 'unknown' | 'stale';
  used: boolean;
}>;

export type TimeResolution = Readonly<{
  event: Event;
  bound: Instant | null;
  reason: typeof evidenceReasons.time[number];
  disagreementSeconds: string | null;
  readings: readonly ReportedReading[];
}>;

type Resolution = Result<TimeResolution, 'invalid_time_input'>;
const invalid = Object.freeze({ ok: false, error: 'invalid_time_input' } as const);

function checkedSeconds(value: Seconds) {
  if (typeof value?.toJSON !== 'function') return null;
  const parsed = parseSeconds(value.toJSON());
  return parsed.ok ? parsed.value : null;
}

function instant(value: ServiceInstant) {
  return Object.freeze({ day: value.day, seconds: value.seconds.toJSON() });
}

function prepare(input: TimeReading, maximum: Seconds | null) {
  const age = input?.age === null ? null : checkedSeconds(input?.age);
  const seconds = checkedSeconds(input?.value?.seconds);
  if (!seconds || (age === null && input.age !== null)) return null;
  const parsed = parseLabelled({
    value: { day: input.value.day, seconds: seconds.toJSON() }, evidence: input.evidence
  }, parseService);
  if (!parsed.ok || parsed.value.evidence.source === 'scenario:edit') return null;
  const { value, evidence } = parsed.value;
  const { day } = value;
  // Compare durations on the same core axis. The native day cancels out.
  const stale = age !== null && maximum !== null
    && compareInstants({ day, seconds: age }, { day, seconds: maximum }) > 0;
  const row: ReportedReading = Object.freeze({
    ...instant(value), source: sourceName(evidence.source), basis: evidence.basis,
    observedAtEpochSeconds: evidence.observedAt?.epochSeconds ?? null,
    ageSeconds: age?.toJSON() ?? null,
    ageStatus: age === null ? 'unknown' : stale ? 'stale' : 'known',
    used: !stale
  });
  return { value, row, source: evidence.source, tie: JSON.stringify(row) };
}

// The caller groups comparable readings for one event. Never let a scenario vote as evidence.
export function resolveTime(event: Event, readings: readonly TimeReading[],
  maximumAge: Seconds | null = null): Resolution {
  if ((event !== 'arrival' && event !== 'departure') || !Array.isArray(readings)) return invalid;
  const limit = maximumAge === null ? null : checkedSeconds(maximumAge);
  if (maximumAge !== null && !limit) return invalid;
  const entries = [];
  for (const input of readings) {
    const entry = prepare(input, limit);
    if (!entry) return invalid;
    entries.push(entry);
  }
  // A deterministic tie break preserves the original service day even for equivalent instants.
  entries.sort((a, b) => compareInstants(a.value, b.value)
    || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0));
  const all = Object.freeze(entries.map(e => e.row));
  const used = entries.filter(e => e.row.used);
  const first = used[0], last = used.at(-1);
  if (!first || !last) return Object.freeze({ ok: true, value: Object.freeze({
    event, bound: null, reason: 'no_evidence', disagreementSeconds: null, readings: all
  }) });

  const axis = align(first.value, last.value);
  const gap = subtractSeconds({ day: axis.day, seconds: axis.right }, axis.left);
  if (!gap.ok) return invalid;
  const reason = compareInstants(first.value, last.value) !== 0 ? 'disagreement_conservative_bound'
    : used.every(e => e.source === first.source) ? 'single_source' : 'sources_agree';
  return Object.freeze({ ok: true, value: Object.freeze({
    event, bound: instant(event === 'arrival' ? last.value : first.value),
    reason, disagreementSeconds: gap.value.seconds.toJSON(), readings: all
  }) });
}

export function resolveRecordedArrival(sample: Sample, evaluation: Observation | null = null,
  maximumAge: Seconds | null = null): Resolution {
  const recorded = resolveArrival(sample);
  if (!recorded.ok || (evaluation !== null && !parseObservation(evaluation).ok)) return invalid;
  const { listing, timetable } = recorded.value;
  const inputs = [listing, timetable].flatMap(r => r ? [{ ...r, age: ageAt(r.evidence, evaluation) }] : []);
  return resolveTime('arrival', inputs, maximumAge);
}

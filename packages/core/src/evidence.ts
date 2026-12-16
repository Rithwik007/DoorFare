import { amountKind, parseSource } from './basis.ts';
import type { Basis, SourceError } from './basis.ts';
import type { Amount } from './money.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { compareSeconds, elapsedBetween } from './seconds.ts';
import type { Seconds } from './seconds.ts';
import { parseObservation } from './time.ts';
import type { Observation, ServiceInstant } from './time.ts';

export type EvidenceError = SourceError | 'evidence_shape' | 'scenario_time'
  | 'observation_shape' | 'epoch_integer' | 'label_shape' | 'label_basis';
export type Evidence = Readonly<{ basis: Basis; source: string; observedAt: Observation | null }>;
type Age = Seconds | null;
type SourceAge = Readonly<{ source: string; age: Age }>;
type Value = ServiceInstant | Seconds | Amount;
export type Labelled<T extends Value> = Readonly<{ value: T; evidence: Evidence }>;

const descriptions: Readonly<Record<Basis, string>> = Object.freeze({
  scheduled: 'Time from a timetable.',
  published: 'Amount from a published fare reference.',
  observed: 'Recorded at the source, with no guarantee it is still current.',
  estimated: 'Calculated estimate or what-if assumption.',
  missing: 'No value is available from the source.'
});

export function describeBasis(basis: Basis): string {
  return descriptions[basis];
}

export function parseEvidence(input: unknown): Result<Evidence, EvidenceError> {
  if (!hasFields(input, 'basis', 'source', 'observedAt')) return fail('evidence_shape');
  const ref = parseSource(input.basis, input.source);
  if (!ref.ok) return ref;
  if (input.observedAt === null) return ok(Object.freeze({ ...ref.value, observedAt: null }));
  if (ref.value.source === 'scenario:edit') return fail('scenario_time');
  const moment = parseObservation(input.observedAt);
  return moment.ok ? ok(Object.freeze({ ...ref.value, observedAt: moment.value })) : moment;
}

export function ageAt(record: Evidence, evaluation: Observation | null): Age {
  if (record.observedAt === null || evaluation === null) return null;
  return elapsedBetween(record.observedAt.epochSeconds, evaluation.epochSeconds);
}

export function combineAges(records: readonly Evidence[], evaluation: Observation | null) {
  const sources: SourceAge[] = [];
  let oldest: Age = null;
  let complete = true;
  for (const record of records) {
    const age = ageAt(record, evaluation);
    sources.push(Object.freeze({ source: record.source, age }));
    if (age === null) complete = false;
    else if (oldest === null || compareSeconds(age, oldest) > 0) oldest = age;
  }
  return Object.freeze({ sources: Object.freeze(sources), oldest: complete ? oldest : null });
}

// Supply a core parser for the immutable value. Preserve its specific validation errors.
export function parseLabelled<T extends Value, E extends string>(
  input: unknown, decode: (raw: unknown) => Result<T, E>
): Result<Labelled<T>, E | EvidenceError> {
  if (!hasFields(input, 'value', 'evidence')) return fail('label_shape');
  const evidence = parseEvidence(input.evidence);
  if (!evidence.ok) return evidence;
  const parsed = decode(input.value);
  if (!parsed.ok) return parsed;
  const basis = evidence.value.basis;
  const value = parsed.value;
  if ('kind' in value ? value.kind !== amountKind(basis) : basis === 'missing') return fail('label_basis');
  return ok(Object.freeze({ value, evidence: evidence.value }));
}

export function describeLabel(labelled: Labelled<Value>, evaluation: Observation | null) {
  const { evidence } = labelled;
  const { basis, source } = evidence;
  return Object.freeze({ basis, source, age: ageAt(evidence, evaluation), description: describeBasis(basis) });
}

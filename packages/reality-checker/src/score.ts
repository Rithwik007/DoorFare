import type { Basis, LegId, Paise } from '@doorfare/core';
import type { AdjustmentReason } from './rules.ts';
import type { FareLedger } from './ledger.ts';
import type { TimeResolution } from './time-evidence.ts';

export const defaultRequired = Object.freeze([
  'transfers_feasible', 'locks_preserved', 'time_evidence', 'terminal_cutoff'
] as const);
export const constraintNames = Object.freeze([
  ...defaultRequired, 'deadline', 'budget_cap', 'max_changes', 'max_single_walk'
] as const);
export const feasibilityVerdicts = Object.freeze([
  'blocked', 'needs_evidence', 'admissible_with_advisories', 'admissible', 'no_checks'
] as const);
export const feasibilityReasons = Object.freeze([
  'transfer_holds', 'transfer_missed', 'missing_continuation', 'no_evidence',
  'unsupported_condition', 'duplicate_condition', 'out_of_range', 'lowers_allowance',
  'no_locks', 'lock_preserved', 'lock_changed', 'lock_missing', 'missing_lock_baseline',
  'time_supported', 'disagreement_conservative_bound',
  'acknowledged_unknown', 'cutoff_unknown', 'cutoff_met', 'cutoff_missed',
  'gate_unknown', 'deadline_met', 'deadline_missed',
  'missing_fare', 'range_crosses_cap', 'within_budget', 'over_budget',
  'changes_allowed', 'too_many_changes', 'walk_unknown', 'walk_allowed', 'walk_too_long'
] as const);

// Decision 0018. These are accepted, assumed policy ceilings, never probabilities.
export const scoreBands = Object.freeze({
  label: 'assumed', blocked: 25, needsEvidence: 60, advisories: 90, high: 80
} as const);

export type Constraint = typeof constraintNames[number];
export type Verdict = typeof feasibilityVerdicts[number];
export type CheckReason = typeof feasibilityReasons[number];
type Instant = NonNullable<TimeResolution['bound']>;
type Facts = Readonly<{
  arrival?: TimeResolution; departure?: TimeResolution;
  usedArrival?: Instant | null; usedDeparture?: Instant | null; scenario?: boolean;
  slackSeconds?: string | null; walkSeconds?: string | null; originalAllowanceSeconds?: string;
  allowanceSeconds?: string; deltaSeconds?: string; adjustment?: AdjustmentReason;
  basis?: Basis; source?: string | null; age?: null;
  lockedCount?: number; identityChanged?: boolean; departureChanged?: boolean;
  arrivalChanged?: boolean; fareChanged?: boolean;
  cutoff?: Instant | null; ready?: Instant | null; gate?: Instant | null; deadline?: Instant;
  ledger?: FareLedger; capPaise?: Paise; changeCount?: number; maxChanges?: number;
  limitSeconds?: string;
}>;

export type Check = Readonly<{
  id: string; constraint: Constraint; status: 'pass' | 'fail' | 'unknown';
  severity: 'hard' | 'required' | 'advisory'; reason: CheckReason;
  legIds: readonly LegId[]; facts: Facts; advisory: boolean;
}>;

export function check(constraint: Constraint, legIds: readonly LegId[], status: Check['status'],
  reason: CheckReason, facts: Facts, severity: Check['severity'] = 'hard'): Check {
  const global = constraint === 'max_changes' || constraint === 'max_single_walk' || constraint === 'budget_cap';
  const id = global || !legIds.length ? constraint : constraint + '/' + legIds.join('>');
  return Object.freeze({
    id, constraint, status, severity, reason, legIds: Object.freeze([...legIds]), facts: Object.freeze(facts),
    advisory: reason === 'disagreement_conservative_bound' || (severity === 'advisory' && status !== 'pass')
  });
}

export function summarise(candidateId: string, input: readonly Check[]) {
  const checks = Object.freeze([...input].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const run = checks.length;
  const passed = checks.filter(c => c.status === 'pass').length;
  const failed = checks.filter(c => c.status === 'fail');
  const unknown = checks.filter(c => c.status === 'unknown');
  const required = (c: Check) => c.severity !== 'advisory';
  const blocking = Object.freeze(failed.filter(required).map(c => c.id));
  const acknowledgedUnknowns = Object.freeze(unknown.filter(c => c.reason === 'acknowledged_unknown').map(c => c.id));
  const missingEvidence = Object.freeze(unknown.filter(c => required(c) && c.reason !== 'acknowledged_unknown')
    .map(c => c.id));
  const verdict: Verdict = !run ? 'no_checks'
    : failed.some(c => c.severity === 'hard') ? 'blocked'
    : blocking.length || missingEvidence.length ? 'needs_evidence'
    : checks.some(c => c.advisory) ? 'admissible_with_advisories' : 'admissible';
  const ceiling = verdict === 'blocked' ? scoreBands.blocked
    : verdict === 'needs_evidence' ? scoreBands.needsEvidence
    : verdict === 'admissible_with_advisories' ? scoreBands.advisories : 100;
  const score = run ? Math.min(ceiling, Number(100n * BigInt(passed) / BigInt(run))) : 0;
  return Object.freeze({
    candidateId, verdict, score, counts: Object.freeze({ run, passed, failed: failed.length, unknown: unknown.length }),
    checks, blocking, missingEvidence, acknowledgedUnknowns
  });
}

export type Screening = ReturnType<typeof summarise>;

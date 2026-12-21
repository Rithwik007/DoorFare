import {
  addSeconds, compareInstants, journeyTotal, parsePaise, parseSeconds, parseService, seconds, sourceName
} from '@doorfare/core';
import type { Journey, Leg, PlanResult, Result, ServiceInstant } from '@doorfare/core';
import { adjustTransfers, margin } from './conditions.ts';
import type { AdjustedTransfer } from './conditions.ts';
import { boarded, budget, deadline, locks, stamp, walkLimit } from './constraints.ts';
import { fareLedger } from './ledger.ts';
import { assumedTransferRules } from './rules.ts';
import type { TransferRules } from './rules.ts';
import { check, constraintNames, defaultRequired, summarise } from './score.ts';
import type { Check, Constraint, Screening } from './score.ts';
import { resolveTime } from './time-evidence.ts';
import type { TimeReading } from './time-evidence.ts';
import type { TransferRecord } from './transfers.ts';

type Readings = Readonly<{ arrival?: readonly TimeReading[]; departure?: readonly TimeReading[] }>;
export type ScreenCandidate = Readonly<{
  id: string;
  journey: Journey | null;
  acknowledgements?: readonly Readonly<{ journeyId: Journey['id']; checkId: string }>[];
  transfers: readonly TransferRecord[];
  view?: PlanResult;
  readings?: Readonly<Record<string, Readings>>;
  fares?: readonly PlanResult['intercityFare'][];
}>;
export type ScreeningPolicy = Readonly<{
  required?: readonly Constraint[];
  lockBaseline?: Journey;
  conditions?: readonly unknown[];
  rules?: TransferRules;
  terminalCutoff?: ServiceInstant | null;
  deadline?: ServiceInstant;
  budgetCapPaise?: number;
  maxChanges?: number;
  maxSingleWalkSeconds?: number;
}>;

function severity(name: Constraint, policy: ScreeningPolicy) {
  const required: readonly Constraint[] = policy.required ?? defaultRequired;
  return required.includes(name) ? 'required' : 'advisory';
}

function readings(time: Leg['arrival']): TimeReading[] {
  return time ? [{ ...time, age: null }] : [];
}

function cutoffCheck(id: Leg['id'], ready: ServiceInstant | null, policy: ScreeningPolicy) {
  const cutoff = policy.terminalCutoff;
  const onTime = ready && cutoff && compareInstants(ready, cutoff) <= 0;
  return check('terminal_cutoff', [id], onTime == null ? 'unknown' : onTime ? 'pass' : 'fail',
    !cutoff ? 'cutoff_unknown' : !ready ? 'no_evidence' : onTime ? 'cutoff_met' : 'cutoff_missed',
    { cutoff: cutoff ? stamp(cutoff) : null, ready: ready && stamp(ready) }, severity('terminal_cutoff', policy));
}

function transferChecks(candidate: ScreenCandidate, policy: ScreeningPolicy, from: Leg, to: Leg,
  row: AdjustedTransfer): Check[] | null {
  const original = row.original, ids = [from.id, to.id];
  const view = from.mode === 'intercity_bus' && to.mode === 'local_bus' ? candidate.view : undefined;
  const scenario = view?.arrival.mode === 'scenario';
  if (scenario !== (original.arrival.source === sourceName('scenario:edit'))) return null;
  if (view) {
    const incoming = view.arrival.planning?.value, outgoing = view.primary?.departure.value;
    if (incoming?.day !== original.arrival.day || incoming.seconds.toJSON() !== original.arrival.seconds
      || outgoing?.day !== original.departure?.day
      || outgoing?.seconds.toJSON() !== original.departure?.seconds) return null;
  }
  const supplied = candidate.readings?.[original.id];
  const arrival = resolveTime('arrival', supplied?.arrival ?? (view
    ? [view.arrival.listing, view.arrival.timetable].flatMap(t => t ? [t] : []) : readings(from.arrival)));
  const departure = resolveTime('departure', !original.departure ? [] :
    supplied?.departure ?? readings(view ? view.primary?.departure ?? null : to.departure));
  if (!arrival.ok || !departure.ok) return null;
  const a = arrival.value, d = departure.value;
  const supported = a.bound && d.bound;
  const disagreement = [a,d].some(r => r.reason === 'disagreement_conservative_bound');
  const evidence = check('time_evidence', ids, supported ? 'pass' : 'unknown',
    !supported ? 'no_evidence' : disagreement ? 'disagreement_conservative_bound' : 'time_supported',
    { arrival: a, departure: d }, severity('time_evidence', policy));

  // The explicit replay replaces the calculation input only. It never votes as an evidence reading.
  const usedArrival = scenario && a.bound && view.arrival.planning ? stamp(view.arrival.planning.value) : a.bound;
  const start = usedArrival && parseService(usedArrival);
  const allowance = parseSeconds(row.adjustedAllowanceSeconds);
  if (!allowance.ok || (start && !start.ok)) return null;
  const rejected = row.reason !== 'applied' && row.reason !== 'no_conditions' ? row.reason : null;
  const ready = start && !rejected ? addSeconds(start.value, allowance.value) : null;
  const timing = start && d.bound && original.departure && !rejected
    ? margin(start.value, allowance.value, { ...original.departure, ...d.bound }) : null;
  const status = !original.departure ? 'fail' : !timing ? 'unknown' : timing.feasible ? 'pass' : 'fail';
  const result = check('transfers_feasible', ids, status, !original.departure ? 'missing_continuation'
    : rejected ?? (!timing ? 'no_evidence' : timing.feasible ? 'transfer_holds' : 'transfer_missed'), {
    usedArrival, usedDeparture: d.bound, scenario, slackSeconds: timing?.adjustedSlackSeconds ?? null,
    originalAllowanceSeconds: original.allowance.seconds, allowanceSeconds: row.adjustedAllowanceSeconds,
    deltaSeconds: row.deltaSeconds, walkSeconds: row.adjustedWalkSeconds, adjustment: row.reason,
    basis: row.evidence?.basis ?? original.allowance.basis, source: row.evidence?.source ?? original.allowance.source,
    age: null
  });
  const checks = [result, evidence];
  if (to.mode === 'intercity_bus') checks.push(cutoffCheck(to.id, ready, policy));
  return checks;
}

function validInstant(value: ServiceInstant) {
  return typeof value?.seconds?.toJSON === 'function' && parseService(stamp(value)).ok;
}

function screen(candidate: ScreenCandidate, policy: ScreeningPolicy): Check[] | null {
  const { journey, transfers, view } = candidate;
  if (!Array.isArray(transfers)) return null;
  if (journey === null) {
    const missing = policy.lockBaseline?.legs.some(l => l.lock) ? locks([], policy.lockBaseline) : [];
    return transfers.length ? null : missing;
  }
  if (!journeyTotal(journey).ok) return null;
  const rides = boarded(journey);
  const changeCount = Math.max(0, rides.length - 1);
  if (transfers.length !== changeCount) return null;
  const rows = adjustTransfers(transfers, policy.conditions ?? [], policy.rules ?? assumedTransferRules);
  if (!rows.ok) return null;
  if (candidate.readings && Object.keys(candidate.readings).some(id => !transfers.some(t => t.id === id)))
    return null;
  const onward = rides.find((leg, i) => leg.mode === 'local_bus' && rides[i-1]?.mode === 'intercity_bus');
  const selection = view?.arrival.mode === 'scenario' && onward ? { id: onward.id, primary: view.primary } : undefined;
  const checks = locks(journey.legs, policy.lockBaseline, selection);
  const first = rides[0];
  if (first?.mode === 'intercity_bus') checks.push(cutoffCheck(first.id, null, policy));
  for (const [i, row] of rows.value.entries()) {
    const from = rides[i], to = rides[i+1];
    if (!from || !to || row.original.fromLegId !== from.id || row.original.toLegId !== to.id
      || row.original.id !== from.id + '>' + to.id) return null;
    const pair = transferChecks(candidate, policy, from, to, row);
    if (!pair) return null;
    checks.push(...pair);
  }

  const end = journey.legs.at(-1);
  if (policy.deadline !== undefined && end) {
    const gate = view?.arrival.mode === 'scenario' ? view.primary?.gate ?? null : end.arrival;
    checks.push(deadline(end.id, gate, policy.deadline));
  }
  if (policy.budgetCapPaise !== undefined) {
    const cap = parsePaise(policy.budgetCapPaise), ledger = fareLedger(journey, candidate.fares);
    if (!cap.ok || !ledger.ok) return null;
    checks.push(budget(ledger.value, cap.value));
  }
  const { maxChanges, maxSingleWalkSeconds } = policy;
  if (maxChanges !== undefined) {
    if (!Number.isSafeInteger(maxChanges) || maxChanges < 0 || Object.is(maxChanges, -0)) return null;
    const fits = changeCount <= maxChanges;
    checks.push(check('max_changes', rides.map(l => l.id), fits ? 'pass' : 'fail',
      fits ? 'changes_allowed' : 'too_many_changes', { changeCount, maxChanges }));
  }
  if (maxSingleWalkSeconds !== undefined) {
    const limit = seconds(maxSingleWalkSeconds);
    if (!limit.ok) return null;
    checks.push(walkLimit(journey.legs, rows.value, limit.value));
  }
  return checks;
}

type ScreeningError = 'invalid_screening_input' | 'acknowledgement_wrong_journey'
  | 'acknowledgement_check_not_run' | 'acknowledgement_not_unknown'
  | 'acknowledgement_not_required' | 'acknowledgement_duplicate';

// Operate only on this candidate's freshly computed checks. Never persist a traveller decision.
function acknowledge(candidate: ScreenCandidate, checks: Check[]): ScreeningError | null {
  if (candidate.acknowledgements === undefined) return null;
  if (!Array.isArray(candidate.acknowledgements)) return 'invalid_screening_input';
  const seen = new Set<string>();
  for (const item of candidate.acknowledgements) {
    if (!candidate.journey || item?.journeyId !== candidate.journey.id) return 'acknowledgement_wrong_journey';
    const index = checks.findIndex(c => c.id === item.checkId);
    const original = checks[index];
    if (!original) return 'acknowledgement_check_not_run';
    if (seen.has(original.id)) return 'acknowledgement_duplicate';
    if (original.status !== 'unknown') return 'acknowledgement_not_unknown';
    if (original.severity !== 'required') return 'acknowledgement_not_required';
    seen.add(original.id);
    checks[index] = Object.freeze({ ...original, reason: 'acknowledged_unknown', advisory: true });
  }
  return null;
}

// Local typed inputs. The planner and Task 9 supply the selection before screening starts.
export function screenCandidates(candidates: readonly ScreenCandidate[], policy: ScreeningPolicy = {}):
  Result<readonly Screening[], ScreeningError> {
  const invalid = Object.freeze({ ok: false, error: 'invalid_screening_input' } as const);
  if (!Array.isArray(candidates) || (policy.lockBaseline !== undefined && !journeyTotal(policy.lockBaseline).ok)
    || (policy.required !== undefined && (!Array.isArray(policy.required)
      || !policy.required.every(name => constraintNames.includes(name))))
    || (policy.conditions !== undefined && !Array.isArray(policy.conditions))
    || (policy.deadline !== undefined && !validInstant(policy.deadline))
    || (policy.terminalCutoff != null && !validInstant(policy.terminalCutoff))) return invalid;
  const output: Screening[] = [];
  const ids = new Set<string>();
  for (const candidate of candidates) {
    if (typeof candidate?.id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(candidate.id)
      || ids.has(candidate.id)) return invalid;
    ids.add(candidate.id);
    const checks = screen(candidate, policy);
    if (!checks) return invalid;
    const error = acknowledge(candidate, checks);
    if (error) return Object.freeze({ ok: false, error });
    output.push(summarise(candidate.id, checks));
  }
  return Object.freeze({ ok: true, value: Object.freeze(output) });
}

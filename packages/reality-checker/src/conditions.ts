import {
  addSeconds, align, canTransfer, parseSeconds, parseService, roundWalk, seconds, subtractSeconds
} from '@doorfare/core';
import type { Basis, Result, Seconds, ServiceInstant } from '@doorfare/core';
import type { TransferRecord } from './transfers.ts';
import { resolveRules } from './rules.ts';
import type { AdjustmentReason, ResolvedRule, TransferRules } from './rules.ts';

type Change = Readonly<ResolvedRule & { deltaSeconds: string }>;
export type AdjustedTransfer = Readonly<{
  original: TransferRecord;
  reason: AdjustmentReason;
  changes: readonly Change[];
  adjustedWalkSeconds: string;
  adjustedAllowanceSeconds: string;
  deltaSeconds: string;
  adjustedSlackSeconds: string | null;
  feasible: boolean;
  reportingCutoff: 'unknown';
  evidence: Readonly<{ basis: Extract<Basis, 'estimated'>; source: 'assumed'; version: number; age: null }> | null;
}>;

function unchanged(original: TransferRecord, reason: AdjustmentReason, entries: ResolvedRule[]): AdjustedTransfer {
  return Object.freeze({
    original, reason, changes: Object.freeze(entries.map(e => Object.freeze({ ...e, deltaSeconds: '0' }))),
    adjustedWalkSeconds: original.walk.seconds, adjustedAllowanceSeconds: original.allowance.seconds,
    deltaSeconds: '0', adjustedSlackSeconds: original.slackSeconds, feasible: original.feasible,
    reportingCutoff: 'unknown', evidence: null
  });
}

export function margin(arrival: ServiceInstant, allowance: Seconds, out: TransferRecord['departure']) {
  if (!out) return { adjustedSlackSeconds: null, feasible: false };
  const departure = parseService({ day: out.day, seconds: out.seconds });
  if (!departure.ok) return null;
  const feasible = canTransfer(arrival, allowance, departure.value);
  const axis = align(addSeconds(arrival, allowance), departure.value);
  const gap = subtractSeconds({ day: axis.day, seconds: feasible ? axis.right : axis.left },
    feasible ? axis.left : axis.right);
  return gap.ok ? { adjustedSlackSeconds: (feasible ? '' : '-') + gap.value.seconds.toJSON(), feasible } : null;
}

function adjust(original: TransferRecord, entries: ResolvedRule[], rules: TransferRules): AdjustedTransfer | null {
  const { day, seconds: count } = original.arrival;
  const arrival = parseService({ day, seconds: count });
  const walk = parseSeconds(original.walk.seconds), allowance = parseSeconds(original.allowance.seconds);
  if (!arrival.ok || !walk.ok || !allowance.ok) return null;
  const base = subtractSeconds({ day, seconds: allowance.value }, walk.value);
  if (!base.ok) return null;

  const capN = BigInt(rules.maxWalkMultiplier[0]), capD = BigInt(rules.maxWalkMultiplier[1]);
  const changes: Change[] = [];
  let n = 1n, d = 1n, extra = 0;
  let adjustedWalk = walk.value, adjusted = allowance.value;
  for (const rule of entries) {
    if (!rule.multiplier || rule.bufferSeconds === null) return null;
    n *= BigInt(rule.multiplier[0]);
    d *= BigInt(rule.multiplier[1]);
    if (n * capD > d * capN) [n, d] = [capN, capD];
    extra = Math.min(rules.maxAddedBufferSeconds, extra + rule.bufferSeconds);

    // Always scale the original walk. Exact ceiling before conversion avoids losing a tiny remainder.
    const scaled = roundWalk(Number((BigInt(original.walk.seconds) * n + d - 1n) / d));
    const added = seconds(extra);
    if (!scaled.ok || !added.ok) return null;
    adjustedWalk = scaled.value;
    const next = addSeconds(addSeconds(base.value, added.value), adjustedWalk);
    const increase = subtractSeconds(next, adjusted);
    if (!increase.ok) return null;
    changes.push(Object.freeze({ ...rule, deltaSeconds: increase.value.seconds.toJSON() }));
    adjusted = next.seconds;
  }
  const delta = subtractSeconds({ day, seconds: adjusted }, allowance.value);
  const timing = margin(arrival.value, adjusted, original.departure);
  if (!delta.ok || !timing) return null;
  return Object.freeze({
    original, reason: 'applied', changes: Object.freeze(changes),
    adjustedWalkSeconds: adjustedWalk.toJSON(), adjustedAllowanceSeconds: adjusted.toJSON(),
    deltaSeconds: delta.value.seconds.toJSON(), ...timing, reportingCutoff: 'unknown',
    evidence: Object.freeze({ basis: 'estimated', source: rules.label, version: rules.version, age: null })
  });
}

// The frozen ordered records come from transferRecords. A rejected set never applies a subset.
export function adjustTransfers(records: readonly TransferRecord[], inputs: readonly unknown[], rules: TransferRules):
  Result<readonly AdjustedTransfer[], 'invalid_transfer'> {
  const { reason, entries } = resolveRules(inputs, rules);
  const rows: AdjustedTransfer[] = [];
  for (const original of records) {
    const row = reason === 'applied' ? adjust(original, entries, rules) : unchanged(original, reason, entries);
    if (!row) return Object.freeze({ ok: false, error: 'invalid_transfer' });
    rows.push(row);
  }
  return Object.freeze({ ok: true, value: Object.freeze(rows) });
}

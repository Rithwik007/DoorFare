import {
  addSeconds, canTransfer, checkCalendar, compareInstants, parseSeconds, parseService, plan, seconds, sourceName
} from '@doorfare/core';
import type { Journey, Onward, PlanResult, Result, Sample, Seconds, ServiceInstant } from '@doorfare/core';
import { adjustTransfers, margin } from './conditions.ts';
import { stamp } from './constraints.ts';
import { assumedTransferRules } from './rules.ts';
import type { AdjustmentReason, TransferRules } from './rules.ts';
import { transferRecords } from './transfers.ts';
import type { TransferRecord } from './transfers.ts';

export const defaultDelayOffsets = Object.freeze([1, 300, 900, 1800] as const);
export const defaultFragility = Object.freeze({ label: 'assumed', seconds: 300 } as const);
export const delayKinds = Object.freeze(['holds', 'breaks'] as const);
export const continuationCodes = Object.freeze(['not_needed', 'found', 'missing_continuation'] as const);

export type DelayOptions = Readonly<{
  fragilityThresholdSeconds: number;
  offsets?: readonly number[];
  edit?: string | null;
  conditions?: readonly unknown[];
  rules?: TransferRules;
}>;
export type DelayError = Extract<ReturnType<typeof transferRecords>, { ok: false }>['error']
  | Exclude<AdjustmentReason, 'applied' | 'no_conditions'>
  | 'invalid_threshold' | 'offset_not_integer' | 'offset_not_positive' | 'duplicate_offset' | 'invalid_transfer';

type Offset = { delaySeconds: number; duration: Seconds };
type Context = {
  view: PlanResult; options: readonly Onward[]; threshold: Seconds; offsets: Offset[];
  zero: Seconds; one: Seconds;
};

// Only the retained local buses can replace a missed departure. Keep row numbers local to this sample.
function eligible(options: readonly Onward[], arrival: ServiceInstant, allowance: Seconds) {
  return options.flatMap((row, index) =>
    checkCalendar(row.day, row.mask).ok && canTransfer(arrival, allowance, row.departure)
      ? [{ row, optionId: index + 1 }] : [])
    .sort((a, b) => compareInstants(a.row.departure, b.row.departure));
}

function identify({ row, optionId }: { row: Onward; optionId: number }) {
  const departure = Object.freeze({ ...stamp(row.departure), basis: 'scheduled' as const,
    source: sourceName(row.identity.reference), age: null });
  return Object.freeze({ optionId, route: row.route, departure });
}

function gate(time: ServiceInstant, view: PlanResult) {
  return Object.freeze({ ...stamp(time), basis: 'estimated' as const,
    source: sourceName(view.finalWalk.evidence.source), age: null });
}

function outcome(ctx: Context, arrival: ServiceInstant, allowance: Seconds, held: boolean) {
  const { view } = ctx;
  const baseline = view.primary?.gate.value;
  if (held) return {
    kind: 'holds', code: 'not_needed', continuation: null,
    gateArrival: baseline ? gate(baseline, view) : null, gateDelaySeconds: baseline ? '0' : null
  } as const;
  const next = baseline && eligible(ctx.options, arrival, allowance)[0];
  if (!next || !baseline) return {
    kind: 'breaks', code: 'missing_continuation', continuation: null, gateArrival: null, gateDelaySeconds: null
  } as const;
  const gateArrival = gate(addSeconds(next.row.arrival, view.finalWalk.value), view);
  // The same signed, service-day-aligned difference as transfer slack, with no allowance.
  const delta = margin(baseline, ctx.zero, gateArrival);
  if (!delta) return null;
  return {
    kind: 'breaks', code: 'found', continuation: identify(next),
    gateArrival, gateDelaySeconds: delta.adjustedSlackSeconds
  } as const;
}

function simulate(record: TransferRecord, ctx: Context, allowanceSeconds: string, slackSeconds: string | null) {
  const { day, seconds: count } = record.arrival;
  const arrival = parseService({ day, seconds: count });
  const allowance = parseSeconds(allowanceSeconds);
  if (!arrival.ok || !allowance.ok) return null;
  const status = slackSeconds === null ? 'missing_continuation'
    : slackSeconds.startsWith('-') ? 'broken' : 'feasible';
  let firstBreakSeconds = '0', fragile = false;
  if (status === 'feasible') {
    const slack = parseSeconds(slackSeconds);
    if (!slack.ok) return null;
    const limit = { day, seconds: slack.value };
    firstBreakSeconds = addSeconds(limit, ctx.one).seconds.toJSON();
    fragile = compareInstants(limit, { day, seconds: ctx.threshold }) <= 0;
  }

  const results = [];
  let firstTestedBreakSeconds: number | null = null;
  for (const { delaySeconds, duration } of ctx.offsets) {
    // Each delay starts at the same inbound arrival. Test the fixed departure before looking for a replacement.
    const delayed = addSeconds(arrival.value, duration);
    const gap = margin(delayed, allowance.value, record.departure);
    if (!gap) return null;
    const result = outcome(ctx, delayed, allowance.value, gap.feasible);
    if (!result) return null;
    if (!gap.feasible && (firstTestedBreakSeconds === null || delaySeconds < firstTestedBreakSeconds))
      firstTestedBreakSeconds = delaySeconds;
    results.push(Object.freeze({ delaySeconds, slackSeconds: gap.adjustedSlackSeconds, ...result }));
  }
  return Object.freeze({ status, allowanceSeconds, slackSeconds, firstBreakSeconds, firstTestedBreakSeconds,
    fragile, results: Object.freeze(results) });
}

export type DelaySeries = NonNullable<ReturnType<typeof simulate>>;
export type TransferSimulation = Readonly<{
  transferId: string; original: DelaySeries; adjusted: DelaySeries | null;
}>;

function reject(error: DelayError) {
  return Object.freeze({ ok: false, error } as const);
}

export function simulateDelays(journey: Journey, sample: Sample, options: DelayOptions):
  Result<readonly TransferSimulation[], DelayError> {
  const threshold = seconds(options.fragilityThresholdSeconds);
  if (!threshold.ok) return reject('invalid_threshold');
  const offsets: Offset[] = [], seen = new Set<number>();
  for (const delaySeconds of options.offsets ?? defaultDelayOffsets) {
    if (!Number.isSafeInteger(delaySeconds)) return reject('offset_not_integer');
    const duration = seconds(delaySeconds);
    if (!duration.ok || delaySeconds === 0) return reject('offset_not_positive');
    if (seen.has(delaySeconds)) return reject('duplicate_offset');
    seen.add(delaySeconds);
    offsets.push({ delaySeconds, duration: duration.value });
  }

  const records = transferRecords(journey, sample, options.edit);
  if (!records.ok) return records;
  const pairs = adjustTransfers(records.value, options.conditions ?? [], options.rules ?? assumedTransferRules);
  if (!pairs.ok) return pairs;
  const view = plan(sample, options.edit);
  if (!view.ok) return view;
  const zero = seconds(0), one = seconds(1);
  if (!zero.ok || !one.ok) return reject('invalid_transfer');
  const rows: TransferSimulation[] = [];
  for (const pair of pairs.value) {
    if (pair.reason !== 'applied' && pair.reason !== 'no_conditions') return reject(pair.reason);
    const record = pair.original;
    const onward = journey.legs.find(l => l.id === record.toLegId)?.mode === 'local_bus';
    const ctx = { view: view.value, options: onward ? sample.onward : [], offsets,
      threshold: threshold.value, zero: zero.value, one: one.value };
    const original = simulate(record, ctx, record.allowance.seconds, record.slackSeconds);
    const adjusted = options.conditions === undefined ? null
      : simulate(record, ctx, pair.adjustedAllowanceSeconds, pair.adjustedSlackSeconds);
    if (!original || (options.conditions !== undefined && !adjusted)) return reject('invalid_transfer');
    rows.push(Object.freeze({ transferId: record.id, original, adjusted }));
  }
  return Object.freeze({ ok: true, value: Object.freeze(rows) });
}

// Zero is a separate query. It is never accepted as an offset by simulateDelays.
export function listContinuations(journey: Journey, sample: Sample,
  options: Pick<DelayOptions, 'edit' | 'conditions' | 'rules'> = {}) {
  const records = transferRecords(journey, sample, options.edit);
  if (!records.ok) return records;
  const pairs = adjustTransfers(records.value, options.conditions ?? [], options.rules ?? assumedTransferRules);
  if (!pairs.ok) return pairs;
  const pair = pairs.value.find(t => journey.legs.some(l =>
    l.id === t.original.toLegId && l.mode === 'local_bus'));
  if (!pair) return reject('journey_mismatch');
  if (pair.reason !== 'applied' && pair.reason !== 'no_conditions') return reject(pair.reason);
  const view = plan(sample, options.edit);
  if (!view.ok) return view;
  const arrival = view.value.arrival.planning?.value;
  const allowance = parseSeconds(pair.adjustedAllowanceSeconds);
  if (!arrival || !allowance.ok) return reject('invalid_transfer');
  const ready = Object.freeze({ ...stamp(addSeconds(arrival, allowance.value)), basis: 'estimated' as const,
    source: pair.evidence?.source ?? pair.original.allowance.source, age: null });
  const [best, ...alternatives] = eligible(sample.onward, arrival, allowance.value).map(item =>
    Object.freeze({ ...identify(item), gateArrival: gate(addSeconds(item.row.arrival, view.value.finalWalk.value), view.value) }));
  return Object.freeze({ ok: true, value: Object.freeze({
    code: best ? 'found' : 'missing_continuation', ready, allowanceSeconds: pair.adjustedAllowanceSeconds,
    slackSeconds: pair.adjustedSlackSeconds, best: best ?? null, alternatives: Object.freeze(alternatives)
  }) } as const);
}

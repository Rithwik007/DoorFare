import { checkCalendar } from './availability.ts';
import type { Result } from './result.ts';
import type { Seconds } from './seconds.ts';
import type { Reading } from './readings.ts';
import { reading } from './readings.ts';
import { fail, ok } from './result.ts';
import { isSample } from './sample.ts';
import type { Sample } from './sample.ts';
import { compareSeconds, minus, roundWalk } from './seconds.ts';
import { addSeconds, align, canTransfer, compareInstants, parseService, renderService } from './time.ts';
import type { ServiceInstant } from './time.ts';

export function wireTime(t: ServiceInstant) {
  return {day:t.day,seconds:t.seconds.toJSON()};
}

export type Assessment = Readonly<{reason:'invalid'|'calendar_unverified'} | {reason:'eligible'}
  | {reason:'too_early';shortBy:Reading<Seconds>}>;
type TransferError = 'invalid_sample'|'invalid_arrival'|'transfer_walk_exceeds_allowance'|'underflow';

export function assessConnection(sample: Sample, arrival: unknown, mask: unknown, departure: unknown, stop: unknown): Result<Assessment, TransferError> {
  if (!isSample(sample)) return fail('invalid_sample');
  const input = parseService(arrival);
  if (!input.ok) return fail('invalid_arrival');
  const local = renderService(input.value);
  if (!local.ok || local.value.day !== sample.dropDay
    || (input.value.day !== sample.day && input.value.day !== sample.dropDay)) return fail('invalid_arrival');
  const out = parseService(departure), end = parseService(stop);
  const invalid = ok(Object.freeze({reason:'invalid' as const}));
  if (!out.ok || !end.ok) return invalid;
  if (!checkCalendar(out.value.day,mask).ok)
    return ok(Object.freeze({reason:'calendar_unverified' as const}));
  const endDay = renderService(end.value);
  if (out.value.day !== end.value.day || !endDay.ok || endDay.value.day !== sample.dropDay
    || compareInstants(out.value,end.value) >= 0) return invalid;
  const walk = roundWalk(sample.walks.transfer);
  if (!walk.ok || compareSeconds(walk.value,sample.allowance) > 0) return fail('transfer_walk_exceeds_allowance');
  if (canTransfer(input.value,sample.allowance,out.value)) return ok(Object.freeze({reason:'eligible' as const}));
  const axis = align(addSeconds(input.value,sample.allowance),out.value);
  const deficit = minus(axis.left,axis.right);
  if (!deficit.ok) return deficit;
  return ok(Object.freeze({reason:'too_early' as const,shortBy:reading(deficit.value,'policy:transfer_margin')}));
}

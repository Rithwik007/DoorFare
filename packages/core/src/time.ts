import { daysBetween, parseDay, shiftDay } from './calendar.ts';
import type { CalendarError, Day } from './calendar.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { compareSeconds, minus, parseElapsed, parseSeconds, plus, plusDays, splitSeconds } from './seconds.ts';
import type { Seconds, SecondsError } from './seconds.ts';

export type TimeError = CalendarError | SecondsError | 'service_shape' | 'edit_format'
  | 'hour_range' | 'observation_shape' | 'epoch_integer';
export type ServiceInstant = Readonly<{ day: Day; seconds: Seconds }>;
export type Observation = Readonly<{ epochSeconds: number }>;
type ClockReading = Readonly<{ day: Day; hour: number; minute: number; second: number }>;
type ServiceReading = ClockReading & Readonly<{ dayOffset: number; label: string }>;

export function parseService(input: unknown): Result<ServiceInstant, TimeError> {
  if (!hasFields(input, 'day', 'seconds')) return fail('service_shape');
  const date = parseDay(input.day);
  if (!date.ok) return date;
  const count = parseSeconds(input.seconds);
  if (!count.ok) return count;
  return ok(Object.freeze({ day: date.value, seconds: count.value }));
}

export function parseEdit(day: unknown, input: unknown): Result<ServiceInstant, TimeError> {
  const date = parseDay(day);
  if (!date.ok) return date;
  if (typeof input !== 'string' || !/^[0-9]{2}:[0-9]{2}(:[0-9]{2})?$/.test(input)) return fail('edit_format');
  if (Number(input.slice(0, 2)) >= 24) return fail('hour_range');
  const count = parseElapsed(input);
  return count.ok ? ok(Object.freeze({ day: date.value, seconds: count.value })) : count;
}

export function align(a: ServiceInstant, b: ServiceInstant) {
  const delta = daysBetween(a.day, b.day);
  return Object.freeze({
    day: delta < 0 ? b.day : a.day,
    left: plusDays(a.seconds, Math.max(0, -delta)),
    right: plusDays(b.seconds, Math.max(0, delta))
  });
}

export function compareInstants(a: ServiceInstant, b: ServiceInstant): -1 | 0 | 1 {
  const axis = align(a, b);
  return compareSeconds(axis.left, axis.right);
}

// D04 keeps the original service day on both readings, even across midnight.
export function elapsedSeconds(start: ServiceInstant, end: ServiceInstant): Seconds|null {
  const axis = align(start,end);
  const gap = minus(axis.right,axis.left);
  return gap.ok ? gap.value : null;
}

export function addSeconds(t: ServiceInstant, by: Seconds): ServiceInstant {
  return Object.freeze({ day: t.day, seconds: plus(t.seconds, by) });
}

export function subtractSeconds(t: ServiceInstant, by: Seconds): Result<ServiceInstant, 'underflow'> {
  const count = minus(t.seconds, by);
  return count.ok ? ok(Object.freeze({ day: t.day, seconds: count.value })) : count;
}

// The allowance already includes the transfer walk.
export function canTransfer(arrival: ServiceInstant, allowance: Seconds, departure: ServiceInstant): boolean {
  return compareInstants(addSeconds(arrival, allowance), departure) <= 0;
}

function reading(day: Day, remainder: number): ClockReading {
  return Object.freeze({
    day, hour: Math.floor(remainder / 3600), minute: Math.floor(remainder / 60) % 60, second: remainder % 60
  });
}

// Service midnight is already local. Only UTC observations need an offset.
export function renderService(t: ServiceInstant): Result<ServiceReading, TimeError> {
  const parts = splitSeconds(t.seconds);
  if (!parts) return fail('day_range');
  const date = shiftDay(t.day, parts.days);
  if (!date.ok) return date;
  const label = parts.days === 0 ? 'same day' : parts.days === 1 ? 'next day' : '+' + parts.days + ' days';
  return ok(Object.freeze({ ...reading(date.value, parts.remainder), dayOffset: parts.days, label }));
}

export function parseObservation(input: unknown): Result<Observation, 'observation_shape' | 'epoch_integer'> {
  if (!hasFields(input, 'epochSeconds')) return fail('observation_shape');
  const n = input.epochSeconds;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || Object.is(n, -0)) return fail('epoch_integer');
  return ok(Object.freeze({ epochSeconds: n }));
}

export function renderObservation(t: Observation): Result<ClockReading, TimeError> {
  const epoch = parseDay('1970-01-01');
  if (!epoch.ok) return epoch;
  // Split first to avoid overflow at either safe integer boundary.
  const rest = t.epochSeconds % 86_400;
  const local = rest + 19_800;
  const days = (t.epochSeconds - rest) / 86_400 + Math.floor(local / 86_400);
  const date = shiftDay(epoch.value, days);
  return date.ok ? ok(reading(date.value, (local + 86_400) % 86_400)) : date;
}

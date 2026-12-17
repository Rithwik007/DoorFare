import { fail, ok } from './result.ts';
import type { Result } from './result.ts';

const magnitude = Symbol('seconds');
export type Seconds = Readonly<{ [magnitude]: bigint; toJSON(): string }>;
export type SecondsError =
  | 'seconds_type' | 'seconds_finite' | 'seconds_negative' | 'seconds_fraction'
  | 'seconds_unsafe' | 'seconds_format' | 'underflow'
  | 'elapsed_format' | 'minute_range' | 'second_range'
  | 'walk_type' | 'walk_finite' | 'walk_positive' | 'walk_limit';

function toJSON(this: Seconds): string {
  return this[magnitude].toString();
}

function wrap(n: bigint): Seconds {
  return Object.freeze({ [magnitude]: n, toJSON });
}

export function seconds(n: unknown): Result<Seconds, SecondsError> {
  if (typeof n !== 'number') return fail('seconds_type');
  if (!Number.isFinite(n)) return fail('seconds_finite');
  if (n < 0 || Object.is(n, -0)) return fail('seconds_negative');
  if (!Number.isInteger(n)) return fail('seconds_fraction');
  return Number.isSafeInteger(n) ? ok(wrap(BigInt(n))) : fail('seconds_unsafe');
}

export function parseSeconds(input: unknown): Result<Seconds, SecondsError> {
  return typeof input === 'string' && /^(0|[1-9][0-9]*)$/.test(input)
    ? ok(wrap(BigInt(input))) : fail('seconds_format');
}

export function parseElapsed(input: unknown): Result<Seconds, SecondsError> {
  if (typeof input !== 'string' || !/^(?:[0-9]+:[0-9]{2}:[0-9]{2}|[0-9]{2,}:[0-9]{2})$/.test(input)) {
    return fail('elapsed_format');
  }
  const [hours = '', minutes = '', rest = '00'] = input.split(':');
  if (Number(minutes) >= 60) return fail('minute_range');
  if (Number(rest) >= 60) return fail('second_range');
  return ok(wrap(BigInt(hours) * 3600n + BigInt(minutes) * 60n + BigInt(rest)));
}

export function formatElapsed(s: Seconds): string {
  const n = s[magnitude];
  return [n / 3600n, n / 60n % 60n, n % 60n].map(x => String(x).padStart(2, '0')).join(':');
}

// A single transfer walk above one day is outside the replay's input budget.
export const MAX_WALK_SECONDS = 86_400;

export function roundWalk(input: unknown): Result<Seconds, SecondsError> {
  if (typeof input !== 'number') return fail('walk_type');
  if (!Number.isFinite(input)) return fail('walk_finite');
  if (input <= 0) return fail('walk_positive');
  if (input > MAX_WALK_SECONDS) return fail('walk_limit');
  return seconds(Math.ceil(input));
}

export function compareSeconds(a: Seconds, b: Seconds): -1 | 0 | 1 {
  return a[magnitude] < b[magnitude] ? -1 : a[magnitude] === b[magnitude] ? 0 : 1;
}

export function plus(a: Seconds, b: Seconds): Seconds {
  return wrap(a[magnitude] + b[magnitude]);
}

export function minus(a: Seconds, b: Seconds): Result<Seconds, 'underflow'> {
  return compareSeconds(a, b) < 0 ? fail('underflow') : ok(wrap(a[magnitude] - b[magnitude]));
}

// Internal callers supply a non-negative calendar difference.
export function plusDays(time: Seconds, days: number): Seconds {
  return wrap(time[magnitude] + BigInt(days) * 86_400n);
}

export function splitSeconds(time: Seconds): Readonly<{ days: number; remainder: number }> | null {
  const days = time[magnitude] / 86_400n;
  if (days > Number.MAX_SAFE_INTEGER) return null;
  return Object.freeze({ days: Number(days), remainder: Number(time[magnitude] % 86_400n) });
}

// Each epoch fits a signed safe integer, their difference might not.
export function elapsedBetween(start: number, end: number): Seconds | null {
  return start > end ? null : wrap(BigInt(end) - BigInt(start));
}

// Keep exact duration arithmetic inside the Seconds abstraction.
export function durationText(s: Seconds): string {
  const minutes = s[magnitude] / 60n, rest = s[magnitude] % 60n;
  const words = [];
  if (minutes) words.push(String(minutes) + (minutes === 1n ? ' minute' : ' minutes'));
  if (rest) words.push(rest === 1n ? 'one second' : String(rest) + ' seconds');
  return words.join(' ') || 'zero seconds';
}

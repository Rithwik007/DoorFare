import { fail, ok } from './result.ts';
import type { Result } from './result.ts';

declare const validDay: unique symbol;
export type Day = string & { readonly [validDay]: true };
export type CalendarError = 'day_format' | 'day_range' | 'invalid_day' | 'day_shift';

function monthLength(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function validParts(text: string): text is Day {
  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8));
  return month >= 1 && month <= 12 && day >= 1 && day <= monthLength(year, month);
}

export function parseDay(input: unknown): Result<Day, CalendarError> {
  if (typeof input !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input)) return fail('day_format');
  if (input.startsWith('0000')) return fail('day_range');
  return validParts(input) ? ok(input) : fail('invalid_day');
}

// Day zero is 0001-01-01. Count complete Gregorian years before January 1.
function yearStart(year: number): number {
  const y = year - 1;
  return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
}

function ordinal(day: Day): number {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  let result = yearStart(year) + Number(day.slice(8)) - 1;
  for (let m = 1; m < month; ++m) result += monthLength(year, m);
  return result;
}

export function daysBetween(from: Day, to: Day): number {
  return ordinal(to) - ordinal(from);
}

export function shiftDay(day: Day, delta: unknown): Result<Day, CalendarError> {
  if (typeof delta !== 'number' || !Number.isSafeInteger(delta)) return fail('day_shift');
  const index = ordinal(day) + delta;
  if (index < 0 || index >= yearStart(10000)) return fail('day_range');

  let year = 1, end = 10000;
  while (end - year > 1) {
    const mid = Math.floor((year + end) / 2);
    if (yearStart(mid) <= index) year = mid;
    else end = mid;
  }
  let remaining = index - yearStart(year), month = 1;
  while (remaining >= monthLength(year, month)) {
    remaining -= monthLength(year, month);
    month++;
  }
  return parseDay(String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0')
    + '-' + String(remaining + 1).padStart(2, '0'));
}

const weekdays = Object.freeze(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const);
export type Weekday = typeof weekdays[number];

export function weekday(day: unknown): Result<Weekday, CalendarError> {
  const valid = parseDay(day);
  if (!valid.ok) return valid;
  const name = weekdays[ordinal(valid.value) % 7];
  return name === undefined ? fail('invalid_day') : ok(name);
}

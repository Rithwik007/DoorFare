import { parseDay } from './calendar.ts';
import type { Day, CalendarError } from './calendar.ts';
import { key, parsePlaceKey } from './keys.ts';
import type { IdError, PlaceKey } from './keys.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { list, member, natural, record } from './wire.ts';

const fields = Object.freeze(['operator','day','route','direction','trip','stops','board','alight'] as const);
type Field = typeof fields[number];
export type Verified = Readonly<{
  kind: 'verified'; operator: string; day: Day; route: string; direction: string; trip: string;
  stops: readonly PlaceKey[]; board: number; alight: number;
}>;
export type Incomplete = Readonly<{ kind: 'incomplete'; reference: string; absent: readonly Field[] }>;
export type Identity = Verified | Incomplete;
export type IdentityError = IdError | CalendarError | `missing_${Field}`
  | 'verified_shape' | 'incomplete_identity' | 'incomplete_shape' | 'absent_fields'
  | 'stop_sequence' | 'board_position' | 'alight_position' | 'stop_order';

export function parseVerified(raw: unknown): Result<Verified, IdentityError> {
  if (!record(raw)) return fail('verified_shape');
  if (raw.kind === 'incomplete') return fail('incomplete_identity');
  if (raw.kind !== 'verified') return fail('verified_shape');
  for (const field of fields) {
    if (!Object.hasOwn(raw, field)) return fail(`missing_${field}` as const);
  }
  if (!hasFields(raw, 'kind', ...fields)) return fail('verified_shape');
  const operator = key(raw.operator, 'operator');
  if (!operator.ok) return operator;
  const day = parseDay(raw.day);
  if (!day.ok) return day;
  const route = key(raw.route, 'route');
  if (!route.ok) return route;
  const direction = key(raw.direction, 'direction');
  if (!direction.ok) return direction;
  const trip = key(raw.trip, 'trip');
  if (!trip.ok) return trip;
  if (!list(raw.stops) || raw.stops.length < 2) return fail('stop_sequence');
  const stops: PlaceKey[] = [];
  for (const input of raw.stops) {
    const stop = parsePlaceKey(input);
    if (!stop.ok) return stop;
    stops.push(stop.value);
  }
  const { board, alight } = raw;
  if (!natural(board) || board >= stops.length) return fail('board_position');
  if (!natural(alight) || alight >= stops.length) return fail('alight_position');
  if (board >= alight) return fail('stop_order');
  return ok(Object.freeze({
    kind: 'verified', operator: operator.value, day: day.value, route: route.value,
    direction: direction.value, trip: trip.value, stops: Object.freeze(stops), board, alight
  }));
}

export function parseIncomplete(raw: unknown): Result<Incomplete, IdentityError> {
  if (!record(raw) || !hasFields(raw, 'kind','reference','absent') || raw.kind !== 'incomplete')
    return fail('incomplete_shape');
  const ref = key(raw.reference, 'sample');
  if (!ref.ok) return ref;
  if (!list(raw.absent) || raw.absent.length === 0) return fail('absent_fields');
  const absent: Field[] = [];
  for (const field of raw.absent) {
    if (!member(fields, field) || absent.includes(field)) return fail('absent_fields');
    absent.push(field);
  }
  return ok(Object.freeze({ kind: 'incomplete', reference: ref.value, absent: Object.freeze(absent) }));
}

export function parseIdentity(input: unknown): Result<Identity, IdentityError> {
  return record(input) && input.kind === 'incomplete' ? parseIncomplete(input) : parseVerified(input);
}

// Both parsers rebuild every field in a fixed order before serialisation.
export function verifiedKey(input: Verified): Result<string, IdentityError> {
  const parsed = parseVerified(input);
  return parsed.ok ? ok(JSON.stringify(parsed.value)) : parsed;
}

export function identityKey(input: Identity): Result<string, IdentityError> {
  const parsed = parseIdentity(input);
  return parsed.ok ? ok(JSON.stringify(parsed.value)) : parsed;
}

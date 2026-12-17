import { parseDay } from './calendar.ts';
import { parseIncomplete } from './identity.ts';
import { parsePaise } from './money.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { aliases, count, onwardDay, onwardKey, places, provenance, reference, serviceDay, validPlaces } from './sample-contract.ts';
import { formatElapsed, MAX_WALK_SECONDS, seconds } from './seconds.ts';
import { compareInstants, parseEdit, parseObservation, parseService, renderObservation, renderService } from './time.ts';
import { list, natural, record } from './wire.ts';

export type SampleError = 'sample_shape' | 'sample_version' | 'sample_provenance' | 'sample_alias'
  | 'sample_places' | 'sample_day' | 'sample_walk' | 'sample_metro' | 'sample_intercity'
  | 'sample_observation' | 'sample_row' | 'sample_time' | 'sample_fare' | 'sample_identity';

function exact(raw: unknown, ...fields: string[]): raw is Record<string,unknown> {
  return record(raw) && hasFields(raw,...fields);
}

function same(raw: unknown, expected: Readonly<Record<string,string>>): boolean {
  return exact(raw,...Object.keys(expected)) && Object.entries(expected).every(([k,v]) => raw[k] === v);
}

function matchesAliases(raw: unknown): boolean {
  if (!list(raw) || raw.length !== aliases.length) return false;
  const remaining = new Set(aliases);
  for (const item of raw) {
    const match = [...remaining].find(a => same(item,a));
    if (!match) return false;
    remaining.delete(match);
  }
  return true;
}

function walk(n: unknown): n is number {
  return typeof n === 'number' && n > 0 && n <= MAX_WALK_SECONDS;
}

function identity(raw: unknown, alias: string) {
  const parsed = parseIncomplete(raw);
  const expected = reference(alias);
  return parsed.ok && expected.ok && JSON.stringify(parsed.value) === JSON.stringify(expected.value)
    ? parsed.value : null;
}

function wall(day: unknown, text: unknown) {
  if (typeof text !== 'string' || text.length !== 8) return null;
  const time = parseEdit(day,text);
  return time.ok ? time.value : null;
}

function metroRecord(raw: unknown) {
  if (!exact(raw,'identity','departure','arrival','fare')) return fail('sample_metro');
  const ref = identity(raw.identity,'sample:metro_trip');
  if (!ref) return fail('sample_identity');
  const departure = wall(serviceDay,raw.departure), arrival = wall(serviceDay,raw.arrival);
  if (!departure || !arrival || compareInstants(departure,arrival) >= 0) return fail('sample_time');
  const fare = parsePaise(raw.fare);
  if (!fare.ok || fare.value !== 4000) return fail('sample_fare');
  return ok(Object.freeze({identity:ref,departure,arrival,fare:fare.value}));
}

function intercityRecord(raw: unknown) {
  if (!exact(raw,'identity','departure','listing','timetable','observedAt','fare','displayedSeatsUnverified')
    || !natural(raw.displayedSeatsUnverified)) return fail('sample_intercity');
  const ref = identity(raw.identity,'sample:listing_8207');
  if (!ref) return fail('sample_identity');
  const departure = wall(serviceDay,raw.departure);
  const listing = parseService({day:serviceDay,seconds:raw.listing});
  const timetable = parseService({day:serviceDay,seconds:raw.timetable});
  if (!departure || !listing.ok || !timetable.ok) return fail('sample_time');
  for (const instant of [listing.value,timetable.value]) {
    const reading = renderService(instant);
    if (!reading.ok || reading.value.day !== onwardDay) return fail('sample_day');
  }
  // D07 permits only these two approved times, even if another value renders on the right day.
  if (formatElapsed(listing.value.seconds) !== '28:30:00'
    || formatElapsed(timetable.value.seconds) !== '28:37:00') return fail('sample_time');
  const fare = parsePaise(raw.fare);
  if (!fare.ok || fare.value !== 97000) return fail('sample_fare');
  if (!record(raw.observedAt)) return fail('sample_observation');
  const moment = parseObservation(raw.observedAt);
  if (!moment.ok) return fail('sample_observation');
  const local = renderObservation(moment.value);
  if (!local.ok || local.value.day !== serviceDay || local.value.hour !== 2
    || local.value.minute !== 42 || local.value.second !== 2) return fail('sample_observation');
  return ok(Object.freeze({identity:ref,departure,listing:listing.value,timetable:timetable.value,
    observedAt:moment.value,fare:fare.value,displayedSeatsUnverified:raw.displayedSeatsUnverified}));
}

function parseRow(raw: unknown) {
  if (!exact(raw,'day','departure','arrival','route','alias','fare','mask')
    || typeof raw.route !== 'string' || !/^[A-Z0-9-]+(?: [A-Z0-9-]+)*$/.test(raw.route)
    || typeof raw.mask !== 'string' || !/^days:[01]{7}$/.test(raw.mask)) return fail('sample_row');
  const day = parseDay(raw.day);
  if (!day.ok || day.value !== onwardDay) return fail('sample_day');
  if (typeof raw.alias !== 'string') return fail('sample_alias');
  const ref = reference(raw.alias);
  if (!ref.ok) return fail('sample_alias');
  const departure = wall(raw.day,raw.departure), arrival = wall(raw.day,raw.arrival);
  if (!departure || !arrival || compareInstants(departure,arrival) >= 0) return fail('sample_time');
  const fare = parsePaise(raw.fare);
  if (!fare.ok || fare.value !== 3500) return fail('sample_fare');
  return ok(Object.freeze({identity:ref.value,day:day.value,route:raw.route,mask:raw.mask,
    departure,arrival,fare:fare.value}));
}

function decode(raw: unknown) {
  if (!exact(raw,'schemaVersion','provenance','aliases','places','walks','day','dropDay',
    'metro','intercity','onward','entry','allowance')) return fail('sample_shape');
  if (raw.schemaVersion !== 1) return fail('sample_version');
  if (!same(raw.provenance,provenance)) return fail('sample_provenance');
  if (!matchesAliases(raw.aliases)) return fail('sample_alias');
  if (!same(raw.places,places) || !validPlaces) return fail('sample_places');
  const day = parseDay(raw.day), drop = parseDay(raw.dropDay);
  if (!day.ok || !drop.ok || day.value !== serviceDay || drop.value !== onwardDay) return fail('sample_day');
  const w = raw.walks;
  if (!exact(w,'start','metro','transfer','end') || !walk(w.start) || !walk(w.metro)
    || !walk(w.transfer) || !walk(w.end)) return fail('sample_walk');
  const walks = Object.freeze({start:w.start,metro:w.metro,transfer:w.transfer,end:w.end});
  const entry = seconds(raw.entry), allowance = seconds(raw.allowance);
  if (!entry.ok || !allowance.ok || raw.entry !== 900 || raw.allowance !== 900) return fail('sample_time');
  const metro = metroRecord(raw.metro);
  if (!metro.ok) return metro;
  const intercity = intercityRecord(raw.intercity);
  if (!intercity.ok) return intercity;
  if (compareInstants(metro.value.arrival,intercity.value.departure) > 0) return fail('sample_time');
  if (!list(raw.onward) || raw.onward.length !== count) return fail('sample_row');
  const keys = new Set(Array.from({length:count},(_,i) => onwardKey(i)));
  const rows = [];
  for (const input of raw.onward) {
    const row = parseRow(input);
    if (!row.ok) return row;
    if (!keys.delete(row.value.identity.reference)) return fail('sample_alias');
    rows.push(row.value);
  }
  return ok({schemaVersion:raw.schemaVersion, provenance,aliases,places,walks,day:day.value,dropDay:drop.value,
    entry:entry.value,allowance:allowance.value,metro:metro.value,intercity:intercity.value,onward:Object.freeze(rows)});
}

// Only validated, detached values may enter the calculation.
const authority = Symbol();
class Seal {
  #valid: boolean;
  constructor(token: symbol) { this.#valid = token === authority; }
  static valid(input: unknown): input is Sample {
    return typeof input === 'object' && input !== null && #valid in input && input.#valid;
  }
}
Object.freeze(Seal);
type Data = Extract<ReturnType<typeof decode>,{ok:true}>['value'];
export type Sample = Seal & Readonly<Data>;
export type Onward = Sample['onward'][number];
export const isSample = Seal.valid;
export function parseSample(input: unknown): Result<Sample,SampleError> {
  const data = decode(input);
  if (!data.ok) return data;
  const checked = Object.assign(new Seal(authority),data.value);
  Object.freeze(checked);
  return ok(checked);
}

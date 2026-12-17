import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { addSeconds, compareInstants, formatElapsed, parseDay, parseEdit, parseElapsed, parsePaise,
  parseSample, renderObservation, renderService, seconds, shiftDay } from '../packages/core/src/index.ts';
import type { Result } from '../packages/core/src/index.ts';
import { aliases, count, onwardDay, onwardKey, places, provenance, reference, serviceDay }
  from '../packages/core/src/sample-contract.ts';
import { list, record } from '../packages/core/src/wire.ts';
import { unsafe } from './privacy.mts';

const root = join(import.meta.dirname, '..');
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Pinned research consistency check failed');
}
function value<T>(r: Result<T,string>): T {
  if (!r.ok) throw new Error('Sample validation failed: '+r.error);
  return r.value;
}
function read(name: string, expected: string) {
  const bytes = readFileSync(join(root,'research',name));
  const hash = createHash('sha256').update(bytes).digest('hex');
  check(hash === expected);
  const data: unknown = JSON.parse(bytes.toString('utf8'));
  check(record(data));
  return { data, hash };
}
function inputs() {
  const prior = read('prior-journey.json',provenance.priorSha256);
  const observed = read('observed-8207.json',provenance.observedSha256);
  const p = prior.data, o = observed.data, b = p.booking;
  check(record(b));
  const pins = {provenance:{commit:provenance.commit,priorSha256:prior.hash,observedSha256:observed.hash},
    bmtcDay:value(parseDay(p.bmtc_date)),dropDay:value(parseDay(b.date_at_drop)),checkedDay:value(parseDay(b.checked_date))};
  return {p,o,b,pins};
}

// Tests get only the digests and dates. Raw operator and tracking data stay local to this file.
export const readPins = () => inputs().pins;

export function deriveSample(): string {
  const {p,o,b,pins} = inputs();
  const m = p.first_leg, t = p.intercity_static, w = p.walking, service = p.onward;
  check(record(m) && record(t) && record(w) && record(service));
  check(record(w.walkstart) && record(w.walkmet) && record(w.walkkbs) && record(w.walkend));
  check(m.enter_station_allowance_min === 15 && service.minimum_transfer_min === 15);
  const day = value(parseDay(b.date)), dropDay = pins.dropDay;
  check(day === serviceDay && dropDay === onwardDay && pins.bmtcDay === dropDay);
  check(o.service === String(b.service) && o.service === '8207' && o.departure === t.mgbs
    && o.listed_paise === b.listed_paise && o.displayed_seats === b.displayed_seats);
  const departure = value(parseEdit(day,o.departure));
  function nextDay(input: unknown) {
    const arrival = addSeconds(value(parseEdit(day,input)),value(seconds(86400)));
    const local = value(renderService(arrival));
    check(local.day === dropDay && value(shiftDay(day,local.dayOffset)) === dropDay);
    return arrival.seconds.toJSON();
  }
  check(typeof o.observed_utc === 'string' && o.observed_utc.endsWith('Z'));
  const observedAt = {epochSeconds:Math.floor(Date.parse(o.observed_utc)/1000)};
  const observed = value(renderObservation(observedAt));
  check(observed.day === day && observed.hour === 2 && observed.minute === 42 && observed.second === 2);
  check(pins.checkedDay === o.observed_utc.slice(0,10) && pins.checkedDay !== observed.day);
  const rows = service.selected_options;
  check(list(rows) && rows.length === count && list(service.fields)
    && service.fields.join(',') === 'depart,arrive,route,fare_paise,trip_id,service_id,route_id,headsign');
  const trips = new Set<string>();
  const onward = rows.map((row,i) => {
    check(list(row) && row.length === 8);
    const [depart,arrive,route,price,trip,mask] = row;
    check(typeof trip === 'string' && !trips.has(trip));
    trips.add(trip);
    const from = value(parseEdit(pins.bmtcDay,depart)), to = value(parseEdit(pins.bmtcDay,arrive));
    check(compareInstants(from,to) < 0);
    return {alias:onwardKey(i),day:pins.bmtcDay,departure:formatElapsed(from.seconds),
      arrival:formatElapsed(to.seconds),route,fare:value(parsePaise(price)),mask};
  });
  const data = {
    schemaVersion:1,provenance:pins.provenance,aliases,places,day,dropDay,
    entry:m.enter_station_allowance_min*60,allowance:service.minimum_transfer_min*60,
    walks:{start:w.walkstart.seconds,metro:w.walkmet.seconds,transfer:w.walkkbs.seconds,end:w.walkend.seconds},
    metro:{identity:value(reference('sample:metro_trip')),departure:formatElapsed(value(parseElapsed(m.departure))),
      arrival:formatElapsed(value(parseElapsed(m.arrival))),fare:value(parsePaise(m.fare_paise))},
    intercity:{identity:value(reference('sample:listing_8207')),departure:formatElapsed(departure.seconds),
      listing:nextDay(o.arrival),timetable:nextDay(t.kempegowda_next_day),observedAt,
      fare:value(parsePaise(o.listed_paise)),displayedSeatsUnverified:o.displayed_seats},
    onward
  };
  value(parseSample(data));
  const text = JSON.stringify(data,null,2)+'\n';
  check(!unsafe(text));
  return text;
}

if (import.meta.main) writeFileSync(join(root,'sample','doorfare-sample.json'),deriveSample(),'utf8');

import { resolveArrival } from './arrival.ts';
import { firstMile } from './first-mile.ts';
import type { Component, Paise } from './money.ts';
import { rankPaths } from './ranking.ts';
import { reading } from './readings.ts';
import type { Reading } from './readings.ts';
import { fail, ok } from './result.ts';
import { isSample } from './sample.ts';
import type { Onward, Sample } from './sample.ts';
import { compareSeconds, roundWalk } from './seconds.ts';
import type { Seconds } from './seconds.ts';
import { addSeconds, compareInstants } from './time.ts';
import type { Observation, ServiceInstant } from './time.ts';
import { sumComponents } from './totals.ts';
import type { Total } from './totals.ts';
import { assessConnection, wireTime } from './transfer.ts';

const label = 'Private schedule replay · boarding unverified';
const unverified = Object.freeze(['reporting_cutoff','boarding_rights','accessible_path','seat_availability','terminal_cutoff'] as const);

function fare(name: string, source: string, paise: Paise, observedAt: Observation|null = null) {
  const component: Component = Object.freeze({name,source,basis:observedAt ? 'observed' : 'published',
    amount:Object.freeze({kind:'exact',paise})});
  return Object.freeze({component,observedAt,age:null});
}

type Fare = ReturnType<typeof fare>;
type Time = Reading<ServiceInstant>;
type Rejection = Readonly<{alias:string} & (
  {reason:'invalid'|'calendar_unverified'} | {reason:'too_early';shortBy:Reading<Seconds>}
)>;
export type Candidate = Readonly<{
  alias:string; route:string; identity:Onward['identity']; departure:Time; stop:Time; gate:Time;
  fare:Fare; total:Total; changes:1; leaveBy:Time;
}>;

function complete(row: Onward, leaveBy: Time, finalWalk: Seconds, metro: Fare, bus: Fare) {
  const alias = row.identity.reference;
  const onward = fare('Onward',alias,row.fare);
  const total = sumComponents([metro.component,bus.component,onward.component]);
  if (!total.ok) return total;
  return ok(Object.freeze({
    alias,identity:row.identity,route:row.route,changes:1 as const,leaveBy,
    departure:reading(row.departure,alias,'scheduled'),stop:reading(row.arrival,alias,'scheduled'),
    gate:reading(addSeconds(row.arrival,finalWalk),'sample:walk_end'),fare:onward,total:total.value
  }));
}

function projection(sample: Sample, option: Candidate) {
  const {day,dropDay,places:p} = sample;
  return {
    alias:option.alias,changes:option.changes,leaveBy:wireTime(option.leaveBy.value),
    departure:wireTime(option.departure.value),gate:wireTime(option.gate.value),
    components:option.total.components,tripIndex:5,
    legs:[
      {reference:'sample:walk_start',day,from:p.start,to:p.pun},
      {reference:sample.metro.identity.reference,day,from:p.pun,to:p.mgb},
      {reference:'sample:walk_metro',day,from:p.mgb,to:p.terminal},
      {reference:sample.intercity.identity.reference,day,from:p.terminal,to:p.drop},
      {reference:'sample:walk_transfer',day:dropDay,from:p.drop,to:p.origin},
      {reference:option.alias,day:dropDay,from:p.origin,to:p.stop},
      {reference:'sample:walk_end',day:dropDay,from:p.stop,to:p.gate}
    ]
  };
}

export function plan(sample: Sample, scenario: unknown = null, sources: unknown = 'both') {
  if (!isSample(sample)) return fail('invalid_sample');
  const feeder = firstMile(sample);
  if (!feeder.ok) return feeder;
  if (feeder.value.missedFeeder) return fail('missed_feeder');
  const resolved = resolveArrival(sample,scenario,sources);
  if (!resolved.ok) return resolved;
  const arrival = resolved.value, input = arrival.planning;
  const transfer = roundWalk(sample.walks.transfer), final = roundWalk(sample.walks.end);
  if (!transfer.ok || !final.ok) return fail('sample_walk');
  if (compareSeconds(transfer.value,sample.allowance) > 0) return fail('transfer_walk_exceeds_allowance');
  const bus = sample.intercity;
  const intercityDeparture = reading(bus.departure,bus.identity.reference,'scheduled',bus.observedAt);
  if (compareInstants(feeder.value.terminal.value,bus.departure) > 0) return fail('missed_intercity');
  const metroFare = fare('Metro',sample.metro.identity.reference,sample.metro.fare);
  const intercityFare = fare('Intercity',bus.identity.reference,bus.fare,bus.observedAt);
  const ready = input ? reading(addSeconds(input.value,sample.allowance),'sample:transfer') : null;
  const options: Candidate[] = [], rejections: Rejection[] = [];
  let latest: Time|null = null;
  if (input) {
    for (const row of sample.onward) {
      const checked = assessConnection(sample,wireTime(input.value),row.mask,wireTime(row.departure),wireTime(row.arrival));
      if (!checked.ok) return checked;
      const check = checked.value, alias = row.identity.reference;
      if (check.reason !== 'eligible') {
        rejections.push(Object.freeze({alias,...check}));
        if (check.reason === 'too_early' && (!latest || compareInstants(row.departure,latest.value) > 0))
          latest = reading(row.departure,alias,'scheduled');
        continue;
      }
      const option = complete(row,feeder.value.leaveBy,final.value,metroFare,intercityFare);
      if (!option.ok) return option;
      options.push(option.value);
    }
  }
  rejections.sort((a,b) => a.alias < b.alias ? -1 : a.alias > b.alias ? 1 : 0);
  const ranked = rankPaths(options.map(o => projection(sample,o)));
  if (!ranked.ok) return ranked;
  const ranking = ranked.value;
  const get = (alias: string|null) => options.find(o => o.alias === alias) ?? null;
  const primary = get(ranking.primary), backup = get(ranking.backup);
  const status = !input ? 'unresolved_arrival' as const : primary ? 'recommended' as const : 'no_feasible' as const;
  const blocking = status === 'no_feasible' && ready ? Object.freeze({
    reason:latest ? 'ready_after_latest' as const : 'calendar_unverified' as const,ready,latest
  }) : null;
  return ok(Object.freeze({
    status,label,unverified,first:feeder.value,arrival,intercityDeparture,metroFare,intercityFare,ready,
    allowance:reading(sample.allowance,'sample:transfer'),transferWalk:reading(transfer.value,'sample:walk_transfer'),
    finalWalk:reading(final.value,'sample:walk_end'),earliest:get(ranking.earliest),primary,backup,ranking,
    outcome:status === 'no_feasible' ? 'No feasible onward bus in this sample' as const : null,
    backupOutcome:primary && !backup ? 'No backup in this sample' as const : null,
    blocking,rejections:Object.freeze(rejections)
  }));
}

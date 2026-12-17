import type { Incomplete } from './identity.ts';
import { journeyTotal } from './journey.ts';
import type { Mode } from './leg.ts';
import type { Component } from './money.ts';
import { plan } from './planner.ts';
import { reading } from './readings.ts';
import type { Reading } from './readings.ts';
import { fail, ok } from './result.ts';
import type { Sample } from './sample.ts';
import { applyCommand, newSession } from './session.ts';
import { defaults } from './states.ts';
import { addSeconds } from './time.ts';
import type { ServiceInstant } from './time.ts';
import { wireTime } from './transfer.ts';

type Time = Reading<ServiceInstant>;
function stamp(time: Time) {
  return {value:wireTime(time.value),evidence:time.evidence};
}

function leg(id: string, from: string, to: string, start: Time, end: Time,
  mode: Mode = 'walk', provider = 'label:walk', identity: Incomplete|null = null, cost: Component|null = null) {
  return {id,from,to,departure:stamp(start),arrival:stamp(end),mode,provider,identity,cost,
    progress:defaults.progress,tracking:defaults.tracking,reservation:defaults.reservation,lock:null};
}

// Recompute the recorded comparison in a fresh session. No edit, selected result or prior session is accepted.
export function assembleSample(sample: Sample, journeyId: unknown, requestId: unknown) {
  const calculated = plan(sample);
  if (!calculated.ok) return calculated;
  const view = calculated.value;
  const {first,primary,arrival,metroFare,intercityFare} = view;
  if (!primary || !arrival.planning || arrival.mode !== 'comparison') return fail('no_recorded_path');
  const p = sample.places;
  const entrance = reading(addSeconds(first.leaveBy.value,first.streetWalk.value),'sample:walk_start');
  const origin = reading(addSeconds(arrival.planning.value,view.transferWalk.value),'sample:walk_transfer');
  const legs = [
    leg('leg:walk_start',p.start,p.pun,first.leaveBy,entrance),
    leg('leg:metro',p.pun,p.mgb,first.metroDeparture,first.metroArrival,
      'metro','operator:sample_metro',sample.metro.identity,metroFare.component),
    leg('leg:walk_metro',p.mgb,p.terminal,first.metroArrival,first.terminal),
    leg('leg:intercity',p.terminal,p.drop,view.intercityDeparture,arrival.planning,
      'intercity_bus','operator:sample_listing',sample.intercity.identity,intercityFare.component),
    leg('leg:walk_transfer',p.drop,p.origin,arrival.planning,origin),
    leg('leg:onward',p.origin,p.stop,primary.departure,primary.stop,
      'local_bus','operator:sample_onward',primary.identity,primary.fare.component),
    leg('leg:walk_end',p.stop,p.gate,primary.stop,primary.gate)
  ];
  const created = applyCommand(newSession(),{op:'create',journeyId,requestId,expectedRevision:0,legs});
  if (!created.ok) return created;
  const {session,response} = created.value;
  if (response.outcome === 'rejected') return fail(response.reason);
  const journey = response.currentJourney;
  if (!journey) return fail('no_recorded_path');
  const total = journeyTotal(journey);
  if (!total.ok) return total;
  return ok(Object.freeze({session,journey,total:total.value,fares:Object.freeze([metroFare,intercityFare,primary.fare]),
    label:view.label,unverified:view.unverified}));
}

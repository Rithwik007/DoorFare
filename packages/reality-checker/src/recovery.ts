import { addSeconds, align, canTransfer, checkCalendar, compareInstants, roundWalk, seconds, subtractSeconds } from '@doorfare/core';
import type { Journey, Leg, Onward, Sample, ServiceInstant } from '@doorfare/core';

// Disruption recovery for the recorded corridor (Task 19, decision 0014).
//
// The traveller reports that the intercity bus is running late by a whole number of seconds.
// The booked bus itself is never changed: its scheduled times and its lock stay byte for byte.
// What can change are the three unlocked legs after it: the transfer walk, the local bus and the
// final walk. They change together as one replacement set, because moving the local bus moves the
// final walk too. All arithmetic is core's; proposals are ranked by earliest gate arrival
// (= earliest qualifying departure, since the final walk is fixed), then lower fare.

export const recoveryCodes = Object.freeze(['no_change_needed','proposals','no_continuation','locked_at_risk'] as const);
export type RecoveryError = 'journey_mismatch'|'invalid_delay'|'invalid_sample';
type Wire = Readonly<{day:string;seconds:string}>;
const wire = (t:ServiceInstant):Wire => Object.freeze({day:t.day,seconds:t.seconds.toJSON()});
const copy = <T>(v:T):T => JSON.parse(JSON.stringify(v)) as T;

export type RecoveryProposal = Readonly<{
  rank:number; optionRef:string; route:string; departure:Wire; stop:Wire; gate:Wire;
  gateDelaySeconds:string; farePaise:number;
  replacements:readonly Readonly<{legId:string;replacement:unknown}>[];
}>;
export type Recovery = Readonly<
  | {code:'no_change_needed'; delaySeconds:number; slackSeconds:string; arrival:Wire}
  | {code:'proposals'; delaySeconds:number; arrival:Wire; proposals:readonly RecoveryProposal[]}
  | {code:'no_continuation'; delaySeconds:number; arrival:Wire}
  | {code:'locked_at_risk'; delaySeconds:number; arrival:Wire; lockedLegIds:readonly string[]}
>;

// Signed seconds from a to b on one service-day axis.
function between(a:ServiceInstant, b:ServiceInstant):string|null {
  const later = compareInstants(b,a) >= 0;
  const axis = align(a,b);
  const gap = subtractSeconds({day:axis.day,seconds:later ? axis.right : axis.left}, later ? axis.left : axis.right);
  return gap.ok ? (later || gap.value.seconds.toJSON() === '0' ? '' : '-')+gap.value.seconds.toJSON() : null;
}

export function proposeRecovery(journey:Journey, sample:Sample, options:Readonly<{delaySeconds:number; limit?:number}>):
  Readonly<{ok:true;value:Recovery}|{ok:false;error:RecoveryError}> {
  const {delaySeconds} = options;
  if (!Number.isSafeInteger(delaySeconds) || delaySeconds < 1 || delaySeconds > 6*3600) return {ok:false,error:'invalid_delay'};
  const byId = (id:string) => journey.legs.find(l => l.id === id);
  const bus = byId('leg:intercity'), walk = byId('leg:walk_transfer'), local = byId('leg:onward'), end = byId('leg:walk_end');
  if (!bus?.arrival || !walk || !local?.departure || !end?.arrival || bus.mode !== 'intercity_bus' || local.mode !== 'local_bus')
    return {ok:false,error:'journey_mismatch'};
  const delay = seconds(delaySeconds), transferWalk = roundWalk(sample.walks.transfer), finalWalk = roundWalk(sample.walks.end);
  if (!delay.ok || !transferWalk.ok || !finalWalk.ok) return {ok:false,error:'invalid_sample'};
  const arrival = addSeconds(bus.arrival.value, delay.value);
  const allowance = sample.allowance;

  // Still catchable: no change, and say how much slack is left.
  if (canTransfer(arrival, allowance, local.departure.value)) {
    const slack = between(addSeconds(arrival, allowance), local.departure.value);
    if (slack === null) return {ok:false,error:'invalid_sample'};
    return {ok:true,value:Object.freeze({code:'no_change_needed',delaySeconds,slackSeconds:slack,arrival:wire(arrival)})};
  }
  // A lock on any leg that would have to move: never touch it, warn instead.
  const locked = [walk,local,end].filter(l => l.lock !== null).map(l => l.id);
  if (locked.length) return {ok:true,value:Object.freeze({code:'locked_at_risk',delaySeconds,arrival:wire(arrival),lockedLegIds:Object.freeze(locked)})};

  const rows = sample.onward
    .filter((row:Onward) => checkCalendar(row.day,row.mask).ok && canTransfer(arrival, allowance, row.departure))
    .sort((a,b) => compareInstants(a.departure,b.departure) || a.fare - b.fare)
    .slice(0, options.limit ?? 3);
  if (!rows.length) return {ok:true,value:Object.freeze({code:'no_continuation',delaySeconds,arrival:wire(arrival)})};

  const reported = {basis:'estimated',source:'policy:reported_delay',observedAt:null} as const;
  const proposals = rows.map((row,i):RecoveryProposal|null => {
    const ref = row.identity.reference;
    const scheduled = {basis:'scheduled',source:ref,observedAt:null} as const;
    const gate = addSeconds(row.arrival, finalWalk.value);
    const late = between(end.arrival?.value ?? gate, gate);
    if (late === null) return null;
    const legs = (old:Leg, patch:Record<string,unknown>) => Object.freeze({legId:old.id,replacement:Object.freeze({...copy(old),...patch})});
    return Object.freeze({rank:i+1,optionRef:ref,route:row.route,departure:wire(row.departure),stop:wire(row.arrival),gate:wire(gate),
      gateDelaySeconds:late,farePaise:row.fare,replacements:Object.freeze([
        legs(walk,{departure:{value:wire(arrival),evidence:reported},
          arrival:{value:wire(addSeconds(arrival,transferWalk.value)),evidence:copy(walk.arrival?.evidence ?? reported)}}),
        legs(local,{identity:copy(row.identity),departure:{value:wire(row.departure),evidence:scheduled},
          arrival:{value:wire(row.arrival),evidence:scheduled},
          cost:local.cost ? {...copy(local.cost),source:ref,amount:{kind:'exact',paise:row.fare}} : null}),
        legs(end,{departure:{value:wire(row.arrival),evidence:scheduled},arrival:{value:wire(gate),evidence:copy(end.arrival?.evidence ?? reported)}})
      ])});
  });
  if (proposals.some(p => p === null)) return {ok:false,error:'invalid_sample'};
  return {ok:true,value:Object.freeze({code:'proposals',delaySeconds,arrival:wire(arrival),
    proposals:Object.freeze(proposals as RecoveryProposal[])})};
}

import { compareInstants, parseService, subtractSeconds, align } from '@doorfare/core';
import type { Journey, ServiceInstant } from '@doorfare/core';

// Progress engine (Milestone 5, P2; decision 0030). Pure: a saved journey plus the traveller's own
// progress reports in, a status out. No location is read here or anywhere: a report is a manual
// "I started this leg" or "I finished this leg" at a service time (decision 0015 allows manual
// progress without consent, a stop file or a signal). The output is what 0015 permits to leave a
// tracking component: the current leg, seconds behind plan, a bounded walking-pace multiplier and
// the age of the last report.

export type ProgressReport = Readonly<{legId:string; event:'started'|'finished'; at:Readonly<{day:string;seconds:string}>}>;
export type ProgressOptions = Readonly<{
  now?:Readonly<{day:string;seconds:string}>|null;   // for the age of the last report
  minPaceSamples?:number;                              // walks needed before a pace is reported (default 2)
  maxPace?:readonly [number,number];                   // upper bound on the multiplier (default 2/1)
  toleranceSeconds?:number;                            // within this, "on plan" (default 60, assumed)
  minPace?:readonly [number,number];                   // lower bound (default 1/2)
}>;
export type ProgressError = 'report_shape'|'unknown_leg'|'report_order'|'report_time'|'leg_untimed';
export type Progress = Readonly<{
  status:'not_started'|'on_plan'|'behind'|'ahead';
  currentLegId:string|null; lastEvent:'started'|'finished'|null;
  secondsBehind:string|null;                 // signed: positive is behind plan
  ageSeconds:string|null;                    // since the last report, when `now` is given
  pace:Readonly<{multiplier:readonly [number,number]|null; samples:number; label:'unknown'|'measured'}>;
  intercityArrivalDelaySeconds:string|null;  // set once the overnight bus is reported finished late
}>;

const gcd = (a:number,b:number):number => b ? gcd(b,a%b) : a;
function signed(from:ServiceInstant, to:ServiceInstant):string|null {
  const later = compareInstants(to,from) >= 0, axis = align(from,to);
  const gap = subtractSeconds({day:axis.day,seconds:later ? axis.right : axis.left}, later ? axis.left : axis.right);
  if (!gap.ok) return null;
  const s = gap.value.seconds.toJSON();
  return later || s === '0' ? s : '-'+s;
}

export function progressStatus(journey:Journey, reports:readonly ProgressReport[], options:ProgressOptions = {}):
  Readonly<{ok:true;value:Progress}|{ok:false;error:ProgressError}> {
  if (!Array.isArray(reports) || reports.length > 64) return {ok:false,error:'report_shape'};
  const order = new Map(journey.legs.map((l,i) => [l.id as string,i]));
  let lastIndex = -1, lastPhase = 1, lastAt:ServiceInstant|null = null;
  const parsed:{leg:number;event:'started'|'finished';at:ServiceInstant}[] = [];
  for (const r of reports) {
    if (!r || typeof r !== 'object' || (r.event !== 'started' && r.event !== 'finished') || typeof r.legId !== 'string')
      return {ok:false,error:'report_shape'};
    const leg = order.get(r.legId);
    if (leg === undefined) return {ok:false,error:'unknown_leg'};
    const at = parseService(r.at);
    if (!at.ok) return {ok:false,error:'report_time'};
    // Reports follow the journey: legs in order, "started" before "finished", time never going back.
    const phase = r.event === 'started' ? 0 : 1;
    if (leg < lastIndex || (leg === lastIndex && phase <= lastPhase) || (lastAt && compareInstants(at.value,lastAt) < 0))
      return {ok:false,error:'report_order'};
    lastIndex = leg; lastPhase = phase; lastAt = at.value;
    parsed.push({leg,event:r.event,at:at.value});
  }

  // Pace: completed walks only, actual over planned, summed then reduced; bounded both ways.
  let actual = 0, planned = 0, samples = 0;
  for (const s of parsed) {
    if (s.event !== 'finished') continue;
    const leg = journey.legs[s.leg], start = parsed.find(p => p.leg === s.leg && p.event === 'started');
    if (!leg || leg.mode !== 'walk' || !start || !leg.departure || !leg.arrival) continue;
    const a = signed(start.at,s.at), p = signed(leg.departure.value,leg.arrival.value);
    if (a === null || p === null || Number(p) <= 0 || Number(a) < 0) continue;
    actual += Number(a); planned += Number(p); samples++;
  }
  const [maxN,maxD] = options.maxPace ?? [2,1], [minN,minD] = options.minPace ?? [1,2];
  let multiplier:readonly [number,number]|null = null;
  if (samples >= (options.minPaceSamples ?? 2) && planned > 0) {
    let n = actual, d = planned;
    if (n*maxD > maxN*d) { n = maxN; d = maxD; }
    if (n*minD < minN*d) { n = minN; d = minD; }
    const g = gcd(n,d) || 1;
    multiplier = Object.freeze([n/g,d/g] as const);
  }
  const pace = Object.freeze({multiplier,samples,label:multiplier ? 'measured' as const : 'unknown' as const});

  const last = parsed.at(-1);
  if (!last) return {ok:true,value:Object.freeze({status:'not_started',currentLegId:null,lastEvent:null,secondsBehind:null,ageSeconds:null,
    pace,intercityArrivalDelaySeconds:null})};
  const leg = journey.legs[last.leg];
  const plannedAt = last.event === 'started' ? leg?.departure?.value : leg?.arrival?.value;
  if (!leg || !plannedAt) return {ok:false,error:'leg_untimed'};
  const behind = signed(plannedAt,last.at);
  if (behind === null) return {ok:false,error:'report_time'};
  const now = options.now ? parseService(options.now) : null;
  const age = now && now.ok ? signed(last.at,now.value) : null;
  const bus = parsed.find(p => journey.legs[p.leg]?.mode === 'intercity_bus' && p.event === 'finished');
  const busLeg = bus ? journey.legs[bus.leg] : undefined;
  const busLate = bus && busLeg?.arrival ? signed(busLeg.arrival.value,bus.at) : null;
  return {ok:true,value:Object.freeze({
    status:Math.abs(Number(behind)) <= (options.toleranceSeconds ?? 60) ? 'on_plan' : behind.startsWith('-') ? 'ahead' : 'behind',
    currentLegId:leg.id, lastEvent:last.event, secondsBehind:behind, ageSeconds:age, pace,
    intercityArrivalDelaySeconds:busLate
  })};
}

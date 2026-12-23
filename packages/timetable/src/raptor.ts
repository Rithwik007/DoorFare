import { flatOf } from './flat.ts';
import type { Timetable } from './types.ts';

// Round-based public transit search (RAPTOR, Delling et al. 2012) over a compiled timetable.
// Integer seconds throughout. Each round adds one vehicle; the result is the Pareto set of
// (arrival time, number of vehicles). Deterministic: ties break on stop and trip order.

export type Ride = Readonly<{kind:'ride'; route:number; headsign:string; from:number; to:number; depart:number; arrive:number; stops:number;
  // Where the vehicle ends its run, for "towards" when the feed names no destination.
  last:number;
  // Which scheduled trip this is, the service day it belongs to (seconds added to its times) and where
  // along its route you ride: enough to look up live updates for it.
  trip:number; dayOffset:number; board:number; alight:number}>;
export type Walk = Readonly<{kind:'walk'; from:number; to:number; depart:number; arrive:number}>;
export type Journey = Readonly<{depart:number; arrive:number; rides:number; legs:readonly (Ride|Walk)[]}>;
export type Query = Readonly<{date:string; from:readonly number[]; to:readonly number[]; departAfter:number;
  maxRides?:number; changeSeconds?:number; walkScale?:readonly [number,number];
  // Service days to look at besides today: long trains board on day 2 or 3 of their run, and an
  // evening search needs tomorrow's early departures. Default: yesterday only (decision 0037).
  daysBack?:number; daysAhead?:number;
  // Any-town rule (decision 0038): the change allowance also applies after walking between two vehicles,
  // except into a railway station, whose walk already includes it, and is `metroChange` onto a metro.
  metroChange?:number;
  // Ignore anything arriving at or after this second: a direct service already does as well.
  arriveBefore?:number;
  // Kinds of service to leave out, for "bus only" or "train only".
  without?:readonly ('metro'|'bus'|'rail'|'other')[]}>;
export type SearchError = 'invalid_date'|'invalid_time'|'no_stops'|'outside_feed'|'invalid_walk';

// Gregorian weekday (0 = Monday) without host date APIs.
function weekday(y:number,m:number,d:number) {
  const t = [0,3,2,5,0,3,5,1,4,6,2,4][m-1] ?? 0;
  if (m < 3) y -= 1;
  return ((y + Math.floor(y/4) - Math.floor(y/100) + Math.floor(y/400) + t + d) % 7 + 6) % 7;
}
export function shiftDate(date:string, by:number) {
  let [y,m,d] = date.split('-').map(Number) as [number,number,number];
  const len = (yy:number,mm:number) => [31,(yy%4 === 0 && yy%100 !== 0) || yy%400 === 0 ? 29 : 28,31,30,31,30,31,31,30,31,30,31][mm-1] ?? 30;
  d += by;
  if (d < 1) { m -= 1; if (m < 1) { m = 12; y -= 1; } d = len(y,m); }
  if (d > len(y,m)) { d = 1; m += 1; if (m > 12) { m = 1; y += 1; } }
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
// A real calendar date in a sensible range, so "31 February" is refused instead of rolling over.
export function realDate(date:string):boolean {
  const m = /^(20\d{2})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const day = Number(m[3]), month = Number(m[2]);
  return month >= 1 && month <= 12 && day >= 1 && (day <= 28 || shiftDate(shiftDate(date,1),-1) === date);
}
export function activeServices(tt:Timetable, date:string):Set<string> {
  const [y,m,d] = date.split('-').map(Number) as [number,number,number];
  const compact = date.replaceAll('-','');
  const wd = weekday(y,m,d);
  const out = new Set<string>();
  for (const [id,s] of Object.entries(tt.services)) {
    const inRange = (!s.start || s.start <= compact) && (!s.end || compact <= s.end);
    if ((inRange && s.days[wd] === 1 && !s.removed.includes(compact)) || s.added.includes(compact)) out.add(id);
  }
  return out;
}

// The same as one flag per service, in the flat index's order with a last slot that is never running.
// A plan asks about the same few dates dozens of times, so the latest dates are remembered.
const flags = new WeakMap<Timetable,Map<string,Uint8Array>>();
export function runningOn(tt:Timetable, date:string):Uint8Array {
  let known = flags.get(tt);
  if (!known) { known = new Map(); flags.set(tt,known); }
  let on = known.get(date);
  if (!on) {
    const active = activeServices(tt,date);
    on = Uint8Array.from([...flatOf(tt).serviceIds.map(id => active.has(id) ? 1 : 0),0]);
    if (known.size >= 24) known.delete(known.keys().next().value ?? '');
    known.set(date,on);
  }
  return on;
}

// Each label records the round in which it was made, so labels can be carried forward.
type Label = {kind:'ride';round:number;pattern:number;trip:number;offset:number;board:number;alight:number;from:number}
  | {kind:'walk';round:number;from:number;seconds:number} | {kind:'origin';round:0};

export function search(tt:Timetable, q:Query):Readonly<{ok:true;value:readonly Journey[]}|{ok:false;code:SearchError}> {
  if (!realDate(q.date)) return {ok:false,code:'invalid_date'};
  if (!Number.isSafeInteger(q.departAfter) || q.departAfter < 0 || q.departAfter > 172_800) return {ok:false,code:'invalid_time'};
  // Walking pace: every footpath's seconds × num/den, rounded up. Integers only, 1 ≤ ratio ≤ 3.
  const [num,den] = q.walkScale ?? [1,1];
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den < 1 || den > 12 || num < den || num > 3*den)
    return {ok:false,code:'invalid_walk'};
  const pace = (sec:number) => num === den ? sec : Math.ceil(sec*num/den);
  const n = tt.stops.length;
  const from = q.from.filter(s => s >= 0 && s < n), to = new Set(q.to.filter(s => s >= 0 && s < n));
  if (!from.length || !to.size) return {ok:false,code:'no_stops'};
  const compact = q.date.replaceAll('-','');
  if ((tt.feed.validFrom && compact < tt.feed.validFrom) || (tt.feed.validTo && compact > tt.feed.validTo)) return {ok:false,code:'outside_feed'};
  const f = flatOf(tt), {stops:ps,arr:A,dep:D,callAt,callPattern,callPos,walkAt,walkTo,walkSeconds} = f;
  const back = q.daysBack ?? 1, ahead = q.daysAhead ?? 0;
  if (![back,ahead].every(v => Number.isSafeInteger(v) && v >= 0 && v <= 6)) return {ok:false,code:'invalid_time'};
  // [offset added to a trip's times, services running on that service day]: today, then back, then ahead.
  const running:{offset:number;on:Uint8Array}[] = [{offset:0,on:runningOn(tt,q.date)}];
  for (let d = 1, on = q.date; d <= back; d++) { on = shiftDate(on,-1); running.push({offset:-86_400*d,on:runningOn(tt,on)}); }
  for (let d = 1, on = q.date; d <= ahead; d++) { on = shiftDate(on,1); running.push({offset:86_400*d,on:runningOn(tt,on)}); }
  const without = new Set<string>(q.without ?? []);
  // 120 s to change between vehicles at one stop: assumed placeholder (decision 0024).
  const rounds = (q.maxRides ?? 4)+1, change = q.changeSeconds ?? 120;
  const INF = Number.MAX_SAFE_INTEGER;
  const best = new Float64Array(n).fill(INF);
  const tau:Float64Array[] = [], labels:(Label|undefined)[][] = [];
  const start = new Float64Array(n).fill(INF), startLabel:(Label|undefined)[] = new Array(n);
  let marked = new Set<number>();
  for (const s of from) { start[s] = q.departAfter; startLabel[s] = {kind:'origin',round:0}; best[s] = q.departAfter; marked.add(s); }
  for (const s of from) for (let w = walkAt[s] ?? 0; w < (walkAt[s+1] ?? 0); w++) {
    const b = walkTo[w] ?? 0, sec = pace(walkSeconds[w] ?? 0), t = q.departAfter+sec;
    if (t < (start[b] ?? INF)) { start[b] = t; startLabel[b] = {kind:'walk',round:0,from:s,seconds:sec}; best[b] = Math.min(best[b] ?? INF,t); marked.add(b); }
  }
  tau.push(start); labels.push(startLabel);

  for (let k = 1; k < rounds && marked.size; k++) {
    const prev = tau[k-1] ?? start;
    const cur = prev.slice(), lab:(Label|undefined)[] = [...(labels[k-1] ?? [])];
    let bound = q.arriveBefore ?? INF;
    for (const t of to) bound = Math.min(bound,best[t] ?? INF);
    const queue = new Map<number,number>();
    for (const s of marked) for (let c = callAt[s] ?? 0; c < (callAt[s+1] ?? 0); c++) {
      const pi = callPattern[c] ?? 0, pos = callPos[c] ?? 0;
      if (without.size && without.has(f.modes[f.route[pi] ?? -1] ?? 'other')) continue;
      const was = queue.get(pi);
      if (was === undefined || pos < was) queue.set(pi,pos);
    }
    const improved = new Set<number>(), before = labels[k-1] ?? [];
    for (const [pi,first] of queue) {
      const len = f.stopCount[pi] ?? 0, sBase = f.stopAt[pi] ?? 0, tBase = f.timeAt[pi] ?? 0, count = f.tripCount[pi] ?? 0, svc = f.tripAt[pi] ?? 0;
      // Trips never overtake, so the first trip starts and the last trip ends the pattern's day.
      const opens = D[tBase] ?? 0, closes = A[tBase+count*len-1] ?? 0;
      const boarding = f.modes[f.route[pi] ?? -1], allow = q.metroChange !== undefined && boarding === 'metro' ? q.metroChange : change;
      for (const {offset,on} of running) {
        if (closes+offset < q.departAfter || opens+offset >= bound) continue;
        let trip = -1, row = 0, boardPos = -1, boardStop = -1;
        for (let i = first; i < len; i++) {
          const s = ps[sBase+i] ?? 0;
          if (trip >= 0) {
            const arr = (A[row+i] ?? 0)+offset;
            if (arr < (best[s] ?? INF) && arr < bound) {
              cur[s] = arr; best[s] = arr; improved.add(s);
              if (to.has(s)) bound = arr;
              lab[s] = {kind:'ride',round:k,pattern:pi,trip,offset,board:boardPos,alight:i,from:boardStop};
            }
          }
          const ready = prev[s] ?? INF;
          if (ready === INF) continue;
          // Catching an earlier trip is only possible if we are here before the current one leaves.
          if (trip >= 0 && (D[row+i] ?? 0)+offset < ready) continue;
          const came = before[s], walked = q.metroChange !== undefined && came?.kind === 'walk' && came.round > 0
            && !(boarding === 'rail' && tt.stops[came.from]?.mode !== 'rail');
          const need = ready + (came?.kind === 'ride' || walked ? allow : 0) - offset;
          // Earliest trip leaving this stop at or after `need` (binary search), then the first that runs that day.
          let lo = 0, hi = trip < 0 ? count : trip;
          while (lo < hi) { const mid = (lo+hi) >> 1; if ((D[tBase+mid*len+i] ?? 0) >= need) hi = mid; else lo = mid+1; }
          const end = trip < 0 ? count : trip;
          while (lo < end && !on[f.service[svc+lo] ?? -1]) lo++;
          if (lo < end) { trip = lo; row = tBase+lo*len; boardPos = i; boardStop = s; }
        }
      }
    }
    // One walking hop after riding.
    // For any-town trips a stop just reached on foot starts no second walk: two links in a row made hikes
    // of 48 minutes (decision 0042).
    for (const s of [...improved]) if (q.metroChange === undefined || lab[s]?.kind !== 'walk') for (let w = walkAt[s] ?? 0; w < (walkAt[s+1] ?? 0); w++) {
      const b = walkTo[w] ?? 0, sec = pace(walkSeconds[w] ?? 0), t = (cur[s] ?? INF)+sec;
      if (t < Math.min(cur[b] ?? INF, best[b] ?? INF)) { cur[b] = t; best[b] = t; lab[b] = {kind:'walk',round:k,from:s,seconds:sec}; improved.add(b); }
    }
    tau.push(cur); labels.push(lab);
    marked = improved;
  }

  // Pareto set over rounds: keep a journey only if it arrives strictly earlier than all with fewer rides.
  const out:Journey[] = [];
  let bar = INF;
  for (let k = 1; k < tau.length; k++) {
    let target = -1, time = INF;
    for (const t of to) { const v = tau[k]?.[t] ?? INF; if (v < time || (v === time && t < target)) { time = v; target = t; } }
    if (target < 0 || time >= bar) continue;
    const legs:(Ride|Walk)[] = [];
    let s = target, round = k, guard = 0;
    while (guard++ < 64) {
      const l = labels[round]?.[s];
      if (!l || l.kind === 'origin') break;
      round = l.round;
      if (l.kind === 'walk') {
        const arrive = tau[round]?.[s] ?? 0;
        legs.push({kind:'walk',from:l.from,to:s,depart:arrive-l.seconds,arrive});
        s = l.from;
        continue;
      }
      const row = (f.timeAt[l.pattern] ?? 0)+l.trip*(f.stopCount[l.pattern] ?? 0);
      legs.push({kind:'ride',route:f.route[l.pattern] ?? 0,headsign:tt.patterns[l.pattern]?.headsign?.(l.trip) ?? tt.patterns[l.pattern]?.trips[l.trip]?.headsign ?? '',from:l.from,to:s,
        depart:(D[row+l.board] ?? 0)+l.offset,arrive:(A[row+l.alight] ?? 0)+l.offset,stops:l.alight-l.board,
        last:ps[(f.stopAt[l.pattern] ?? 0)+(f.stopCount[l.pattern] ?? 1)-1] ?? s,
        trip:(f.tripAt[l.pattern] ?? 0)+l.trip,dayOffset:l.offset,board:l.board,alight:l.alight});
      s = l.from; round -= 1;
    }
    legs.reverse();
    const rides = legs.filter(x => x.kind === 'ride').length;
    if (!rides || !from.includes(legs[0]?.kind === 'walk' ? legs[0].from : (legs[0] as Ride|undefined)?.from ?? -1)) continue;
    // Start the first walk just in time for the first vehicle, not at the query time.
    const [w,r1] = legs;
    if (w?.kind === 'walk' && r1?.kind === 'ride') legs[0] = {...w,depart:r1.depart-(w.arrive-w.depart),arrive:r1.depart};
    out.push({depart:legs[0]?.depart ?? q.departAfter,arrive:time,rides,legs});
    bar = time;
  }
  return {ok:true,value:out};
}

// Latest departure (whole minutes) from `from` that still reaches `to` by `deadline`, searched
// over the `windowSeconds` before it. Earliest arrival never decreases as the start moves later,
// so a binary search over minutes is exact at minute resolution. Null when nothing makes it.
export function latestStart(tt:Timetable, q:Readonly<{date:string; from:readonly number[]; to:readonly number[];
  deadline:number; windowSeconds?:number; walkScale?:readonly [number,number]}>):Readonly<{ok:true;value:number|null}|{ok:false;code:SearchError}> {
  const arrives = (t:number) => {
    const r = search(tt,{date:q.date,from:q.from,to:q.to,departAfter:t,...(q.walkScale ? {walkScale:q.walkScale} : {})});
    if (!r.ok) return r;
    return {ok:true as const,value:r.value.reduce((m,j) => Math.min(m,j.arrive),Number.MAX_SAFE_INTEGER)};
  };
  let lo = Math.max(0,Math.floor((q.deadline-(q.windowSeconds ?? 14_400))/60)), hi = Math.floor(q.deadline/60);
  const first = arrives(lo*60);
  if (!first.ok) return first;
  if (first.value > q.deadline) return {ok:true,value:null};
  while (lo < hi) {
    const mid = Math.ceil((lo+hi)/2);
    const r = arrives(mid*60);
    if (!r.ok) return r;
    if (r.value <= q.deadline) lo = mid; else hi = mid-1;
  }
  return {ok:true,value:lo*60};
}

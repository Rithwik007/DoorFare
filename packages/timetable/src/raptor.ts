import type { Timetable } from './types.ts';

// Round-based public transit search (RAPTOR, Delling et al. 2012) over a compiled timetable.
// Integer seconds throughout. Each round adds one vehicle; the result is the Pareto set of
// (arrival time, number of vehicles). Deterministic: ties break on stop and trip order.

export type Ride = Readonly<{kind:'ride'; route:number; headsign:string; from:number; to:number; depart:number; arrive:number; stops:number}>;
export type Walk = Readonly<{kind:'walk'; from:number; to:number; depart:number; arrive:number}>;
export type Journey = Readonly<{depart:number; arrive:number; rides:number; legs:readonly (Ride|Walk)[]}>;
export type Query = Readonly<{date:string; from:readonly number[]; to:readonly number[]; departAfter:number;
  maxRides?:number; changeSeconds?:number; walkScale?:readonly [number,number]}>;
export type SearchError = 'invalid_date'|'invalid_time'|'no_stops'|'outside_feed'|'invalid_walk';

type Index = {byStop:number[][]; walks:[number,number][][]};
const cache = new WeakMap<Timetable,Index>();
function index(tt:Timetable):Index {
  const hit = cache.get(tt);
  if (hit) return hit;
  const byStop:number[][] = tt.stops.map(() => []);
  tt.patterns.forEach((p,pi) => p.stops.forEach(s => { const list = byStop[s]; if (list && list.at(-1) !== pi) list.push(pi); }));
  const walks:[number,number][][] = tt.stops.map(() => []);
  for (const [a,b,s] of tt.footpaths) walks[a]?.push([b,s]);
  const built = {byStop,walks};
  cache.set(tt,built);
  return built;
}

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

// Each label records the round in which it was made, so labels can be carried forward.
type Label = {kind:'ride';round:number;pattern:number;trip:number;offset:number;board:number;alight:number;from:number}
  | {kind:'walk';round:number;from:number;seconds:number} | {kind:'origin';round:0};

export function search(tt:Timetable, q:Query):Readonly<{ok:true;value:readonly Journey[]}|{ok:false;code:SearchError}> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date)) return {ok:false,code:'invalid_date'};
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
  const {byStop,walks} = index(tt);
  const today = activeServices(tt,q.date), yesterday = activeServices(tt,shiftDate(q.date,-1));
  // 120 s to change between vehicles at one stop: assumed placeholder (decision 0024).
  const rounds = (q.maxRides ?? 4)+1, change = q.changeSeconds ?? 120;
  const INF = Number.MAX_SAFE_INTEGER;
  const best = new Array<number>(n).fill(INF);
  const tau:number[][] = [], labels:(Label|undefined)[][] = [];
  const start = new Array<number>(n).fill(INF), startLabel:(Label|undefined)[] = new Array(n);
  let marked = new Set<number>();
  for (const s of from) { start[s] = q.departAfter; startLabel[s] = {kind:'origin',round:0}; best[s] = q.departAfter; marked.add(s); }
  for (const s of from) for (const [b,raw] of walks[s] ?? []) {
    const sec = pace(raw), t = q.departAfter+sec;
    if (t < (start[b] ?? INF)) { start[b] = t; startLabel[b] = {kind:'walk',round:0,from:s,seconds:sec}; best[b] = Math.min(best[b] ?? INF,t); marked.add(b); }
  }
  tau.push(start); labels.push(startLabel);

  // Trips active for this query: today's at offset 0, yesterday's past-midnight part shifted back a day.
  const trips = (pi:number) => {
    const p = tt.patterns[pi];
    const lanes:{offset:number;list:number[]}[] = [{offset:0,list:[]},{offset:-86_400,list:[]}];
    p?.trips.forEach((t,ti) => {
      if (today.has(t.service)) lanes[0]?.list.push(ti);
      if (yesterday.has(t.service) && (t.arr.at(-1) ?? 0) >= 86_400) lanes[1]?.list.push(ti);
    });
    return lanes;
  };
  const lanesCache = new Map<number,ReturnType<typeof trips>>();

  for (let k = 1; k < rounds && marked.size; k++) {
    const prev = tau[k-1] ?? start;
    const cur = [...prev], lab:(Label|undefined)[] = [...(labels[k-1] ?? [])];
    let bound = INF;
    for (const t of to) bound = Math.min(bound,best[t] ?? INF);
    const queue = new Map<number,number>();
    for (const s of marked) for (const pi of byStop[s] ?? []) {
      const pos = tt.patterns[pi]?.stops.indexOf(s) ?? -1;
      const was = queue.get(pi);
      if (pos >= 0 && (was === undefined || pos < was)) queue.set(pi,pos);
    }
    const improved = new Set<number>();
    for (const [pi,first] of queue) {
      const p = tt.patterns[pi];
      if (!p) continue;
      let lanes = lanesCache.get(pi);
      if (!lanes) { lanes = trips(pi); lanesCache.set(pi,lanes); }
      for (const {offset,list} of lanes) {
        if (!list.length) continue;
        let trip = -1, boardPos = -1, boardStop = -1;
        for (let i = first; i < p.stops.length; i++) {
          const s = p.stops[i] ?? -1;
          const tr = trip >= 0 ? p.trips[list[trip] ?? -1] : undefined;
          if (tr) {
            const arr = (tr.arr[i] ?? 0)+offset;
            if (arr < Math.min(best[s] ?? INF, bound)) {
              cur[s] = arr; best[s] = arr; improved.add(s);
              if (to.has(s)) bound = Math.min(bound,arr);
              lab[s] = {kind:'ride',round:k,pattern:pi,trip:list[trip] ?? -1,offset,board:boardPos,alight:i,from:boardStop};
            }
          }
          const ready = prev[s] ?? INF;
          if (ready === INF) continue;
          const need = ready + (labels[k-1]?.[s]?.kind === 'ride' ? change : 0);
          // Earliest trip at this stop departing at or after `need` (binary search; FIFO lane).
          let lo = 0, hi = list.length;
          while (lo < hi) { const mid = (lo+hi) >> 1; if (((p.trips[list[mid] ?? 0]?.dep[i] ?? 0)+offset) >= need) hi = mid; else lo = mid+1; }
          if (lo < list.length && (trip < 0 || lo < trip)) { trip = lo; boardPos = i; boardStop = s; }
        }
      }
    }
    // One walking hop after riding.
    for (const s of [...improved]) for (const [b,raw] of walks[s] ?? []) {
      const sec = pace(raw), t = (cur[s] ?? INF)+sec;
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
      const p = tt.patterns[l.pattern], tr = p?.trips[l.trip];
      if (!p || !tr) break;
      legs.push({kind:'ride',route:p.route,headsign:tr.headsign,from:l.from,to:s,
        depart:(tr.dep[l.board] ?? 0)+l.offset,arrive:(tr.arr[l.alight] ?? 0)+l.offset,stops:l.alight-l.board});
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

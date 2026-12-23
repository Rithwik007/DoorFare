import type { Route, Timetable } from './types.ts';

// The search's own view of a timetable: one block of Int32 numbers per field, no object per trip.
// A binary pack hands its arrays over as they are; a parsed or freshly compiled timetable is
// flattened once on first use (decision 0037).
export type Flat = Readonly<{
  route:Int32Array; stopAt:Int32Array; stopCount:Int32Array; tripAt:Int32Array; tripCount:Int32Array; timeAt:Int32Array;
  stops:Int32Array; service:Int32Array; arr:Int32Array; dep:Int32Array; serviceIds:readonly string[]; modes:readonly Route['mode'][];
  // Patterns calling at stop s: callPattern/callPos[callAt[s] .. callAt[s+1]), pattern order, first call only.
  callAt:Int32Array; callPattern:Int32Array; callPos:Int32Array;
  // Walks from stop s: walkTo/walkSeconds[walkAt[s] .. walkAt[s+1]).
  walkAt:Int32Array; walkTo:Int32Array; walkSeconds:Int32Array;
  // Two hash words per trip and one stop_sequence per pattern stop, for networks with live updates.
  keys?:Int32Array; seqs?:Int32Array;
}>;
export type Raw = Readonly<{pat:Int32Array; stops:Int32Array; service:Int32Array; arr:Int32Array; dep:Int32Array; walks:Int32Array; serviceIds:readonly string[]; keys?:Int32Array; seqs?:Int32Array}>;
const cache = new WeakMap<Timetable,Flat>(), raws = new WeakMap<Timetable,Raw>();
export const attachRaw = (tt:Timetable, raw:Raw) => { raws.set(tt,raw); };

export function rawOf(tt:Timetable):Raw {
  const given = raws.get(tt);
  if (given) return given;
  const serviceIds = Object.keys(tt.services), sid = new Map(serviceIds.map((s,i) => [s,i]));
  const trips = tt.patterns.reduce((n,p) => n+p.trips.length,0), times = tt.patterns.reduce((n,p) => n+p.trips.length*p.stops.length,0);
  const pat = new Int32Array(tt.patterns.length*3), stops = Int32Array.from(tt.patterns.flatMap(p => [...p.stops]));
  const service = new Int32Array(trips), arr = new Int32Array(times), dep = new Int32Array(times), walks = new Int32Array(tt.footpaths.length*3);
  const live = tt.patterns.some(p => p.seq), keys = new Int32Array(live ? trips*2 : 0), seqs = new Int32Array(live ? stops.length : 0);
  let t = 0, at = 0, s = 0;
  tt.patterns.forEach((p,i) => {
    pat[i*3] = p.route; pat[i*3+1] = p.stops.length; pat[i*3+2] = p.trips.length;
    if (live) for (let k = 0; k < p.stops.length; k++) seqs[s++] = p.seq?.[k] ?? 0;
    for (const x of p.trips) {
      if (live) { keys[t*2] = x.key?.[0] ?? 0; keys[t*2+1] = x.key?.[1] ?? 0; }
      service[t++] = sid.get(x.service) ?? -1;
      for (let k = 0; k < p.stops.length; k++) { arr[at] = x.arr[k] ?? 0; dep[at++] = x.dep[k] ?? 0; }
    }
  });
  tt.footpaths.forEach((f,i) => { walks[i*3] = f[0]; walks[i*3+1] = f[1]; walks[i*3+2] = f[2]; });
  return {pat,stops,service,arr,dep,walks,serviceIds,...(live ? {keys,seqs} : {})};
}

export function flatOf(tt:Timetable):Flat {
  const hit = cache.get(tt);
  if (hit) return hit;
  const r = rawOf(tt), n = r.pat.length/3, count = tt.stops.length;
  const f = () => new Int32Array(n);
  const route = f(), stopAt = f(), stopCount = f(), tripAt = f(), tripCount = f(), timeAt = f();
  let s = 0, t = 0, v = 0;
  for (let i = 0; i < n; i++) {
    const len = r.pat[i*3+1] ?? 0, trips = r.pat[i*3+2] ?? 0;
    route[i] = r.pat[i*3] ?? 0; stopAt[i] = s; stopCount[i] = len; tripAt[i] = t; tripCount[i] = trips; timeAt[i] = v;
    s += len; t += trips; v += len*trips;
  }
  // Two passes over the calls: count, then fill in pattern order.
  const last = new Int32Array(count).fill(-1), callAt = new Int32Array(count+1);
  const calls = (use:(stop:number,pattern:number,pos:number)=>void) => {
    last.fill(-1);
    for (let i = 0; i < n; i++) for (let k = 0; k < (stopCount[i] ?? 0); k++) {
      const stop = r.stops[(stopAt[i] ?? 0)+k] ?? 0;
      if (last[stop] !== i) { last[stop] = i; use(stop,i,k); }
    }
  };
  calls(stop => { callAt[stop+1] = (callAt[stop+1] ?? 0)+1; });
  for (let i = 0; i < count; i++) callAt[i+1] = (callAt[i+1] ?? 0)+(callAt[i] ?? 0);
  const callPattern = new Int32Array(callAt[count] ?? 0), callPos = new Int32Array(callAt[count] ?? 0), fill = callAt.slice();
  calls((stop,p,k) => { const at = fill[stop] ?? 0; fill[stop] = at+1; callPattern[at] = p; callPos[at] = k; });
  const walkAt = new Int32Array(count+1), links = r.walks.length/3, walkTo = new Int32Array(links), walkSeconds = new Int32Array(links);
  for (let i = 0; i < links; i++) { const a = r.walks[i*3] ?? 0; walkAt[a+1] = (walkAt[a+1] ?? 0)+1; }
  for (let i = 0; i < count; i++) walkAt[i+1] = (walkAt[i+1] ?? 0)+(walkAt[i] ?? 0);
  const wf = walkAt.slice();
  for (let i = 0; i < links; i++) { const a = r.walks[i*3] ?? 0, at = wf[a] ?? 0; wf[a] = at+1; walkTo[at] = r.walks[i*3+1] ?? 0; walkSeconds[at] = r.walks[i*3+2] ?? 0; }
  const built:Flat = {route,stopAt,stopCount,tripAt,tripCount,timeAt,stops:r.stops,service:r.service,arr:r.arr,dep:r.dep,serviceIds:r.serviceIds,
    modes:tt.routes.map(x => x.mode),callAt,callPattern,callPos,walkAt,walkTo,walkSeconds,...(r.keys && r.seqs ? {keys:r.keys,seqs:r.seqs} : {})};
  cache.set(tt,built);
  return built;
}

import { flatOf } from './flat.ts';
import { activeServices, shiftDate } from './raptor.ts';
import type { Timetable } from './types.ts';

// Every direct service from one set of stops to another whose departure falls on `date`
// (decision 0037). Trips from earlier service days count when they reach the stop that date.
export type Departure = Readonly<{route:number; pattern:number; headsign:string; from:number; to:number; last:number; depart:number; arrive:number; stops:number;
  trip:number; dayOffset:number; board:number; alight:number}>;
export function departures(tt:Timetable, q:Readonly<{date:string; from:readonly number[]; to:readonly number[]; mode?:'metro'|'bus'|'rail'|'other'}>):readonly Departure[] {
  const f = flatOf(tt), to = new Set(q.to), out:Departure[] = [], seen = new Set<string>();
  const days:[number,Uint8Array][] = [];
  for (let d = 0, on = q.date; d <= 4; d++, on = shiftDate(on,-1)) {
    const running = activeServices(tt,on);
    days.push([-86_400*d,Uint8Array.from([...f.serviceIds.map(id => running.has(id) ? 1 : 0),0])]);
  }
  const done = new Set<number>();
  for (const s of q.from) for (let c = f.callAt[s] ?? 0; c < (f.callAt[s+1] ?? 0); c++) {
    const p = f.callPattern[c] ?? 0;
    if (done.has(p) || (q.mode && f.modes[f.route[p] ?? -1] !== q.mode)) continue;
    done.add(p);
    const len = f.stopCount[p] ?? 0, base = f.stopAt[p] ?? 0, from = new Set(q.from);
    // The last call at the origin before the first later call at the destination.
    let a = -1, b = -1;
    for (let i = 0; i < len; i++) {
      const stop = f.stops[base+i] ?? -1;
      if (from.has(stop)) a = i; else if (a >= 0 && to.has(stop)) { b = i; break; }
    }
    if (a < 0 || b < 0) continue;
    for (let k = 0; k < (f.tripCount[p] ?? 0); k++) {
      const row = (f.timeAt[p] ?? 0)+k*len;
      for (const [offset,on] of days) {
        const depart = (f.dep[row+a] ?? 0)+offset;
        if (depart < 0 || depart >= 86_400 || !on[f.service[(f.tripAt[p] ?? 0)+k] ?? -1]) continue;
        const d = {route:f.route[p] ?? 0,pattern:p,headsign:tt.patterns[p]?.headsign?.(k) ?? tt.patterns[p]?.trips[k]?.headsign ?? '',
          from:f.stops[base+a] ?? 0,to:f.stops[base+b] ?? 0,last:f.stops[base+len-1] ?? 0,depart,arrive:(f.arr[row+b] ?? 0)+offset,stops:b-a,
          trip:(f.tripAt[p] ?? 0)+k,dayOffset:offset,board:a,alight:b};
        const key = d.route+'|'+d.depart+'|'+d.arrive+'|'+d.from+'|'+d.to;
        if (!seen.has(key)) { seen.add(key); out.push(d); }
      }
    }
  }
  return out.sort((x,y) => x.depart-y.depart || x.arrive-y.arrive || x.route-y.route);
}

// How many patterns each operator runs through these stops, trains left out.
export function operatorsAt(tt:Timetable, stops:readonly number[]):Readonly<Record<string,number>> {
  const f = flatOf(tt), seen = new Set<number>(), out:Record<string,number> = {};
  for (const s of stops) for (let c = f.callAt[s] ?? 0; c < (f.callAt[s+1] ?? 0); c++) {
    const p = f.callPattern[c] ?? 0, r = tt.routes[f.route[p] ?? -1];
    if (seen.has(p) || !r || r.mode === 'rail') continue;
    seen.add(p);
    out[r.agency ?? ''] = (out[r.agency ?? ''] ?? 0)+1;
  }
  return out;
}

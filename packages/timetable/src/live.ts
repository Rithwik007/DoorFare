import { flatOf } from './flat.ts';
import type { Timetable } from './types.ts';

// Joining live updates to scheduled trips (decision 0039). A trip is matched only by the operator's own
// trip id, never by place or time. Ids are kept as two independent 32-bit hashes to stay small.
export function tripKey(id:string):readonly [number,number] {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (let i = 0; i < id.length; i++) {
    const c = id.charCodeAt(i);
    a = Math.imul(a^c,0x01000193);
    b = Math.imul(b^c,0x5bd1e995); b ^= b >>> 13;
  }
  return [a|0,b|0];
}
export const keyText = (k:readonly [number,number]):string => k[0]+':'+k[1];

export type TripCalls = Readonly<{key:string|null; route:number; pattern:number; stops:readonly Readonly<{stop:number; seq:number; arrive:number; depart:number}>[]}>;
// One scheduled trip by its number in the timetable: its calls, and its key if its network has live updates.
export function tripCalls(tt:Timetable, trip:number):TripCalls|null {
  const f = flatOf(tt);
  if (!Number.isSafeInteger(trip) || trip < 0 || trip >= f.service.length) return null;
  const a = f.keys?.[trip*2] ?? 0, b = f.keys?.[trip*2+1] ?? 0;
  // Last pattern whose first trip is at or before this one.
  let lo = 0, hi = f.tripAt.length-1;
  while (lo < hi) { const mid = Math.ceil((lo+hi)/2); if ((f.tripAt[mid] ?? 0) <= trip) lo = mid; else hi = mid-1; }
  const len = f.stopCount[lo] ?? 0, base = f.stopAt[lo] ?? 0, row = (f.timeAt[lo] ?? 0)+(trip-(f.tripAt[lo] ?? 0))*len;
  return {key:a || b ? keyText([a,b]) : null,route:f.route[lo] ?? 0,pattern:lo,
    stops:Array.from({length:len},(_,i) => ({stop:f.stops[base+i] ?? 0,seq:f.seqs?.[base+i] ?? 0,arrive:f.arr[row+i] ?? 0,depart:f.dep[row+i] ?? 0}))};
}
// Published walking seconds from one stop to another, 0 for the same stop, null if there is no link.
export function walkBetween(tt:Timetable, from:number, to:number):number|null {
  if (from === to) return 0;
  const f = flatOf(tt);
  for (let w = f.walkAt[from] ?? 0; w < (f.walkAt[from+1] ?? 0); w++) if (f.walkTo[w] === to) return f.walkSeconds[w] ?? null;
  return null;
}

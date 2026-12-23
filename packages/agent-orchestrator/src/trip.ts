import { addPaise, formatAmount, formatElapsed, parseAmount, parseSeconds } from '@doorfare/core';
import { findStops, search, stopsNamed } from '@doorfare/timetable';
import type { Journey, Timetable } from '@doorfare/timetable';
import { freeze } from './inputs.ts';

// Trip planning over a compiled public timetable (decision 0024). The timetable package
// does all time arithmetic; this module resolves names, asks for options and renders
// times through core's formatter. People see whole minutes, rounded the safe way:
// departures down, arrivals up (docs/VALIDATION.md #3).

export type TripTime = Readonly<{exact:string; display:string; nextDay:boolean}>;
export type TripLeg = Readonly<
  | {kind:'walk'; from:string; to:string; depart:TripTime; arrive:TripTime; minutes:string; note?:'enter'|'exit'}
  | {kind:'ride'; mode:'metro'|'bus'|'rail'|'other'; route:string; headsign:string; from:string; to:string;
      depart:TripTime; arrive:TripTime; stops:number}>;
// Fare: published zone-pair fares only. `complete` is false when any vehicle has no known fare;
// then `text` is a subtotal of the known part, or Unknown when nothing is known. Never zero for unknown.
export type TripFare = Readonly<{text:string; complete:boolean; paise:number|null}>;
export type TripOption = Readonly<{depart:TripTime; arrive:TripTime; rides:number; legs:readonly TripLeg[]; duration:string; fare:TripFare}>;
export type TripView = Readonly<{feed:Readonly<{name:string; attribution:string; licence:string; validFrom:string; validTo:string; fares:boolean}>;
  from:string; to:string; date:string; after:string; options:readonly TripOption[]}>;
export type TripError = 'unknown_from'|'unknown_to'|'same_stop'|'invalid_date'|'invalid_time'|'outside_feed'|'no_stops'|'no_route';

function clock(seconds:number, way:'down'|'up'):TripTime {
  const nextDay = seconds >= 86_400;
  const s = nextDay ? seconds-86_400 : seconds;
  const exact = parseSeconds(String(s));
  const rounded = parseSeconds(String(way === 'down' ? s - s%60 : s%60 ? s - s%60 + 60 : s));
  if (!exact.ok || !rounded.ok) throw new Error('time');
  return freeze({exact:formatElapsed(exact.value),display:formatElapsed(rounded.value).slice(0,5),nextDay});
}
function minutes(seconds:number) {
  const m = Math.ceil(seconds/60);
  return m < 1 ? 'under a minute' : m === 1 ? '1 min' : m+' min';
}
function span(seconds:number) {
  const m = Math.ceil(seconds/60), h = Math.floor(m/60);
  return h ? h+' h '+(m%60)+' min' : m+' min';
}

// One metro fare per entry and exit: consecutive metro rides joined by a change inside the
// same-named station share a fare (origin zone of the first ride → destination zone of the last).
function fareFor(tt:Timetable, j:Journey):TripFare {
  let total = 0, known = false, complete = true;
  let seg:{from:number;to:number}|null = null;
  const flush = () => {
    if (!seg) return;
    const a = tt.stops[seg.from]?.zone, b = tt.stops[seg.to]?.zone;
    const p = a && b ? tt.fares?.[a+'|'+b] : undefined;
    if (p === undefined) complete = false;
    else { const sum = addPaise(total,p); if (!sum.ok) throw new Error('fare'); total = sum.value as unknown as number; known = true; }
    seg = null;
  };
  for (const l of j.legs) {
    if (l.kind === 'walk') { if (tt.stops[l.from]?.name !== tt.stops[l.to]?.name) flush(); continue; }
    if (tt.routes[l.route]?.mode === 'metro' && tt.fares) { if (seg) seg.to = l.to; else seg = {from:l.from,to:l.to}; continue; }
    flush(); complete = false;
  }
  flush();
  if (!known) return freeze({text:'Unknown',complete:false,paise:null});
  const amount = parseAmount({kind:'exact',paise:total});
  if (!amount.ok) throw new Error('fare');
  return freeze({text:formatAmount(amount.value),complete,paise:total});
}

// A synthetic station walk carries its note; any other leg carries none.
function noteOf(notes:ReadonlyMap<object,'enter'|'exit'>, l:object):{note:'enter'|'exit'}|Record<never,never> {
  const n = notes.get(l);
  return n ? {note:n} : {};
}

// Consecutive walking links read as one walk from the first stop to the last.
function mergeWalks(j:Journey):Journey {
  const legs:Journey['legs'][number][] = [];
  for (const l of j.legs) {
    const prev = legs.at(-1);
    if (l.kind === 'walk' && prev?.kind === 'walk') legs[legs.length-1] = {...prev,to:l.to,arrive:l.arrive};
    else legs.push(l);
  }
  return {...j,legs};
}

// Rounding departures down and arrivals up can make a sub-minute change look impossible
// ("arrive 05:30, bus 05:29"). Where that happens, show both exact clocks instead.
function consistent(o:TripOption):TripOption {
  const legs = o.legs.map(l => ({...l}));
  for (let i = 1; i < legs.length; i++) {
    const a = legs[i-1], b = legs[i];
    if (a && b && a.arrive.display > b.depart.display && a.arrive.display.length === b.depart.display.length) {
      a.arrive = freeze({...a.arrive,display:a.arrive.exact});
      b.depart = freeze({...b.depart,display:b.depart.exact});
    }
  }
  return freeze({...o,legs:legs.map(l => freeze(l))});
}

export function tripStops(tt:Timetable, query:string):readonly string[] {
  return findStops(tt,query,8).map(c => c.name);
}
// Choices with the kinds of service that call there, for the stop picker.
export function tripStopChoices(tt:Timetable, query:string):readonly Readonly<{name:string; modes:readonly string[]}>[] {
  return findStops(tt,query,8).map(c => ({name:c.name,modes:[...c.modes].sort()}));
}

// Walking pace is a closed choice. "slower" makes every walk take 4/3 as long (a pace 25% slower
// than the 1.2 m/s the walking links assume): an assumed placeholder, owned by code (decision 0028).
export type WalkPace = 'standard'|'slower';
export const walkScales:Readonly<Record<WalkPace,readonly [number,number]>> = Object.freeze({standard:[1,1],slower:[4,3]});
export function planTrip(tt:Timetable, q:Readonly<{from:string; to:string; date:string; time:string; options?:number; walk?:WalkPace}>):
  Readonly<{ok:true;value:TripView}|{ok:false;code:TripError}> {
  const from = stopsNamed(tt,q.from), to = stopsNamed(tt,q.to);
  if (!from.length) return {ok:false,code:'unknown_from'};
  if (!to.length) return {ok:false,code:'unknown_to'};
  if (from.some(s => to.includes(s))) return {ok:false,code:'same_stop'};
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(q.time);
  if (!t) return {ok:false,code:'invalid_time'};
  const name = (i:number) => tt.stops[i]?.name.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twd|towards)\s+.*$/i,'') ?? 'Unnamed stop';
  const options:{raw:number;start:number;rides:number;option:TripOption}[] = [];
  const seen = new Set<string>();
  // Starting or ending at a metro station includes getting onto the platform or back to the street.
  const metroOnly = (ids:readonly number[]) => ids.every(i => tt.stops[i]?.mode === 'metro');
  const entry = metroOnly(from) ? tt.access?.entry ?? 0 : 0, exit = metroOnly(to) ? tt.access?.exit ?? 0 : 0;
  let after = Number(t[1])*3600 + Number(t[2])*60 + entry;
  // Successive searches: the next option must leave after the previous option's first vehicle.
  for (let round = 0; round < 6 && options.length < (q.options ?? 4); round++) {
    const r = search(tt,{date:q.date,from,to,departAfter:after,walkScale:walkScales[q.walk ?? 'standard']});
    if (!r.ok) return r.code === 'invalid_date' || r.code === 'outside_feed' || r.code === 'invalid_time' || r.code === 'no_stops'
      ? {ok:false,code:r.code} : {ok:false,code:'no_route'};
    if (!r.value.length) break;
    for (const found of r.value) {
      const notes = new Map<object,'enter'|'exit'>();
      const legs = [...mergeWalks(found).legs];
      const head = legs[0], tail = legs.at(-1);
      if (entry && head) { const w = {kind:'walk' as const,from:head.from,to:head.from,depart:head.depart-entry,arrive:head.depart}; notes.set(w,'enter'); legs.unshift(w); }
      if (exit && tail) { const w = {kind:'walk' as const,from:tail.to,to:tail.to,depart:tail.arrive,arrive:tail.arrive+exit}; notes.set(w,'exit'); legs.push(w); }
      const j = {...found,legs,depart:found.depart-(head ? entry : 0),arrive:found.arrive+(tail ? exit : 0)};
      const key = j.legs.map(l => l.kind+':'+l.depart+':'+l.arrive).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({raw:j.arrive,start:j.depart,rides:j.rides,option:consistent({fare:fareFor(tt,j),depart:clock(j.depart,'down'),arrive:clock(j.arrive,'up'),rides:j.rides,duration:span(j.arrive-j.depart),
        // A walk after a vehicle starts when you get off, so it rounds up like that arrival;
        // only the very first leg (leaving) rounds down.
        legs:j.legs.map((l,i) => l.kind === 'walk'
          ? freeze({kind:'walk' as const,from:name(l.from),to:name(l.to),depart:clock(l.depart,i === 0 ? 'down' : 'up'),arrive:clock(l.arrive,'up'),
              minutes:minutes(l.arrive-l.depart),...noteOf(notes,l)})
          : freeze({kind:'ride' as const,mode:tt.routes[l.route]?.mode ?? 'other',route:tt.routes[l.route]?.short ?? '',headsign:l.headsign,
              from:name(l.from),to:name(l.to),depart:clock(l.depart,'down'),arrive:clock(l.arrive,'up'),stops:l.stops}))})});
    }
    const firstRide = r.value.map(j => j.legs.find(l => l.kind === 'ride')?.depart ?? Infinity).reduce((a,b) => Math.min(a,b),Infinity);
    if (!Number.isFinite(firstRide)) break;
    after = firstRide + 1;
  }
  if (!options.length) return {ok:false,code:'no_route'};
  // Drop options a later-or-equal departure beats on arrival (leaving earlier only to arrive later
  // is never useful), then earliest arrival first; fewer vehicles break ties.
  const useful = options.filter(a => !options.some(b => b !== a && b.start >= a.start && b.raw <= a.raw
    && (b.start > a.start || b.raw < a.raw || b.rides < a.rides)));
  const best = useful.sort((a,b) => a.raw-b.raw || a.rides-b.rides).slice(0,q.options ?? 4).map(o => o.option);
  return {ok:true,value:freeze({feed:freeze({name:tt.feed.name,attribution:tt.feed.attribution,licence:tt.feed.licence,
    validFrom:tt.feed.validFrom,validTo:tt.feed.validTo,fares:!!tt.fares}),from:q.from,to:q.to,date:q.date,after:q.time,options:best})};
}

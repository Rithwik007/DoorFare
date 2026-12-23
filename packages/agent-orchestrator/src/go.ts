import { addPaise, formatAmount, formatElapsed, parseAmount, parseSeconds } from '@doorfare/core';
import { departures, operatorsAt, search, tripCalls, shiftDate, tidy } from '@doorfare/timetable';
import type { Journey, Place, Timetable } from '@doorfare/timetable';
import { freeze } from './inputs.ts';
import { serviceMidnight } from './service-day.ts';
import { walkScales } from './trip.ts';
import type { WalkPace } from './trip.ts';

// Any town to any town (decisions 0036 and 0037): buses and trains over one regional timetable,
// and the facts each leg's side panel shows. Everything here is a scheduled time. A fare appears
// only where a source publishes one; otherwise it is null and the panel points at the official site.

// `date` goes with `display`. Rounding up can cross midnight, so the exact time keeps its own date.
export type GoTime = Readonly<{exact:string; exactDate:string; display:string; day:number; date:string}>;
export type GoLeg = Readonly<
  | {kind:'walk'; from:string; to:string; depart:GoTime; arrive:GoTime; minutes:string}
  | {kind:'ride'; mode:'bus'|'rail'|'metro'|'other'; operator:string; number:string; name:string; towards:string; from:string; to:string;
      fromStop:number; toStop:number; depart:GoTime; arrive:GoTime; duration:string; stops:number;
      // `estimated`: the source worked out some of this route's times. `fare` is a published one or null.
      agency:string; estimated:boolean; fare:string|null;
      // Which scheduled trip this is and where you ride it, so live updates can be asked for.
      ref:LiveRef; tracked:boolean}>;
// `date` is the service day the trip belongs to, which can be before the day you board.
export type LiveRef = Readonly<{trip:number; date:string; board:number; alight:number}>;
// Operators whose live updates name their own scheduled trips (decision 0039).
export const trackedNetworks:Readonly<Record<string,string>> = Object.freeze({APSRTC:'apsrtc',TGSRTC:'tgsrtc'});
export type GoOption = Readonly<{depart:GoTime; arrive:GoTime; duration:string; rides:number; waiting:string|null; tight:string|null; legs:readonly GoLeg[]}>;
export type GoKind = 'any'|'bus'|'train';
export type GoPlace = Readonly<{id:number; name:string; kind:'town'|'station'|'stop'; near:string; modes:readonly string[]}>;
export type GoView = Readonly<{from:GoPlace; to:GoPlace; date:string; after:string; kind:GoKind; options:readonly GoOption[];
  // Said when our timetables hold no bus for the trip, which does not mean that none runs.
  note:string|null;
  feed:Readonly<{name:string; attribution:string; licence:string}>}>;
export type GoError = 'unknown_from'|'unknown_to'|'same_place'|'invalid_date'|'invalid_time'|'outside_feed'|'no_route'|'invalid_leg'|'invalid_ride';
type Out<T> = Readonly<{ok:true;value:T}|{ok:false;code:GoError}>;

const perChange = 1200, metroChange = 180;
const hhmm = /^([01]\d|2[0-3]):([0-5]\d)$/;
function time(date:string, seconds:number, way:'down'|'up'):GoTime {
  // Whole minutes, rounded the safe way: departures down, arrivals up.
  const rounded = way === 'down' ? seconds-seconds%60 : Math.ceil(seconds/60)*60, day = Math.floor(rounded/86_400);
  const text = (s:number) => { const p = parseSeconds(String(s)); if (!p.ok) throw new Error('time'); return formatElapsed(p.value); };
  let on = date;
  for (let i = 0; i < day; i++) on = shiftDate(on,1);
  return freeze({exact:text(seconds%86_400),exactDate:Math.floor(seconds/86_400) < day ? shiftDate(on,-1) : on,display:text(rounded-day*86_400).slice(0,5),day,date:on});
}
const shifted = (date:string, days:number) => { let on = date; for (let i = 0; i < Math.abs(days); i++) on = shiftDate(on,days < 0 ? -1 : 1); return on; };
function span(seconds:number) {
  const m = Math.ceil(seconds/60), h = Math.floor(m/60);
  return h ? h+' h'+(m%60 ? ' '+m%60+' min' : '') : m+' min';
}
const rupees = (paise:number) => { const a = parseAmount({kind:'exact',paise}); if (!a.ok) throw new Error('fare'); return formatAmount(a.value); };
const operators = {bus:'Bus',rail:'Indian Railways',metro:'Hyderabad Metro',other:'Service'} as const;
// The operator's own id in its feed is its everyday name for buses (TGSRTC, APSRTC, KSRTC).
const operatorOf = (mode:'bus'|'rail'|'metro'|'other', agency:string) => mode === 'bus' && /^[A-Z]{4,8}$/.test(agency) ? agency : operators[mode];
const stopName = (tt:Timetable, i:number) => tidy(tt.stops[i]?.name ?? 'Unnamed stop');
const placeOf = (tt:Timetable, id:number):Place|undefined => Number.isSafeInteger(id) ? tt.places?.[id] : undefined;
const brief = (id:number, p:Place):GoPlace => freeze({id,name:p.name,kind:p.kind,near:p.near,modes:p.modes});
// Train names arrive in capitals; short words such as EXP and SF are left alone.
const trainName = (s:string) => s.trim().replace(/\s+/g,' ').split(' ').map(w => /^[A-Z]{4,}$/.test(w) ? w[0]+w.slice(1).toLowerCase() : w).join(' ');
function service(tt:Timetable, route:number) {
  const r = tt.routes[route], mode = r?.mode ?? 'other';
  // Train routes carry the train's name. Bus long names only repeat the two ends.
  // Some routes carry their two ends where a service number belongs; then there is no number to show.
  return {mode,agency:r?.agency ?? '',estimated:!!r?.approx,operator:operatorOf(mode,r?.agency ?? ''),number:r && r.short.length <= 10 ? r.short : '',name:mode === 'rail' && r && r.long !== r.short ? trainName(r.long) : ''};
}

// One metro ticket covers a ride and its changes inside the metro. It shows on the first metro leg.
type Step = Journey['legs'][number];
function metroFareOf(tt:Timetable, from:number, to:number):string|null {
  const x = tt.stops[from]?.zone, y = tt.stops[to]?.zone, paise = x && y ? tt.fares?.[x+'|'+y] : undefined;
  return paise === undefined ? null : rupees(paise);
}

export function planGo(tt:Timetable, q:Readonly<{from:number; to:number; date:string; time:string; kind?:GoKind; walk?:WalkPace; options?:number}>):Out<GoView> {
  const a = placeOf(tt,q.from), b = placeOf(tt,q.to), t = hhmm.exec(q.time), kind = q.kind ?? 'any', want = q.options ?? 5;
  if (!a) return {ok:false,code:'unknown_from'};
  if (!b) return {ok:false,code:'unknown_to'};
  if (a.stops.some(s => b.stops.includes(s))) return {ok:false,code:'same_place'};
  if (!t) return {ok:false,code:'invalid_time'};
  // Ten minutes for every change: more than a city change, because a missed intercity bus or train
  // costs hours. Assumed, not published. Three vehicles tomorrow at the latest, then a wider look.
  const base = {date:q.date,from:a.stops,to:b.stops,changeSeconds:600,metroChange:120,daysBack:4,walkScale:walkScales[q.walk ?? 'standard'],
    without:kind === 'bus' ? ['rail' as const] : kind === 'train' ? ['bus' as const] : []};
  const asked = Number(t[1])*3600+Number(t[2])*60;
  if (kind !== 'any' && kind !== 'bus' && kind !== 'train') return {ok:false,code:'no_route'};
  const first = search(tt,{...base,maxRides:0,departAfter:asked});
  if (!first.ok) return {ok:false,code:first.code === 'invalid_date' || first.code === 'outside_feed' || first.code === 'invalid_time' ? first.code : 'no_route'};
  // Direct services come from a plain lookup, which is far cheaper than a search (decision 0038).
  const modes = kind === 'bus' ? ['bus','metro'] as const : kind === 'train' ? ['rail','metro'] as const : ['bus','rail','metro'] as const;
  const direct:Journey[] = [];
  for (const [offset,on] of [[0,q.date],[86_400,shiftDate(q.date,1)]] as const) for (const mode of modes)
    for (const d of departures(tt,{date:on,from:a.stops,to:b.stops,mode})) if (d.depart+offset >= asked)
      direct.push({depart:d.depart+offset,arrive:d.arrive+offset,rides:1,legs:[{kind:'ride',route:d.route,headsign:d.headsign,from:d.from,to:d.to,depart:d.depart+offset,arrive:d.arrive+offset,stops:d.stops,last:d.last,trip:d.trip,dayOffset:d.dayOffset+offset,board:d.board,alight:d.alight}]});
  direct.sort((x,y) => x.arrive-y.arrive || y.depart-x.depart);
  // The next few in order of departure, plus the quickest to arrive.
  const found:Journey[] = [...direct].sort((x,y) => x.depart-y.depart || x.arrive-y.arrive).slice(0,want*3);
  // Bus and train options may include the metro; a metro option is metro all the way.
  const modesOf = (j:Journey) => j.legs.flatMap(l => l.kind === 'ride' ? [tt.routes[l.route]?.mode ?? 'other'] : []);
  const only = (j:Journey, mode:'bus'|'rail'|'metro') => { const m = modesOf(j); return m.includes(mode) && m.every(x => x === mode || (x === 'metro' && mode !== 'metro')); };
  // What the changes in a journey are worth in time: changing metro lines is minutes, anything else 20.
  const cost = (j:Journey) => modesOf(j).reduce((sum,m,i,all) => sum+(i === 0 ? 0 : m === 'metro' && all[i-1] === 'metro' ? metroChange : perChange),0);
  const alone:Journey[] = [];
  if (direct[0]) found.push(direct[0]);
  // A search with changes only matters where it beats the best direct service by 20 minutes.
  const best = () => found.reduce((m,j) => Math.min(m,j.arrive+cost(j)),Infinity);
  const reach = {maxRides:3,daysAhead:1}, limit1 = best();
  const quick = search(tt,{...base,...reach,departAfter:asked,...(Number.isFinite(limit1) ? {arriveBefore:limit1-metroChange+1} : {})});
  if (quick.ok) found.push(...quick.value);
  if (!direct.length) {
    // No direct service: look further, then for a few later starts.
    let wide:Readonly<{maxRides:number;daysAhead:number}> = reach;
    if (!found.length) { wide = {maxRides:5,daysAhead:3}; const r = search(tt,{...base,...wide,departAfter:asked}); if (r.ok) found.push(...r.value); }
    let last = quick.ok && quick.value.length ? quick.value : found;
    for (let round = 0; round < 3 && last.length && found.length < want; round++) {
      const after = Math.min(...last.map(j => j.legs.find(l => l.kind === 'ride')?.depart ?? Infinity))+1;
      if (!(after <= 172_800)) break;
      const r = search(tt,{...base,...wide,departAfter:after});
      last = r.ok ? [...r.value] : [];
      found.push(...last);
    }
  }
  if (!found.length) return {ok:false,code:'no_route'};
  // The search takes the first vehicle that makes a connection, which can mean hours of waiting. Take
  // the latest first vehicle that still leaves half an hour for the change.
  const relax = (j:Journey):Journey => {
    const at = j.legs.findIndex(l => l.kind === 'ride'), one = j.legs[at], next = j.legs.findIndex((l,i) => i > at && l.kind === 'ride'), two = j.legs[next];
    if (one?.kind !== 'ride' || two?.kind !== 'ride') return j;
    const between = j.legs.slice(at+1,next).reduce((n,l) => n+l.arrive-l.depart,0), by = two.depart-between-1800;
    if (one.arrive >= by) return j;
    const mode = tt.routes[one.route]?.mode ?? 'other';
    let best:typeof one|undefined;
    for (const [offset,on] of [[0,q.date],[86_400,shiftDate(q.date,1)],[172_800,shiftDate(shiftDate(q.date,1),1)]] as const)
      for (const d of departures(tt,{date:on,from:at === 0 ? a.stops : [one.from],to:[one.to],mode}))
        if (d.depart+offset > (best ?? one).depart && d.arrive+offset <= by) best = {...one,route:d.route,headsign:d.headsign,from:d.from,depart:d.depart+offset,arrive:d.arrive+offset,
          stops:d.stops,last:d.last,trip:d.trip,dayOffset:d.dayOffset+offset,board:d.board,alight:d.alight};
    if (!best) return j;
    const later = best.depart-one.depart, shift = best.arrive-one.arrive;
    return {...j,depart:j.depart+later,legs:j.legs.map((l,i) => i < at ? {...l,depart:l.depart+later,arrive:l.arrive+later} : i === at ? best : i < next ? {...l,depart:l.depart+shift,arrive:l.arrive+shift} : l)};
  };
  // Best of each kind as well, so the traveller can compare bus with train even when one is slower.
  const byMetro = [a,b].every(p => p.modes.includes('metro'));
  if (kind === 'any') for (const mode of byMetro ? ['rail','bus','metro'] as const : ['rail','bus'] as const) {
    const by = (x:Journey,y:Journey) => x.arrive+cost(x)-y.arrive-cost(y);
    let mine = found.filter(j => only(j,mode)).sort(by)[0];
    if (!mine) {
      const r = search(tt,{...base,...reach,without:mode === 'metro' ? ['bus','rail'] : [mode === 'rail' ? 'bus' : 'rail'],departAfter:asked,arriveBefore:best()+43_200});
      if (r.ok) mine = r.value.filter(j => only(j,mode)).sort(by)[0];
    }
    if (mine) { alone.push(relax(mine)); found.push(mine); }
  }
  // Drop a journey when another leaves as late, arrives as early and changes no more often. Each
  // extra change has to earn 20 minutes: assumed, so that nobody changes twice to save five.
  const start = (j:Journey) => j.depart, unique = [...new Map(found.map(relax).map(j => [j.legs.map(l => l.kind+l.from+':'+l.depart+':'+l.to+':'+l.arrive).join('|'),j])).values()];
  // Under half an hour to spare for any change that is not between metro lines.
  const risky = (j:Journey) => {
    let off = -1, walked = 0, last = '';
    return j.legs.some(l => {
      if (l.kind === 'walk') { walked += l.arrive-l.depart; return false; }
      const now = tt.routes[l.route]?.mode ?? 'other', tight = off >= 0 && !(now === 'metro' && last === 'metro') && l.depart-off-walked < 1800;
      off = l.arrive; walked = 0; last = now;
      return tight;
    });
  };
  // A risky connection never hides a safe one, and comes after it when both arrive together.
  const useful = unique.filter((x,i) => !unique.some((y,k) => { const d = cost(x)-cost(y); return k !== i && d >= 0 && (!risky(y) || risky(x)) && start(y) >= start(x)-d && y.arrive <= x.arrive+d
    && (start(y) > start(x) || y.arrive < x.arrive || d > 0 || k < i); }));
  const order = (x:Journey,y:Journey) => x.arrive-y.arrive || Number(risky(x))-Number(risky(y)) || x.rides-y.rides || y.depart-x.depart;
  const picked = useful.sort(order).slice(0,want), shown = (mode:'bus'|'rail'|'metro') => picked.some(p => only(p,mode));
  const limit = (picked[0]?.arrive ?? 0)+43_200;
  for (const j of alone) { const mode = only(j,'metro') ? 'metro' : only(j,'rail') ? 'rail' : 'bus'; if (j.arrive <= limit && !shown(mode)) picked.push(j); }
  const options = picked.sort(order).map(j => {
    const legs:GoLeg[] = [];
    let moving = 0;
    // Walking links in a row read as one walk.
    const joined:Journey['legs'][number][] = [];
    for (const l of j.legs) { const p = joined.at(-1); if (l.kind === 'walk' && p?.kind === 'walk') joined[joined.length-1] = {...p,to:l.to,arrive:l.arrive}; else joined.push(l); }
    const isMetro = (l:Step|undefined) => l?.kind === 'ride' && tt.routes[l.route]?.mode === 'metro';
    // A walk between two platforms of one station does not end the ticket.
    const inside = (l:Step|undefined) => l?.kind === 'walk' && tt.stops[l.from]?.group === tt.stops[l.to]?.group;
    const metroFare = (legs:readonly Step[], l:Step):string|null => {
      const at = legs.indexOf(l);
      if (!isMetro(l) || isMetro(legs[at-1]) || (inside(legs[at-1]) && isMetro(legs[at-2]))) return null;
      let end = at;
      while (isMetro(legs[end+1]) || (inside(legs[end+1]) && isMetro(legs[end+2]))) end += isMetro(legs[end+1]) ? 1 : 2;
      return metroFareOf(tt,l.from,legs[end]?.to ?? l.to);
    };
    for (const l of joined) {
      moving += l.arrive-l.depart;
      const prev = legs.at(-1);
      if (l.kind === 'walk') legs.push(freeze({kind:'walk' as const,from:stopName(tt,l.from),to:stopName(tt,l.to),depart:time(q.date,l.depart,prev ? 'up' : 'down'),
        arrive:time(q.date,l.arrive,'up'),minutes:span(l.arrive-l.depart)}));
      else legs.push(freeze({kind:'ride' as const,...service(tt,l.route),towards:tidy(l.headsign) || stopName(tt,l.last),from:stopName(tt,l.from),to:stopName(tt,l.to),
        fromStop:l.from,toStop:l.to,depart:time(q.date,l.depart,'down'),arrive:time(q.date,l.arrive,'up'),duration:span(l.arrive-l.depart),stops:l.stops,fare:metroFare(joined,l),
        ref:freeze({trip:l.trip,date:shifted(q.date,l.dayOffset/86_400),board:l.board,alight:l.alight}),tracked:Object.hasOwn(trackedNetworks,tt.routes[l.route]?.agency ?? '')}));
    }
    // The shortest spare time between two vehicles, walking already taken off.
    let spare = Infinity, where = '', walked = 0, off = -1, last = '';
    for (const l of joined) {
      if (l.kind === 'walk') { walked += l.arrive-l.depart; continue; }
      const now = tt.routes[l.route]?.mode ?? 'other';
      // Missing a metro costs minutes, so changing metro lines is never called tight.
      if (off >= 0 && !(now === 'metro' && last === 'metro') && l.depart-off-walked < spare) { spare = l.depart-off-walked; where = stopName(tt,l.from); }
      off = l.arrive; walked = 0; last = now;
    }
    const wait = j.arrive-j.depart-moving;
    return freeze({depart:time(q.date,j.depart,'down'),arrive:time(q.date,j.arrive,'up'),duration:span(j.arrive-j.depart),rides:j.rides,waiting:wait >= 60 ? span(wait) : null,
      tight:spare < 1800 ? 'Only '+Math.floor(spare/60)+' min to spare for the change at '+where+'. If the first service runs late you could miss it.' : null,legs});
  });
  return {ok:true,value:freeze({from:brief(q.from,a),to:brief(q.to,b),date:q.date,after:q.time,kind,options,
    note:kind === 'any' && options.every(o => o.legs.every(l => l.kind === 'walk' || l.mode === 'rail')) ? 'Our timetables have no suitable bus for this trip. Buses may still run: check the state bus site or redBus.' : null,
    feed:freeze({name:tt.feed.name,attribution:tt.feed.attribution,licence:tt.feed.licence})})};
}

// Official sites and apps. Fixed here so no page or model can introduce an address. DoorFare opens
// them and does nothing there: no price is read back and nothing is filled in.
export type GoLink = Readonly<{label:string; note:string; url:string}>;
const link = (label:string, note:string, url:string):GoLink => freeze({label,note,url});
const karnataka = link('KSRTC','Official booking for Karnataka state buses','https://www.ksrtc.in/');
const official:Readonly<Record<string,GoLink>> = freeze({
  TGSRTC:link('TGSRTC','Official seat booking and fares','https://www.tgsrtcbus.in/'),APSRTC:link('APSRTC','Official seat booking and fares','https://www.apsrtconline.in/'),
  KSRTC:karnataka,KKRTC:karnataka,NWKRTC:karnataka,MSRTC:link('MSRTC','Official seat booking and fares','https://npublic.msrtcors.com/')});
const redbus = link('redBus','Private and state buses','https://www.redbus.in/');
const booking:Readonly<Record<'bus'|'rail'|'metro'|'other',readonly GoLink[]>> = freeze({
  bus:[redbus],
  rail:[link('IRCTC','Official ticket booking, fares and seats','https://www.irctc.co.in/nget/train-search'),
    link('NTES','Official live running status','https://enquiry.indianrail.gov.in/mntes/')],
  metro:[link('Hyderabad Metro','Official site: tickets and service news','https://hmrl.co.in/')],other:[]});
export type GoPanel = Readonly<{mode:'bus'|'rail'|'metro'|'other'; operator:string; from:string; to:string; date:string; total:number;
  departures:readonly Readonly<{operator:string; number:string; name:string; estimated:boolean; from:string; to:string; depart:GoTime; arrive:GoTime; duration:string; chosen:boolean}>[];
  fare:string|null; links:readonly GoLink[]}>;

// The town a stop belongs to, so the panel offers every bus stand or station there.
const townStops = (tt:Timetable, stop:number) => tt.places?.find(p => p.kind === 'town' && p.stops.includes(stop))?.stops ?? tt.places?.find(p => p.stops.includes(stop))?.stops ?? [stop];
export function panelFor(tt:Timetable, q:Readonly<{fromStop:number; toStop:number; mode:string; date:string; after:string; number:string; agency?:string; ref?:LiveRef}>):Out<GoPanel> {
  const t = hhmm.exec(q.after), size = tt.stops.length;
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(q.date) || ![q.fromStop,q.toStop].every(s => Number.isSafeInteger(s) && s >= 0 && s < size)
    || (q.mode !== 'bus' && q.mode !== 'rail' && q.mode !== 'metro' && q.mode !== 'other')) return {ok:false,code:'invalid_leg'};
  const mode = q.mode, chosenAt = Number(t[1])*3600+Number(t[2])*60;
  let all = departures(tt,{date:q.date,from:townStops(tt,q.fromStop),to:townStops(tt,q.toStop),mode});
  // The service in the plan is shown exactly as planned, even when it calls at two stations of one town.
  const trip = q.ref ? tripCalls(tt,q.ref.trip) : null, on = trip?.stops[q.ref?.board ?? -1], off = trip?.stops[q.ref?.alight ?? -1];
  let mine:typeof all[number]|undefined;
  if (q.ref && trip && on && off && on.stop === q.fromStop && off.stop === q.toStop && /^\d{4}-\d{2}-\d{2}$/.test(q.ref.date)) {
    const ref = q.ref, shift = serviceMidnight(ref.date)-serviceMidnight(q.date);
    mine = {route:trip.route,pattern:-1,headsign:'',from:on.stop,to:off.stop,last:trip.stops.at(-1)?.stop ?? off.stop,depart:on.depart+shift,arrive:off.arrive+shift,
      stops:ref.alight-ref.board,trip:ref.trip,dayOffset:shift,board:ref.board,alight:ref.alight};
    const same = mine;
    all = [...all.filter(d => !(d.trip === same.trip && d.dayOffset === same.dayOffset) && !(d.route === same.route && d.depart === same.depart && d.arrive === same.arrive && d.from === same.from && d.to === same.to)),same]
      .sort((x,y) => x.depart-y.depart || x.arrive-y.arrive);
  }
  const chosen = (d:typeof all[number]) => mine ? d === mine : d.from === q.fromStop && d.depart-d.depart%60 === chosenAt && service(tt,d.route).number === q.number;
  // One earlier service for context, then the next ones.
  const at = all.findIndex(d => d.depart >= chosenAt), first = at < 0 ? Math.max(0,all.length-8) : Math.max(0,at-1);
  return {ok:true,value:freeze({mode,operator:operatorOf(mode,q.agency ?? ''),from:stopName(tt,q.fromStop),to:stopName(tt,q.toStop),date:q.date,total:all.length,
    departures:all.slice(first,first+8).map(d => { const s = service(tt,d.route);
      return freeze({operator:s.operator,number:s.number,name:s.name,estimated:s.estimated,from:stopName(tt,d.from),to:stopName(tt,d.to),depart:time(q.date,d.depart,'down'),arrive:time(q.date,d.arrive,'up'),
        duration:span(d.arrive-d.depart),chosen:chosen(d)}); }),
    fare:mode === 'metro' ? metroFareOf(tt,q.fromStop,q.toStop) : null,
    // Every operator running between the two towns that day, the chosen one first.
    links:mode === 'bus' ? [...new Set([q.agency ?? '',...all.map(d => tt.routes[d.route]?.agency ?? '')].flatMap(x => Object.hasOwn(official,x) ? [official[x]] : []))].flatMap(x => x ? [x] : []).concat(redbus) : booking[mode]})};
}

// Auto and cab panel. The one price shown is worked out from the auto tariff Telangana notified on
// 2 October 2026 (as reported by the press, decision 0037): ₹30 for the first 1.6 km, ₹1.40 for
// each further 100 m, one and a half times that from 23:00 to 05:00. Apps set their own prices.
export type RidePanel = Readonly<{people:number; distance:string; night:boolean; suggestion:string;
  auto:Readonly<{vehicles:number; each:string; total:string; basis:string}>|null; autoNote:string|null; choices:readonly Readonly<{name:string; seats:string; fits:boolean}>[]; links:readonly GoLink[]}>;
export function autoPaise(metres:number, night:boolean):number {
  const day = 3000+Math.max(0,Math.ceil((metres-1600)/100))*140;
  return night ? day*3/2 : day;
}
// The tariff is Telangana's, so it is used only where TGSRTC or Hyderabad Metro run most of the
// buses and metros through the place, or it is listed as near Hyderabad, where many Andhra buses
// also pass. Anywhere else there is no verified tariff and no price.
const telangana = (tt:Timetable|undefined, stop:number) => {
  if (!tt || !Number.isSafeInteger(stop) || stop < 0 || stop >= tt.stops.length) return false;
  if (tt.places?.some(p => (p.near === 'Hyderabad' || (p.kind === 'town' && p.name === 'Hyderabad')) && p.stops.includes(stop))) return true;
  const by = operatorsAt(tt,townStops(tt,stop)), all = Object.values(by).reduce((a,b) => a+b,0);
  return all > 0 && ((by.TGSRTC ?? 0)+(by.hmr ?? 0))*2 > all;
};
export function ridePanel(q:Readonly<{metres:number; people:number; at:string; stop:number}>, tt?:Timetable):Out<RidePanel> {
  const t = hhmm.exec(q.at);
  if (!t || !Number.isSafeInteger(q.metres) || q.metres < 100 || q.metres > 60_000 || !Number.isSafeInteger(q.people) || q.people < 1 || q.people > 12) return {ok:false,code:'invalid_ride'};
  const hour = Number(t[1]), night = hour >= 23 || hour < 5, vehicles = Math.ceil(q.people/3), one = autoPaise(q.metres,night);
  let total = 0;
  for (let i = 0; i < vehicles; i++) { const s = addPaise(total,one); if (!s.ok) return {ok:false,code:'invalid_ride'}; total = s.value as unknown as number; }
  return {ok:true,value:freeze({people:q.people,night,
    distance:Math.floor(q.metres/1000)+(q.metres%1000 ? '.'+String(q.metres%1000).padStart(3,'0').replace(/0+$/,'') : '')+' km',
    suggestion:q.people === 1 ? 'Travelling alone: a bike taxi or an auto.' : q.people <= 3 ? 'One auto takes all of you.' : q.people === 4 ? 'One cab takes all of you; autos would mean two.'
      : q.people <= 6 ? 'A six-seat cab, or two autos.' : 'You will need more than one vehicle.',
    autoNote:telangana(tt,q.stop) ? null : 'No auto price here: we only have a verified tariff for Telangana. Ask for the meter, or check an app.',
    auto:!telangana(tt,q.stop) ? null : freeze({vehicles,each:rupees(one),total:rupees(total),
      basis:'Estimate from the reported Telangana auto tariff of 2 October 2026'+(night ? ', night rate' : '')+'. Not a quote; app prices differ.'}),
    choices:[{name:'Bike taxi',seats:'1 person',fits:q.people === 1},{name:'Auto',seats:'up to 3',fits:q.people <= 3},{name:'Cab',seats:'up to 4',fits:q.people <= 4},{name:'Large cab',seats:'up to 6',fits:q.people <= 6}].map(c => freeze(c)),
    links:[link('Uber','See the live price in the app','https://m.uber.com/'),link('Ola','See the live price in the app','https://book.olacabs.com/'),link('Rapido','Bike, auto and cab','https://www.rapido.bike/')]})};
}

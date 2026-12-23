import { addPaise, formatAmount, formatElapsed, parseAmount, parseSeconds } from '@doorfare/core';
import { departures, search, shiftDate, tidy } from '@doorfare/timetable';
import type { Journey, Place, Timetable } from '@doorfare/timetable';
import { freeze } from './inputs.ts';
import { walkScales } from './trip.ts';
import type { WalkPace } from './trip.ts';

// Any town to any town (decisions 0036 and 0037): buses and trains over one regional timetable,
// and the facts each leg's side panel shows. Everything here is a scheduled time. A fare appears
// only where a source publishes one; otherwise it is null and the panel points at the official site.

export type GoTime = Readonly<{exact:string; display:string; day:number; date:string}>;
export type GoLeg = Readonly<
  | {kind:'walk'; from:string; to:string; depart:GoTime; arrive:GoTime; minutes:string}
  | {kind:'ride'; mode:'bus'|'rail'|'metro'|'other'; operator:string; number:string; name:string; towards:string; from:string; to:string;
      fromStop:number; toStop:number; depart:GoTime; arrive:GoTime; duration:string; stops:number}>;
export type GoOption = Readonly<{depart:GoTime; arrive:GoTime; duration:string; rides:number; waiting:string|null; tight:string|null; legs:readonly GoLeg[]}>;
export type GoKind = 'any'|'bus'|'train';
export type GoPlace = Readonly<{id:number; name:string; near:string; modes:readonly string[]}>;
export type GoView = Readonly<{from:GoPlace; to:GoPlace; date:string; after:string; kind:GoKind; options:readonly GoOption[];
  feed:Readonly<{name:string; attribution:string; licence:string}>}>;
export type GoError = 'unknown_from'|'unknown_to'|'same_place'|'invalid_date'|'invalid_time'|'outside_feed'|'no_route'|'invalid_leg'|'invalid_ride';
type Out<T> = Readonly<{ok:true;value:T}|{ok:false;code:GoError}>;

const perChange = 1200;
const hhmm = /^([01]\d|2[0-3]):([0-5]\d)$/;
function time(date:string, seconds:number, way:'down'|'up'):GoTime {
  // Whole minutes, rounded the safe way: departures down, arrivals up.
  const rounded = way === 'down' ? seconds-seconds%60 : Math.ceil(seconds/60)*60, day = Math.floor(rounded/86_400);
  const text = (s:number) => { const p = parseSeconds(String(s)); if (!p.ok) throw new Error('time'); return formatElapsed(p.value); };
  let on = date;
  for (let i = 0; i < day; i++) on = shiftDate(on,1);
  return freeze({exact:text(seconds%86_400),display:text(rounded-day*86_400).slice(0,5),day,date:on});
}
function span(seconds:number) {
  const m = Math.ceil(seconds/60), h = Math.floor(m/60);
  return h ? h+' h '+(m%60 ? m%60+' min' : '') .trim() : m+' min';
}
const rupees = (paise:number) => { const a = parseAmount({kind:'exact',paise}); if (!a.ok) throw new Error('fare'); return formatAmount(a.value); };
const operators = {bus:'TGSRTC',rail:'Indian Railways',metro:'Metro',other:'Service'} as const;
const stopName = (tt:Timetable, i:number) => tidy(tt.stops[i]?.name ?? 'Unnamed stop');
const placeOf = (tt:Timetable, id:number):Place|undefined => Number.isSafeInteger(id) ? tt.places?.[id] : undefined;
const brief = (id:number, p:Place):GoPlace => freeze({id,name:p.name,near:p.near,modes:p.modes});
// Train names arrive in capitals; short words such as EXP and SF are left alone.
const trainName = (s:string) => s.trim().replace(/\s+/g,' ').split(' ').map(w => /^[A-Z]{4,}$/.test(w) ? w[0]+w.slice(1).toLowerCase() : w).join(' ');
function service(tt:Timetable, route:number) {
  const r = tt.routes[route], mode = r?.mode ?? 'other';
  // Train routes carry the train's name. Bus long names only repeat the two ends.
  // Some routes carry their two ends where a service number belongs; then there is no number to show.
  return {mode,operator:operators[mode],number:r && r.short.length <= 10 ? r.short : '',name:mode === 'rail' && r && r.long !== r.short ? trainName(r.long) : ''};
}

export function planGo(tt:Timetable, q:Readonly<{from:number; to:number; date:string; time:string; kind?:GoKind; walk?:WalkPace; options?:number}>):Out<GoView> {
  const a = placeOf(tt,q.from), b = placeOf(tt,q.to), t = hhmm.exec(q.time), kind = q.kind ?? 'any', want = q.options ?? 5;
  if (!a) return {ok:false,code:'unknown_from'};
  if (!b) return {ok:false,code:'unknown_to'};
  if (a.stops.some(s => b.stops.includes(s))) return {ok:false,code:'same_place'};
  if (!t) return {ok:false,code:'invalid_time'};
  // Ten minutes for every change: more than a city change, because a missed intercity bus or train
  // costs hours. Assumed, not published. Three vehicles tomorrow at the latest, then a wider look.
  const base = {date:q.date,from:a.stops,to:b.stops,changeSeconds:600,daysBack:4,walkScale:walkScales[q.walk ?? 'standard'],
    without:kind === 'bus' ? ['rail' as const] : kind === 'train' ? ['bus' as const] : []};
  let after = Number(t[1])*3600+Number(t[2])*60;
  const found:Journey[] = [];
  let reach = {maxRides:3,daysAhead:1};
  for (let round = 0; round < 6 && found.length < want+2; round++) {
    let r = search(tt,{...base,...reach,departAfter:after});
    if (r.ok && !r.value.length && !found.length) { reach = {maxRides:5,daysAhead:3}; r = search(tt,{...base,...reach,departAfter:after}); }
    if (!r.ok) return {ok:false,code:r.code === 'invalid_date' || r.code === 'outside_feed' || r.code === 'invalid_time' ? r.code : 'no_route'};
    if (!r.value.length) break;
    found.push(...r.value);
    after = Math.min(...r.value.map(j => j.legs.find(l => l.kind === 'ride')?.depart ?? Infinity))+1;
    if (after > 172_800) break;
  }
  if (!found.length) return {ok:false,code:'no_route'};
  // Best of each kind as well, so the traveller can compare bus with train even when one is slower.
  const alone:Journey[] = [];
  if (kind === 'any') for (const without of [['bus' as const],['rail' as const]]) {
    const r = search(tt,{...base,...reach,without,departAfter:Number(t[1])*3600+Number(t[2])*60});
    const best = r.ok ? [...r.value].sort((x,y) => x.arrive+(x.rides-1)*perChange-y.arrive-(y.rides-1)*perChange)[0] : undefined;
    if (best) { alone.push(best); found.push(best); }
  }
  // Drop a journey when another leaves as late, arrives as early and changes no more often. Each
  // extra change has to earn 20 minutes: assumed, so that nobody changes twice to save five.
  const start = (j:Journey) => j.depart, unique = [...new Map(found.map(j => [j.legs.map(l => l.kind+l.from+':'+l.depart+':'+l.to+':'+l.arrive).join('|'),j])).values()];
  const useful = unique.filter((x,i) => !unique.some((y,k) => k !== i && y.rides <= x.rides && start(y) >= start(x)-perChange*(x.rides-y.rides) && y.arrive <= x.arrive+perChange*(x.rides-y.rides)
    && (start(y) > start(x) || y.arrive < x.arrive || y.rides < x.rides || k < i)));
  const order = (x:Journey,y:Journey) => x.arrive-y.arrive || x.rides-y.rides || y.depart-x.depart;
  const picked = useful.sort(order).slice(0,want), uses = (j:Journey, mode:'bus'|'rail') => j.legs.some(l => l.kind === 'ride' && tt.routes[l.route]?.mode === mode);
  const limit = (picked[0]?.arrive ?? 0)+43_200;
  for (const j of alone) { const mode = uses(j,'rail') ? 'rail' : 'bus'; if (j.arrive <= limit && !picked.some(p => uses(p,mode) && !uses(p,mode === 'rail' ? 'bus' : 'rail'))) picked.push(j); }
  const options = picked.sort(order).map(j => {
    const legs:GoLeg[] = [];
    let moving = 0;
    // Walking links in a row read as one walk.
    const joined:Journey['legs'][number][] = [];
    for (const l of j.legs) { const p = joined.at(-1); if (l.kind === 'walk' && p?.kind === 'walk') joined[joined.length-1] = {...p,to:l.to,arrive:l.arrive}; else joined.push(l); }
    for (const l of joined) {
      moving += l.arrive-l.depart;
      const prev = legs.at(-1);
      if (l.kind === 'walk') legs.push(freeze({kind:'walk' as const,from:stopName(tt,l.from),to:stopName(tt,l.to),depart:time(q.date,l.depart,prev ? 'up' : 'down'),
        arrive:time(q.date,l.arrive,'up'),minutes:span(l.arrive-l.depart)}));
      else legs.push(freeze({kind:'ride' as const,...service(tt,l.route),towards:tidy(l.headsign) || stopName(tt,l.last),from:stopName(tt,l.from),to:stopName(tt,l.to),
        fromStop:l.from,toStop:l.to,depart:time(q.date,l.depart,'down'),arrive:time(q.date,l.arrive,'up'),duration:span(l.arrive-l.depart),stops:l.stops}));
    }
    // The shortest spare time between two vehicles, walking already taken off.
    let spare = Infinity, where = '', walked = 0, off = -1;
    for (const l of joined) {
      if (l.kind === 'walk') { walked += l.arrive-l.depart; continue; }
      if (off >= 0 && l.depart-off-walked < spare) { spare = l.depart-off-walked; where = stopName(tt,l.from); }
      off = l.arrive; walked = 0;
    }
    const wait = j.arrive-j.depart-moving;
    return freeze({depart:time(q.date,j.depart,'down'),arrive:time(q.date,j.arrive,'up'),duration:span(j.arrive-j.depart),rides:j.rides,waiting:wait >= 60 ? span(wait) : null,
      tight:spare < 1800 ? 'Only '+Math.floor(spare/60)+' min to spare for the change at '+where+'. If the first service runs late you could miss it.' : null,legs});
  });
  return {ok:true,value:freeze({from:brief(q.from,a),to:brief(q.to,b),date:q.date,after:q.time,kind,options,
    feed:freeze({name:tt.feed.name,attribution:tt.feed.attribution,licence:tt.feed.licence})})};
}

// Official sites and apps. Fixed here so no page or model can introduce an address. DoorFare opens
// them and does nothing there: no price is read back and nothing is filled in.
export type GoLink = Readonly<{label:string; note:string; url:string}>;
const link = (label:string, note:string, url:string):GoLink => freeze({label,note,url});
const booking:Readonly<Record<'bus'|'rail'|'metro'|'other',readonly GoLink[]>> = freeze({
  bus:[link('TGSRTC','Official seat booking and fares','https://www.tgsrtcbus.in/'),link('redBus','Private and state buses','https://www.redbus.in/')],
  rail:[link('IRCTC','Official ticket booking, fares and seats','https://www.irctc.co.in/nget/train-search'),
    link('NTES','Official live running status','https://enquiry.indianrail.gov.in/mntes/')],
  metro:[],other:[]});
export type GoPanel = Readonly<{mode:'bus'|'rail'|'metro'|'other'; operator:string; from:string; to:string; date:string; total:number;
  departures:readonly Readonly<{number:string; name:string; from:string; to:string; depart:GoTime; arrive:GoTime; duration:string; chosen:boolean}>[];
  fare:string|null; links:readonly GoLink[]}>;

// The town a stop belongs to, so the panel offers every bus stand or station there.
const townStops = (tt:Timetable, stop:number) => tt.places?.find(p => p.kind === 'town' && p.stops.includes(stop))?.stops ?? tt.places?.find(p => p.stops.includes(stop))?.stops ?? [stop];
export function panelFor(tt:Timetable, q:Readonly<{fromStop:number; toStop:number; mode:string; date:string; after:string; number:string}>):Out<GoPanel> {
  const t = hhmm.exec(q.after), size = tt.stops.length;
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(q.date) || ![q.fromStop,q.toStop].every(s => Number.isSafeInteger(s) && s >= 0 && s < size)
    || (q.mode !== 'bus' && q.mode !== 'rail' && q.mode !== 'metro' && q.mode !== 'other')) return {ok:false,code:'invalid_leg'};
  const mode = q.mode, chosenAt = Number(t[1])*3600+Number(t[2])*60;
  const all = departures(tt,{date:q.date,from:townStops(tt,q.fromStop),to:townStops(tt,q.toStop),mode});
  const chosen = (d:typeof all[number]) => d.from === q.fromStop && d.depart-d.depart%60 === chosenAt && service(tt,d.route).number === q.number;
  // One earlier service for context, then the next ones.
  const at = all.findIndex(d => d.depart >= chosenAt), first = at < 0 ? Math.max(0,all.length-8) : Math.max(0,at-1);
  return {ok:true,value:freeze({mode,operator:operators[mode],from:stopName(tt,q.fromStop),to:stopName(tt,q.toStop),date:q.date,total:all.length,
    departures:all.slice(first,first+8).map(d => { const s = service(tt,d.route);
      return freeze({number:s.number,name:s.name,from:stopName(tt,d.from),to:stopName(tt,d.to),depart:time(q.date,d.depart,'down'),arrive:time(q.date,d.arrive,'up'),
        duration:span(d.arrive-d.depart),chosen:chosen(d)}); }),
    fare:null,links:booking[mode]})};
}

// Auto and cab panel. The one price shown is worked out from the auto tariff Telangana notified on
// 2 October 2026 (as reported by the press, decision 0037): ₹30 for the first 1.6 km, ₹1.40 for
// each further 100 m, one and a half times that from 23:00 to 05:00. Apps set their own prices.
export type RidePanel = Readonly<{people:number; distance:string; night:boolean; suggestion:string;
  auto:Readonly<{vehicles:number; each:string; total:string; basis:string}>|null; choices:readonly Readonly<{name:string; seats:string; fits:boolean}>[]; links:readonly GoLink[]}>;
export function autoPaise(metres:number, night:boolean):number {
  const day = 3000+Math.max(0,Math.ceil((metres-1600)/100))*140;
  return night ? day*3/2 : day;
}
export function ridePanel(q:Readonly<{metres:number; people:number; at:string}>):Out<RidePanel> {
  const t = hhmm.exec(q.at);
  if (!t || !Number.isSafeInteger(q.metres) || q.metres < 100 || q.metres > 60_000 || !Number.isSafeInteger(q.people) || q.people < 1 || q.people > 12) return {ok:false,code:'invalid_ride'};
  const hour = Number(t[1]), night = hour >= 23 || hour < 5, vehicles = Math.ceil(q.people/3), one = autoPaise(q.metres,night);
  let total = 0;
  for (let i = 0; i < vehicles; i++) { const s = addPaise(total,one); if (!s.ok) return {ok:false,code:'invalid_ride'}; total = s.value as unknown as number; }
  return {ok:true,value:freeze({people:q.people,night,
    distance:Math.floor(q.metres/1000)+(q.metres%1000 ? '.'+String(q.metres%1000).padStart(3,'0').replace(/0+$/,'') : '')+' km',
    suggestion:q.people === 1 ? 'Travelling alone: a bike taxi or an auto.' : q.people <= 3 ? 'One auto takes all of you.' : q.people === 4 ? 'One cab takes all of you; autos would mean two.'
      : q.people <= 6 ? 'A six-seat cab, or two autos.' : 'You will need more than one vehicle.',
    auto:freeze({vehicles,each:rupees(one),total:rupees(total),
      basis:'Estimate from the reported Telangana auto tariff of 2 October 2026'+(night ? ', night rate' : '')+'. Not a quote; app prices differ.'}),
    choices:[{name:'Bike taxi',seats:'1 person',fits:q.people === 1},{name:'Auto',seats:'up to 3',fits:q.people <= 3},{name:'Cab',seats:'up to 4',fits:q.people <= 4},{name:'Large cab',seats:'up to 6',fits:q.people <= 6}].map(c => freeze(c)),
    links:[link('Uber','See the live price in the app','https://m.uber.com/'),link('Ola','See the live price in the app','https://book.olacabs.com/'),link('Rapido','Bike, auto and cab','https://www.rapido.bike/')]})};
}

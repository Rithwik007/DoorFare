import { keyText, realDate, tidy, tripCalls, tripKey, walkBetween } from '@doorfare/timetable';
import type { Timetable, TripCalls } from '@doorfare/timetable';
import { formatElapsed, parseSeconds } from '@doorfare/core';
import { trackedNetworks } from './go.ts';
import type { LiveRef } from './go.ts';
import { freeze } from './inputs.ts';
import { serviceMidnight } from './service-day.ts';

// What live updates say about the buses in one plan (decision 0039). The operator's feed names its own
// trips; a leg is live only when that exact trip on that exact service day is in the feed with a
// recent signal. Predictions are the source's. Everything else is said in words, never as a time.
export type Feed = Readonly<{at:number; updates:readonly Readonly<{id:string; date:string; seen:number; calls:readonly Readonly<{seq:number; time:number}>[]}>[]}>;
export type LiveState = 'live'|'passed'|'waiting'|'quiet'|'off'|'untracked';
export type LiveLeg = Readonly<{state:LiveState; headline:string; detail:string|null; tone:'ok'|'warn'|'info';
  depart:string|null; arrive:string|null; late:number|null; nextStop:string|null; seen:string|null;
  // Where the bus was when last heard, for the map. Only with a live state that is not in doubt.
  at:readonly [number,number]|null}>;
export type Vehicles = Readonly<{at:number; vehicles:readonly Readonly<{id:string; date:string; seen:number; lat:number; lon:number}>[]}>;
export type LiveView = Readonly<{legs:readonly LiveLeg[]; risks:readonly Readonly<{after:number; text:string; missed:boolean}>[]; credit:string|null; checked:string;
  // Whether asking again soon could change anything: false for a trip days away or long finished.
  poll:boolean}>;

// Feeds older than this are treated as down; a bus silent for longer than this is not called live.
export const feedLimit = 300, signalLimit = 900;
// The longest delay believed from each network. Nearly every TGSRTC match we saw was about two hours
// late, which fits a bus attached to an earlier run far better than a late bus.
const believed:Readonly<Record<string,number>> = Object.freeze({apsrtc:14_400,tgsrtc:1800});
// By day one TGSRTC tracker in six is more than this far ahead of its trip, and those are the ones that pass
// a stop long before its time; no APSRTC tracker is (decision 0039, daytime table).
const ahead = 600;
const DAY = 86_400, IST = 19_800;
function clock(at:number, way:'down'|'up'):string {
  const s = ((at+IST)%DAY+DAY)%DAY, r = (way === 'down' ? s-s%60 : Math.ceil(s/60)*60)%DAY, p = parseSeconds(String(r));
  if (!p.ok) throw new Error('time');
  return formatElapsed(p.value).slice(0,5);
}
const ago = (s:number) => s < 90 ? 'just now' : Math.round(s/60)+' min ago';
const words = (m:number) => m >= 60 ? Math.floor(m/60)+' h '+(m%60 ? m%60+' min ' : '') : m+' min ';
const blank = (state:LiveState, headline:string, detail:string|null = null):LiveLeg => freeze({state,headline,detail,tone:'info' as const,depart:null,arrive:null,late:null,nextStop:null,seen:null,at:null});

// The network a trip's live updates would come from, if any.
export function networkOf(tt:Timetable, trip:number):string|null {
  const t = tripCalls(tt,trip), agency = t ? tt.routes[t.route]?.agency ?? '' : '';
  return t?.key && Object.hasOwn(trackedNetworks,agency) ? trackedNetworks[agency] ?? null : null;
}

type Known = Readonly<{leg:LiveLeg; arriveAt:number; departAt:number; expected:boolean}>;
export function liveView(tt:Timetable, refs:readonly LiveRef[], feeds:Readonly<Record<string,Feed|null>>, now:number, vehicles:Readonly<Record<string,Vehicles|null>> = {}):LiveView|null {
  const index = new Map<string,Map<string,Feed['updates'][number]>>();
  const known:Known[] = [], trips:TripCalls[] = [];
  let credit = false, poll = false;
  for (const ref of refs) {
    const trip = tripCalls(tt,ref.trip), on = trip?.stops[ref.board], off = trip?.stops[ref.alight];
    if (!trip || !on || !off || ref.board >= ref.alight || !realDate(ref.date)) return null;
    trips.push(trip);
    const midnight = serviceMidnight(ref.date), departAt = midnight+on.depart, arriveAt = midnight+off.arrive;
    const plain = (leg:LiveLeg):Known => ({leg,departAt,arriveAt,expected:false});
    const agency = tt.routes[trip.route]?.agency ?? '', network = Object.hasOwn(trackedNetworks,agency) ? trackedNetworks[agency] : undefined;
    const name = (i:number) => tidy(tt.stops[trip.stops[i]?.stop ?? -1]?.name ?? 'the next stop');
    if (!network || !trip.key) { known.push(plain(blank('untracked','No live tracking for this service'))); continue; }
    const feed = feeds[network];
    if (!feed || now-feed.at > feedLimit) { known.push(plain(blank('off','Live tracking is not answering','Showing scheduled times.'))); continue; }
    credit = true;
    if (now > midnight+(trip.stops[0]?.depart ?? 0)-1800 && now < arriveAt+7200) poll = true;
    let byKey = index.get(network);
    if (!byKey) { byKey = new Map(feed.updates.map(u => [keyText(tripKey(u.id))+'|'+u.date,u])); index.set(network,byKey); }
    const u = byKey.get(trip.key+'|'+ref.date.replaceAll('-','')), next = u?.calls[0];
    if (!u || !next) {
      const started = now > midnight+(trip.stops[0]?.depart ?? 0), over = now > arriveAt+3600;
      known.push(plain(over ? blank('quiet','This trip should have finished') : started ? blank('quiet','No signal from this bus','It may be running without tracking. Showing scheduled times.')
        : blank('waiting','Not started yet','Live times appear once the bus sets off.')));
      continue;
    }
    const heard = vehicles[network]?.vehicles.find(v => v.date === u.date && v.id === u.id), where = heard && now-heard.seen <= signalLimit ? [heard.lat,heard.lon] as const : null;
    const silent = now-u.seen;
    if (silent > signalLimit) { known.push(plain(blank('quiet','No recent signal from this bus','Last heard '+ago(silent)+'. Showing scheduled times.'))); continue; }
    const first = u.calls.map(c => { const s = trip.stops.find(x => x.seq === c.seq); return s ? c.time-midnight-s.arrive : null; }).find(x => x !== null) ?? 0;
    if (first > (believed[network] ?? 0)) { known.push(plain(blank('quiet','Tracker does not fit the timetable','It may be following another run of this service. Showing scheduled times.'))); continue; }
    const at = trip.stops.findIndex(s => s.seq >= next.seq), nextStop = at >= 0 ? name(at) : null, seen = 'Signal '+ago(silent);
    // A first call at the feed's own time means "due" with no forecast behind it.
    const call = (i:number) => { const seq = trip.stops[i]?.seq, c = u.calls.find(x => x.seq === seq); return c && !(c === next && c.time <= feed.at+5) ? c.time : null; };
    if (at < 0 || at > ref.board) {
      // Past the stop well before its time: the tracker may be on another run, so this is a doubt, not a fact.
      const early = u.seen < departAt-600;
      const gone = at < 0 || at > ref.alight, there = gone ? null : call(ref.alight);
      known.push({leg:freeze({state:'passed' as const,headline:early ? 'Tracker does not fit the timetable' : gone ? 'This bus has already passed '+name(ref.alight) : 'This bus has already left '+name(ref.board),
        detail:early ? 'It shows the bus past '+name(ref.board)+' before it is due there. Check with the bus station.' : gone ? null : nextStop ? 'Next stop: '+nextStop+'.'+(network === 'tgsrtc' ? ' TGSRTC trackers sometimes jump ahead and back, so check before giving up.' : '') : null,tone:'warn' as const,depart:null,arrive:there === null || early ? null : clock(there,'up'),late:null,nextStop:gone || early ? null : nextStop,seen,at:early ? null : where}),
        departAt,arriveAt:early ? arriveAt : there ?? arriveAt,expected:there !== null && !early});
      continue;
    }
    if (at > 0 && first < -ahead) { known.push(plain(blank('quiet','Tracker does not fit the timetable','It shows the bus well ahead of its times, so it may be following another run. Showing scheduled times.'))); continue; }
    const boardAt = call(ref.board), alightAt = call(ref.alight);
    // A bus does not leave a stop before its published time.
    const leaves = boardAt === null ? null : Math.max(boardAt,departAt), late = leaves === null ? null : Math.max(0,Math.round((leaves-departAt)/60));
    // With no forecast, a bus last heard short of your stop after its time is late by at least that much.
    // Between one overdue tracker in twelve (daytime) and one in six (late evening) stays on the same stop for 20 minutes
    // (decision 0039), so a long overdue next stop is a warning that the bus may be further along.
    const nextDue = midnight+(trip.stops[at]?.arrive ?? 0), overdue = next.time <= feed.at+5 && u.seen-nextDue >= 1200;
    const starts = at === 0 && ref.board === 0;
    const atLeast = late === null && at <= ref.board ? Math.floor((u.seen-departAt)/60) : 0;
    known.push({leg:freeze({state:'live' as const,
      headline:atLeast >= 5 ? 'At least '+words(atLeast)+'late' : late === null ? (at === ref.board ? 'Due at '+name(ref.board)+' now' : 'On its way') : late < 3 ? starts ? 'Not left yet' : 'On time' : words(late)+'late',
      detail:overdue ? at === ref.board ? 'It may have left already: trackers sometimes stick. Check with the bus station.'
        : 'It is long overdue at '+(nextStop ?? 'its next stop')+', '+(ref.board-at)+' before yours. Trackers sometimes stick, so it may be closer than this.' : starts ? 'The bus starts here and its tracker is on.' : at === ref.board ? (late === null ? 'The source gives no exact time for this stop.' : 'It is on the way to your stop now.') : nextStop ? 'Next stop: '+nextStop+', '+(ref.board-at)+' before yours.' : null,
      tone:overdue || (late ?? atLeast) >= 10 ? 'warn' as const : 'ok' as const,depart:leaves === null ? null : clock(leaves,'down'),arrive:alightAt === null ? null : clock(alightAt,'up'),late,nextStop,seen,at:where}),
      departAt:leaves ?? Math.max(departAt,atLeast >= 5 ? u.seen : 0),arriveAt:alightAt ?? arriveAt+Math.max(0,leaves === null ? atLeast*60 : leaves-departAt),expected:leaves !== null || alightAt !== null || atLeast >= 5});
  }
  // Would a late vehicle break the next change? Judged only when a live time is involved.
  const risks:{after:number;text:string;missed:boolean}[] = [];
  for (let i = 1; i < known.length; i++) {
    const a = known[i-1], b = known[i], from = trips[i-1]?.stops[refs[i-1]?.alight ?? -1]?.stop, to = trips[i]?.stops[refs[i]?.board ?? -1]?.stop;
    if (!a || !b || from === undefined || to === undefined || (!a.expected && !b.expected)) continue;
    const spare = b.departAt-a.arriveAt-(walkBetween(tt,from,to) ?? 0), place = tidy(tt.stops[to]?.name ?? 'the change');
    if (spare < 0) risks.push({after:i-1,missed:true,text:'At the moment you would miss the connection at '+place+' by about '+words(Math.ceil(-spare/60)).trim()+'.'});
    else if (spare < 600) risks.push({after:i-1,missed:false,text:'The connection at '+place+' is down to about '+words(Math.floor(spare/60)).trim()+'.'});
  }
  return freeze({legs:known.map(k => k.leg),risks:risks.map(r => freeze(r)),credit:credit ? 'Live bus data: the operator, via reclaim.city' : null,checked:clock(now,'down'),poll});
}

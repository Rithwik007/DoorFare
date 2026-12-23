import { addPaise, formatAmount, parseAmount } from '@doorfare/core';
import { latestStart, shiftDate, stopsNamed } from '@doorfare/timetable';
import type { Timetable } from '@doorfare/timetable';
import { freeze } from './inputs.ts';
import { planTrip } from './trip.ts';
import { walkScales } from './trip.ts';
import type { TripFare, TripOption, WalkPace } from './trip.ts';

// Door to door around a booked overnight bus (decision 0025). The booked bus is a fixed,
// traveller-entered leg: it is never searched, moved or re-timed by DoorFare. The first mile
// is planned backwards to the latest start that reaches the boarding point by the reporting
// time; the last mile forwards from the drop-off. Re-planning after a delay changes only the
// last mile. All times come from timetable searches or are the traveller's own entries.

export type DoorInput = Readonly<{
  home:string; board:string; date:string; departTime:string; reportMinutes:number;
  drop:string; arriveTime:string; arriveNextDay:boolean; destination:string; alightMinutes:number;
  busLabel:string; busFarePaise:number|null; walk?:WalkPace;
}>;
export type DoorView = Readonly<{
  first:TripOption; reportBy:string; spareAtBoarding:string;
  bus:Readonly<{label:string; from:string; to:string; date:string; depart:string; arrive:string; arriveDate:string;
    nextDay:boolean; fare:string|null}>;
  last:TripOption; lastFrom:string; laterOptions:readonly TripOption[];
  fare:TripFare; feeds:readonly Readonly<{name:string; attribution:string; licence:string}>[];
}>;
export type DoorError = 'invalid_input'|'unknown_home'|'unknown_board'|'unknown_drop'|'unknown_destination'
  |'outside_feed'|'cannot_reach_boarding'|'no_last_mile'|'bus_arrives_before_departure';

const hhmm = /^([01]\d|2[0-3]):([0-5]\d)$/;
const secondsOf = (t:string) => { const m = hhmm.exec(t); return m ? Number(m[1])*3600+Number(m[2])*60 : null; };
const clockOf = (s:number) => String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0');
function words(s:number) {
  const m = Math.floor(s/60), h = Math.floor(m/60);
  return s <= 0 ? 'just in time' : m < 1 ? 'under a minute' : h ? h+' h '+(m%60)+' min' : m+' min';
}
function money(paise:number) {
  const a = parseAmount({kind:'exact',paise});
  if (!a.ok) throw new Error('fare');
  return formatAmount(a.value);
}

export function planDoorToDoor(origin:Timetable, destination:Timetable, q:DoorInput):
  Readonly<{ok:true;value:DoorView}|{ok:false;code:DoorError}> {
  const depart = secondsOf(q.departTime), arrive = secondsOf(q.arriveTime);
  if (depart === null || arrive === null || !/^\d{4}-\d{2}-\d{2}$/.test(q.date)
    || !Number.isSafeInteger(q.reportMinutes) || q.reportMinutes < 0 || q.reportMinutes > 180
    || !Number.isSafeInteger(q.alightMinutes) || q.alightMinutes < 0 || q.alightMinutes > 120
    || (q.busFarePaise !== null && !(Number.isSafeInteger(q.busFarePaise) && q.busFarePaise >= 0))
    || q.busLabel.length > 80) return {ok:false,code:'invalid_input'};
  if (!q.arriveNextDay && arrive <= depart) return {ok:false,code:'bus_arrives_before_departure'};
  for (const [tt,name,code] of [[origin,q.home,'unknown_home'],[origin,q.board,'unknown_board'],
    [destination,q.drop,'unknown_drop'],[destination,q.destination,'unknown_destination']] as const)
    if (!stopsNamed(tt,name).length) return {ok:false,code};

  // First mile: latest start that reaches the boarding point by the reporting time.
  const deadline = depart - q.reportMinutes*60;
  if (deadline < 0) return {ok:false,code:'invalid_input'};
  // Station entry and exit at metro ends count: reach the platform earlier, and the street by the deadline.
  const homeStops = stopsNamed(origin,q.home), boardStops = stopsNamed(origin,q.board);
  const metro = (ids:readonly number[]) => ids.every(i => origin.stops[i]?.mode === 'metro');
  const entry = metro(homeStops) ? origin.access?.entry ?? 0 : 0, exit = metro(boardStops) ? origin.access?.exit ?? 0 : 0;
  const latest = latestStart(origin,{date:q.date,from:homeStops,to:boardStops,deadline:deadline-exit,walkScale:walkScales[q.walk ?? 'standard']});
  if (!latest.ok) return {ok:false,code:latest.code === 'outside_feed' ? 'outside_feed' : 'invalid_input'};
  if (latest.value === null) return {ok:false,code:'cannot_reach_boarding'};
  if (latest.value - entry < 0) return {ok:false,code:'cannot_reach_boarding'};
  const first = planTrip(origin,{from:q.home,to:q.board,date:q.date,time:clockOf(latest.value-entry),options:1,walk:q.walk ?? 'standard'});
  if (!first.ok || !first.value.options[0]) return {ok:false,code:first.ok ? 'cannot_reach_boarding' : first.code === 'outside_feed' ? 'outside_feed' : 'cannot_reach_boarding'};
  const firstOption = first.value.options[0];

  // Last mile: from the drop-off, after getting off and out of the bus station.
  const arriveDate = q.arriveNextDay ? shiftDate(q.date,1) : q.date;
  let lastDate = arriveDate, lastStart = arrive + q.alightMinutes*60;
  if (lastStart >= 86_400) { lastStart -= 86_400; lastDate = shiftDate(lastDate,1); }
  const last = planTrip(destination,{from:q.drop,to:q.destination,date:lastDate,time:clockOf(lastStart),options:3,walk:q.walk ?? 'standard'});
  if (!last.ok || !last.value.options[0]) return {ok:false,code:last.ok ? 'no_last_mile' : last.code === 'outside_feed' ? 'outside_feed' : 'no_last_mile'};
  const lastOption = last.value.options[0];

  // Fare: sum of known parts in integer paise; any unknown part makes it a subtotal.
  let total = 0, complete = firstOption.fare.complete && lastOption.fare.complete && q.busFarePaise !== null, known = false;
  for (const part of [firstOption.fare.paise,q.busFarePaise,lastOption.fare.paise]) {
    if (part === null) { complete = false; continue; }
    const sum = addPaise(total,part);
    if (!sum.ok) return {ok:false,code:'invalid_input'};
    total = sum.value as unknown as number; known = true;
  }
  // The spare time at the boarding point: deadline minus the first mile's (rounded-up) arrival.
  const reachedBy = secondsOf(firstOption.arrive.display) ?? deadline;
  return {ok:true,value:freeze({
    first:firstOption, reportBy:clockOf(deadline), spareAtBoarding:words(Math.max(0,deadline-reachedBy)),
    bus:freeze({label:q.busLabel.trim() || 'Your booked bus',from:q.board,to:q.drop,date:q.date,depart:q.departTime,arrive:q.arriveTime,
      arriveDate,nextDay:q.arriveNextDay,fare:q.busFarePaise === null ? null : money(q.busFarePaise)}),
    last:lastOption, lastFrom:clockOf(lastStart), laterOptions:last.value.options.slice(1),
    fare:freeze({text:known ? money(total) : 'Unknown',complete,paise:known ? total : null}),
    feeds:[origin.feed,destination.feed].map(f => freeze({name:f.name,attribution:f.attribution,licence:f.licence}))
  })};
}

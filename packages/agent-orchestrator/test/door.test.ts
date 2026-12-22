import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, latestStart, stopsNamed } from '@doorfare/timetable';
import { planDoorToDoor } from '../src/index.ts';
import type { DoorInput } from '../src/index.ts';

// Two synthetic cities. Positions are generated offsets, not real places.
const at = (m:number) => [10 + m/111_195, 20].map(v => v.toFixed(6)).join(',');
const cal = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231';
const times = (trip:string, a:string, b:string, dep:string, arr:string) => `${trip},${dep},${dep},${a},1\n${trip},${arr},${arr},${b},2`;
// Origin: a metro line Home → Board every 10 min from 16:00, 14 min ride, ₹40.
const originBuilt = compile({'stops.txt':`stop_id,stop_name,stop_lat,stop_lon,zone_id\nH,Home,${at(0)},ZH\nB,Board,${at(9000)},ZB`,
  'routes.txt':'route_id,route_short_name,route_type\nR,C1_RED,1',
  'trips.txt':'route_id,service_id,trip_id\n'+['a','b','c','d','e','f'].map(t => 'R,ALL,'+t).join('\n'),
  'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n'+
    [['a','16:00:00','16:14:00'],['b','16:10:00','16:24:00'],['c','16:20:00','16:34:00'],['d','16:30:00','16:44:00'],['e','16:40:00','16:54:00'],['f','16:50:00','17:04:00']]
      .map(([t,d,a]) => times(t ?? '','H','B',d ?? '',a ?? '')).join('\n'),
  'calendar.txt':cal,'fare_attributes.txt':'fare_id,price,currency_type\nF,40,INR','fare_rules.txt':'fare_id,origin_id,destination_id\nF,ZH,ZB'},
  {name:'Origin',attribution:'synthetic',licence:'test'});
// Destination: buses Drop → Door at 04:45, 04:55, 05:05, 05:15, 24 min ride, no published fares.
const destBuilt = compile({'stops.txt':`stop_id,stop_name,stop_lat,stop_lon\nD,Drop,${at(0)}\nE,Door,${at(9000)}`,
  'routes.txt':'route_id,route_short_name,route_type\nK,KBS-3A,3','trips.txt':'route_id,service_id,trip_id\n'+['p','q','r','s'].map(t => 'K,ALL,'+t).join('\n'),
  'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n'+
    [['p','04:45:00','05:09:00'],['q','04:55:00','05:19:00'],['r','05:05:00','05:29:00'],['s','05:15:00','05:39:00']]
      .map(([t,d,a]) => times(t ?? '','D','E',d ?? '',a ?? '')).join('\n'),'calendar.txt':cal},
  {name:'Destination',attribution:'synthetic',licence:'test'});
if (!originBuilt.ok || !destBuilt.ok) throw new Error('fixture');
const origin = originBuilt.value, dest = destBuilt.value;
const base:DoorInput = {home:'Home',board:'Board',date:'2026-12-16',departTime:'17:30',reportMinutes:30,drop:'Drop',arriveTime:'04:37',
  arriveNextDay:true,destination:'Door',alightMinutes:10,busLabel:'8207',busFarePaise:97000};

test('latestStart finds the last minute that still arrives by the deadline',()=>{
  const q = {date:'2026-12-16',from:stopsNamed(origin,'Home'),to:stopsNamed(origin,'Board')};
  // Deadline 17:00: the 16:40 train arrives 16:54; from 16:41 the next one arrives 17:04, too late.
  assert.deepEqual(latestStart(origin,{...q,deadline:17*3600}),{ok:true,value:16*3600+40*60});
  // Deadline 16:14 exactly: the 16:00 train arrives on the dot, so 16:00 is the latest start.
  assert.deepEqual(latestStart(origin,{...q,deadline:16*3600+14*60}),{ok:true,value:16*3600});
  assert.deepEqual(latestStart(origin,{...q,deadline:16*3600+13*60}),{ok:true,value:null});
});

test('R22 door to door: latest start, the booked bus unchanged, last mile after getting off',()=>{
  const r = planDoorToDoor(origin,dest,base);
  assert.ok(r.ok);
  const v = r.value;
  // Report by 17:30 − 30 min = 17:00; both ends are metro stations, so 2 min to get out at Board
  // makes the platform deadline 16:58: the 16:40 train (arrives 16:54) is the last that works.
  // 4 min to get in at Home means leaving the street at 16:36; out at Board by 16:56: 4 min spare.
  assert.deepEqual([v.reportBy,v.first.depart.display,v.first.arrive.display,v.spareAtBoarding],['17:00','16:36','16:56','4 min']);
  assert.deepEqual(v.first.legs.map(l => l.kind === 'walk' ? l.note : l.route),['enter','Red line','exit']);
  // The bus is echoed exactly as entered, arriving the next day.
  assert.deepEqual([v.bus.depart,v.bus.arrive,v.bus.arriveDate,v.bus.label,v.bus.fare],['17:30','04:37','2026-12-17','8207','₹970']);
  // Off the bus 04:37 + 10 min = 04:47; the 04:55 bus reaches the door at 05:19.
  assert.deepEqual([v.lastFrom,v.last.depart.display,v.last.arrive.display],['04:47','04:55','05:19']);
  // ₹40 metro + ₹970 bus = 4,000 + 97,000 = 101,000 paise; the city bus has no fare, so it is a subtotal.
  assert.deepEqual(v.fare,{text:'₹1010',complete:false,paise:101000});
});

test('R30 a late bus changes only the last mile; the first mile and bus stay as booked',()=>{
  const on = planDoorToDoor(origin,dest,base), late = planDoorToDoor(origin,dest,{...base,arriveTime:'05:00'});
  assert.ok(on.ok && late.ok);
  assert.deepEqual(late.value.first,on.value.first);
  assert.equal(late.value.bus.depart,'17:30');
  // 05:00 + 10 min = 05:10: the 05:15 bus, door at 05:39.
  assert.deepEqual([late.value.last.depart.display,late.value.last.arrive.display],['05:15','05:39']);
  // Too late for every bus in the timetable: say so, never invent one.
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,arriveTime:'05:10'}),{ok:false,code:'no_last_mile'});
});

test('R34 impossible or malformed plans fail closed with a code',()=>{
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,departTime:'16:20'}),{ok:false,code:'cannot_reach_boarding'});
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,arriveNextDay:false}),{ok:false,code:'bus_arrives_before_departure'});
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,home:'Nowhere'}),{ok:false,code:'unknown_home'});
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,destination:'Mars'}),{ok:false,code:'unknown_destination'});
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,departTime:'5:30'}),{ok:false,code:'invalid_input'});
  assert.deepEqual(planDoorToDoor(origin,dest,{...base,busFarePaise:-1}),{ok:false,code:'invalid_input'});
  // No bus fare entered: the total is the known metro part only, marked incomplete.
  const unpriced = planDoorToDoor(origin,dest,{...base,busFarePaise:null});
  assert.ok(unpriced.ok);
  assert.deepEqual([unpriced.value.fare.text,unpriced.value.fare.complete,unpriced.value.bus.fare],['₹40',false,null]);
});

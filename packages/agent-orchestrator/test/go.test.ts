import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileFeeds, decodeTimetable, encodeTimetable, search, tidy } from '@doorfare/timetable';
import type { Timetable } from '@doorfare/timetable';
import { autoPaise, findPlaces, panelFor, planGo, ridePanel } from '../src/index.ts';

// Synthetic region. Positions are generated metres north of an invented origin, not real places:
// Arula (bus stand 0 m, railway station 1,000 m), Bela (bus stand 60 km), Cila (station 200 km), and
// two villages both called Rampur, 10 km and 100 km out.
const at = (m:number) => [10+m/111_195,20].map(v => v.toFixed(6)).join(',');
const csv = (...rows:string[]) => rows.join('\n');
const everyDay = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231';
const bus = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`A,ARULA Bus Station,${at(0)}`,`B,Bela Bus Station,${at(60_000)}`,`R1,Rampur,${at(10_000)}`,`R2,Rampur,${at(100_000)}`),
  'routes.txt':csv('route_id,route_short_name,route_long_name,route_type','R,77,ARULA - Bela,3','Q,88,Bela - Rampur,3'),
  'trips.txt':csv('route_id,service_id,trip_id','R,ALL,b1','R,ALL,b2','R,ALL,fast','Q,ALL,q1'),
  'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','b1,08:00:00,08:00:00,A,1','b1,08:20:00,08:20:00,R1,2','b1,09:30:00,09:30:00,B,3',
    'b2,10:00:00,10:00:00,A,1','b2,10:20:00,10:20:00,R1,2','b2,11:30:00,11:30:00,B,3',
    // 60 km in 20 minutes is 180 km/h: a source error, never a bus.
    'fast,08:30:00,08:30:00,A,1','fast,08:50:00,08:50:00,B,2','q1,12:00:00,12:00:00,B,1','q1,13:00:00,13:00:00,R2,2'),'calendar.txt':everyDay};
// Train 11 starts two days before it reaches Arula: 49:00 is 01:00 on the third day.
const rail = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`Z,ZETA JN,${at(-900_000)}`,`AS,ARULA JN,${at(1000)}`,`CS,CILA,${at(200_000)}`),
  'routes.txt':csv('route_id,route_short_name,route_long_name,route_type','T,11,ZETA CILA EXPRESS,2'),'trips.txt':csv('route_id,service_id,trip_id,trip_headsign','T,ALL,t1,CILA'),
  'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','t1,20:00:00,20:00:00,Z,1','t1,48:55:00,49:00:00,AS,2','t1,52:00:00,52:00:00,CS,3'),'calendar.txt':everyDay};
function region():Timetable {
  const r = compileFeeds([{key:'b',files:bus},{key:'r',files:rail}],{name:'test',attribution:'synthetic',licence:'test only',railWalkMetres:1500,railEntrySeconds:600,maxBusKmh:85,maxRailKmh:165,places:true});
  if (!r.ok) assert.fail(r.code);
  return r.value;
}
const tt = region(), id = (q:string) => findPlaces(tt,q)[0]?.id ?? -1;
const go = (from:string,to:string,time:string,kind:'any'|'bus'|'train' = 'any') => planGo(tt,{from:id(from),to:id(to),date:'2026-12-23',time,kind});

test('0037 a town joins its bus stand and railway station; same-named villages far apart stay separate',()=>{
  assert.deepEqual(findPlaces(tt,'arula')[0],{id:id('arula'),name:'Arula',kind:'town',near:'',modes:['bus','rail']});
  assert.equal(findPlaces(tt,'rampur').length,2);
  assert.equal(tidy('MGBS'),'MGBS'); assert.equal(tidy('NIZAMABAD Bus Station'),'Nizamabad Bus Station');
  assert.ok(!/\d+\.\d{4,}/.test(JSON.stringify(tt)),'no coordinates survive');
});

test('0037 a trip whose own times are impossible is left out, and counted',()=>{
  assert.equal(tt.dropped,1);
  const r = go('arula','bela','08:10');
  // The 08:30 "fast" bus is gone, so the next is 10:00.
  assert.deepEqual(r.ok && r.value.options.map(o => [o.depart.display,o.arrive.display])[0],['10:00','11:30']);
});

test('0037 a train on day 3 of its run can be boarded, and tomorrow is searched in the evening',()=>{
  // Asked at 00:30: the train that left Zeta two days ago calls at 01:00 and reaches Cila at 04:00.
  const early = go('arula','cila','00:30');
  assert.deepEqual(early.ok && [early.value.options[0]?.depart.display,early.value.options[0]?.arrive.display,early.value.options[0]?.depart.day],['01:00','04:00',0]);
  // Asked at 22:00: the next one is 01:00 tomorrow, shown with its real date.
  const late = go('arula','cila','22:00'), o = late.ok ? late.value.options[0] : undefined;
  assert.deepEqual([o?.depart.display,o?.depart.day,o?.depart.date],['01:00',1,'2026-12-24']);
  assert.equal(late.ok && late.value.options[0]?.legs[0]?.kind === 'ride' && late.value.options[0].legs[0].name,'Zeta Cila Express');
  assert.deepEqual(go('arula','cila','08:00','bus'),{ok:false,code:'no_route'});
});

test('0037 the search default is unchanged: today and yesterday only, so a day-3 call is missed unless asked for',()=>{
  const a = tt.stops.findIndex(s => s.name === 'ARULA JN'), c = tt.stops.findIndex(s => s.name === 'CILA');
  // 49:00 is 25:00 today for the train that left yesterday, and 01:00 today for the one before.
  const first = (daysBack?:number) => { const r = search(tt,{date:'2026-12-23',from:[a],to:[c],departAfter:1800,...(daysBack ? {daysBack} : {})}); return r.ok ? r.value[0]?.depart : r.code; };
  assert.deepEqual([first(),first(2)],[90_000,3600]);
  assert.deepEqual(search(tt,{date:'2026-12-23',from:[a],to:[c],departAfter:0,daysBack:9}),{ok:false,code:'invalid_time'});
});

test('0037 the binary pack gives back the same timetable and the same answers; damage is refused',()=>{
  const bytes = encodeTimetable(tt), back = decodeTimetable(bytes);
  const plain = (t:Timetable) => JSON.parse(JSON.stringify({...t,footpaths:t.footpaths,patterns:t.patterns.map(p => ({route:p.route,stops:[...p.stops],trips:p.trips.map(x => ({...x,arr:[...x.arr],dep:[...x.dep]}))}))})) as unknown;
  assert.deepEqual(plain(back),plain(tt));
  const q = {from:id('arula'),to:id('rampur'),date:'2026-12-23',time:'07:00'};
  assert.deepEqual(planGo(back,q),planGo(tt,q));
  // A pooled buffer is not always aligned to 4 bytes.
  const shifted = new Uint8Array(bytes.length+1); shifted.set(bytes,1);
  assert.deepEqual(plain(decodeTimetable(shifted.subarray(1))),plain(tt));
  assert.throws(() => decodeTimetable(bytes.subarray(0,bytes.length-4)),/truncated/);
  assert.throws(() => decodeTimetable(new Uint8Array(20)),/not_a_timetable_pack/);
});

test('0037 the leg panel lists direct services, marks the chosen one, never invents a fare, links only to fixed sites',()=>{
  const r = go('arula','bela','07:00'), leg = r.ok ? r.value.options[0]?.legs[0] : undefined;
  if (leg?.kind !== 'ride') assert.fail('leg');
  const p = panelFor(tt,{fromStop:leg.fromStop,toStop:leg.toStop,mode:leg.mode,date:leg.depart.date,after:leg.depart.display,number:leg.number});
  if (!p.ok) assert.fail(p.code);
  assert.deepEqual(p.value.departures.map(d => [d.depart.display,d.chosen]),[['08:00',true],['10:00',false]]);
  assert.equal(p.value.fare,null); assert.equal(p.value.total,2);
  assert.ok(p.value.links.length > 0 && p.value.links.every(l => l.url.startsWith('https://')));
  assert.deepEqual(panelFor(tt,{fromStop:-1,toStop:0,mode:'bus',date:'2026-12-23',after:'08:00',number:''}),{ok:false,code:'invalid_leg'});
});

test('0037 auto tariff in integer paise: ₹30 to 1.6 km, ₹1.40 per further 100 m, 1.5 times at night',()=>{
  assert.equal(autoPaise(1600,false),3000);
  assert.equal(autoPaise(1601,false),3140);
  // 5 km: 3,400 m beyond the first 1.6 km is 34 steps × 140 = 4,760; plus 3,000 = 7,760 paise.
  assert.equal(autoPaise(5000,false),7760);
  assert.equal(autoPaise(5000,true),11640);
  const r = (people:number,at:string) => { const x = ridePanel({metres:5000,people,at}); return x.ok ? [x.value.auto?.vehicles,x.value.night] : x.code; };
  assert.deepEqual([r(3,'22:59'),r(4,'23:00'),r(1,'04:59'),r(1,'05:00')],[[1,false],[2,true],[1,true],[1,false]]);
  assert.equal(r(0,'08:00'),'invalid_ride');
});

test('0037 a change with under 30 minutes to spare is called out with its place',()=>{
  // Bus 77 reaches Bela at 11:30 and bus 88 leaves at 12:00: exactly 30 minutes is not flagged.
  const r = go('arula','rampur','09:30');
  const far = findPlaces(tt,'rampur').map(p => planGo(tt,{from:id('arula'),to:p.id,date:'2026-12-23',time:'09:30'}));
  const two = far.flatMap(x => x.ok ? x.value.options : []).find(o => o.rides === 2);
  assert.ok(r.ok); assert.equal(two?.arrive.display,'13:00'); assert.equal(two?.tight,null);
});

test('0037 bad questions fail closed',()=>{
  assert.deepEqual(go('arula','arula','08:00'),{ok:false,code:'same_place'});
  assert.deepEqual(go('nowhere','bela','08:00'),{ok:false,code:'unknown_from'});
  assert.deepEqual(go('arula','bela','25:00'),{ok:false,code:'invalid_time'});
});

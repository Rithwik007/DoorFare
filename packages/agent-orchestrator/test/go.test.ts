import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileFeeds, decodeTimetable, encodeTimetable, search, tidy, tripCalls } from '@doorfare/timetable';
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

// Same place, TGSRTC in one build and MSRTC in the other: the tariff follows the operator.
const placeRunBy = (agency:string) => {
  const r = compileFeeds([{key:'p',files:{...bus,'routes.txt':bus['routes.txt'].replace('route_id,','route_id,agency_id,').replace('R,77',`R,${agency},77`).replace('Q,88',`Q,${agency},88`)}}],{name:'p',attribution:'synthetic',licence:'test only',places:true});
  if (!r.ok) assert.fail(r.code);
  return r.value;
};
const tg = placeRunBy('TGSRTC'), tgStop = tg.stops.findIndex(s => s.name === 'Bela Bus Station');
test('0038 the Telangana auto tariff is never used for a place in another state',()=>{
  const q = {metres:5000,people:2,at:'08:00',stop:tgStop}, here = ridePanel(q,tg), other = ridePanel(q,placeRunBy('MSRTC')), none = ridePanel(q);
  assert.deepEqual([here.ok && here.value.auto?.total,here.ok && here.value.autoNote],['₹77.60',null]);
  for (const x of [other,none]) assert.ok(x.ok && x.value.auto === null && /only have a verified tariff for Telangana/.test(x.value.autoNote ?? ''));
});

test('0037 auto tariff in integer paise: ₹30 to 1.6 km, ₹1.40 per further 100 m, 1.5 times at night',()=>{
  assert.equal(autoPaise(1600,false),3000);
  assert.equal(autoPaise(1601,false),3140);
  // 5 km: 3,400 m beyond the first 1.6 km is 34 steps × 140 = 4,760; plus 3,000 = 7,760 paise.
  assert.equal(autoPaise(5000,false),7760);
  assert.equal(autoPaise(5000,true),11640);
  const r = (people:number,at:string) => { const x = ridePanel({metres:5000,people,at,stop:tgStop},tg); return x.ok ? [x.value.auto?.vehicles,x.value.night] : x.code; };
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

// Second synthetic region (decision 0038): a metro with two lines and one ticket, a headway line, a
// feed that names whole towns, a stop placed wrongly and a bus whose last stop is on the wrong day.
const south = (() => {
  const metro = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon,zone_id',`m1,North,${at(0)},m1`,`m2a,Middle,${at(5000)},m2`,`m2b,Middle,${at(5050)},m2`,`m3,South,${at(10_000)},m3`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','red,hmr,R,1','green,hmr,G,1'),'trips.txt':csv('route_id,service_id,trip_id','red,ALL,r1','green,ALL,g'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence,timepoint','r1,08:00:00,08:00:00,m1,1,1','r1,08:10:00,08:10:00,m2a,2,1','g,00:00:00,00:00:00,m2b,1,1','g,00:09:00,00:09:00,m3,2,1'),
    'frequencies.txt':csv('trip_id,start_time,end_time,headway_secs,exact_times','g,08:00:00,09:00:00,720,0'),
    'fare_attributes.txt':csv('fare_id,price,currency_type','f11,11.00,INR','f28,28.00,INR'),'fare_rules.txt':csv('fare_id,origin_id,destination_id','f11,m1,m2','f11,m2,m3','f28,m1,m3'),'calendar.txt':everyDay};
  const buses = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`P,Pura Bus Station,${at(300_000)}`,`X,Wrong Place,${at(700_000)}`,`Y,Yalam,${at(330_000)}`,`Z,Zada,${at(360_000)}`,`V,Vada,${at(390_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','b,APSRTC,5,3'),'trips.txt':csv('route_id,service_id,trip_id','b,ALL,b1','b,ALL,b2'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','b1,06:00:00,06:00:00,P,1','b1,06:20:00,06:20:00,X,2','b1,06:45:00,06:45:00,Y,3','b1,07:30:00,07:30:00,Z,4','b1,08:15:00,08:15:00,V,5',
      'b2,09:00:00,09:00:00,P,1','b2,09:45:00,09:45:00,Y,2','b2,10:30:00,10:30:00,Z,3','b2,35:15:00,35:15:00,V,4'),'calendar.txt':everyDay};
  const town = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`p,Pura,${at(301_000)}`,`q,Qila,${at(500_000)}`),'routes.txt':csv('route_id,agency_id,route_short_name,route_type','t,MSRTC,PQ,3'),
    'trips.txt':csv('route_id,service_id,trip_id','t,ALL,t1'),'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence,timepoint','t1,12:00:00,12:00:00,p,1,1','t1,16:00:00,16:00:00,q,2,0'),'calendar.txt':everyDay};
  const r = compileFeeds([{key:'m',files:metro},{key:'b',files:buses},{key:'t',files:town,towns:true}],{name:'south',attribution:'synthetic',licence:'test only',railWalkMetres:1500,railEntrySeconds:600,maxBusKmh:85,places:true});
  if (!r.ok) assert.fail(r.code);
  return decodeTimetable(encodeTimetable(r.value));
})();
const sid = (q:string) => findPlaces(south,q)[0]?.id ?? -1;
const sgo = (from:string,to:string,time:string) => { const r = planGo(south,{from:sid(from),to:sid(to),date:'2026-12-23',time}); if (!r.ok) assert.fail(r.code); return r.value.options; };
const rides = (o:ReturnType<typeof sgo>[number]|undefined) => (o?.legs ?? []).flatMap(l => l.kind === 'ride' ? [l] : []);

test('0038 one metro ticket covers a change of line, and a headway line is marked estimated',()=>{
  // Red reaches Middle 08:10. Green runs 08:00, 08:12, 08:24; 54 s to the other platform and
  // two minutes for a metro change is 08:12:54, so the 08:12 is missed and the 08:24 is taken.
  const legs = rides(sgo('north','south','07:30')[0]);
  assert.deepEqual(legs.map(l => [l.operator,l.number,l.depart.display,l.fare,l.estimated]),[['Hyderabad Metro','Red line','08:00','₹28',false],['Hyderabad Metro','Green line','08:24',null,true]]);
});

test('0038 ten minutes are allowed for a change after a walk too',()=>{
  // Two bus stands 100 m apart: 109 s on foot. In at 09:00, so out no earlier than 09:11:49.
  const f = (leave:string[]) => ({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`A,Asha Bus Station,${at(0)}`,`B,Bina Bus Station,${at(40_000)}`,`C,Bina New Stand,${at(40_100)}`,`D,Dala Bus Station,${at(80_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','r,TGSRTC,1,3','s,TGSRTC,2,3'),'trips.txt':csv('route_id,service_id,trip_id','r,ALL,x',...leave.map((_,i) => 's,ALL,y'+i)),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','x,08:00:00,08:00:00,A,1','x,09:00:00,09:00:00,B,2',...leave.flatMap((t,i) => [`y${i},${t}:00,${t}:00,C,1`,`y${i},11:30:00,11:30:00,D,2`])),'calendar.txt':everyDay});
  const r = compileFeeds([{key:'w',files:f(['09:05','09:12'])}],{name:'w',attribution:'synthetic',licence:'test only',places:true});
  if (!r.ok) assert.fail(r.code);
  const p = (q:string) => findPlaces(r.value,q)[0]?.id ?? -1, g = planGo(r.value,{from:p('asha'),to:p('dala'),date:'2026-12-23',time:'07:30'});
  assert.deepEqual(g.ok && rides(g.value.options[0]).map(l => l.depart.display),['08:00','09:12']);
});

test('0038 a misplaced stop and a wrong-day last stop are left out, never moved',()=>{
  assert.deepEqual([south.dropped,south.repaired],[undefined,2]);
  assert.deepEqual(sgo('pura','zada','05:00').map(o => [o.depart.display,o.arrive.display,o.arrive.day]).slice(0,2),[['06:00','07:30',0],['09:00','10:30',0]]);
  assert.equal(sgo('pura','vada','08:30').some(o => o.duration.startsWith('26 h')),false);
});

test('0038 a feed of whole towns joins the town, names its operator and says its arrival is estimated',()=>{
  assert.equal(findPlaces(south,'pura')[0]?.kind,'town');
  const leg = rides(sgo('pura','qila','08:00')[0])[0];
  if (!leg) assert.fail('leg');
  assert.deepEqual([leg.operator,leg.estimated,leg.fare],['MSRTC',true,null]);
  const p = panelFor(south,{fromStop:leg.fromStop,toStop:leg.toStop,mode:'bus',date:'2026-12-23',after:'12:00',number:leg.number,agency:leg.agency});
  assert.deepEqual(p.ok && p.value.links.map(l => l.label),['MSRTC','redBus']);
  // Its stop is 1 km from the bus station: at least 15 minutes is allowed for the change.
  const a = south.stops.findIndex(s => s.name === 'Pura'), b = south.stops.findIndex(s => s.name === 'Pura Bus Station');
  assert.ok((south.footpaths.find(f => f[0] === a && f[1] === b)?.[2] ?? 0) >= 900);
});

test('0039 the panel shows the planned service at the planned stops, even with two stations in one town',()=>{
  // One train calls at both stations of Arula: 08:00 and 08:20. The plan boards at the first.
  const f = {'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`b,Arula Bus Station,${at(0)}`,`x,ARULA JN,${at(800)}`,`y,ARULA CITY,${at(6000)}`,`z,DALA,${at(90_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','t,1,99,2','u,TGSRTC,5,3'),'trips.txt':csv('route_id,service_id,trip_id','t,ALL,t1','u,ALL,u1'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','t1,08:00:00,08:00:00,x,1','t1,08:20:00,08:20:00,y,2','t1,09:40:00,09:40:00,z,3','u1,05:00:00,05:00:00,b,1','u1,07:30:00,07:30:00,z,2'),'calendar.txt':everyDay};
  const r = compileFeeds([{key:'s',files:f}],{name:'s',attribution:'synthetic',licence:'test only',railWalkMetres:1500,places:true});
  if (!r.ok) assert.fail(r.code);
  const tt2 = r.value, a = tt2.stops.findIndex(s => s.name === 'ARULA JN'), z = tt2.stops.findIndex(s => s.name === 'DALA');
  assert.equal(findPlaces(tt2,'arula')[0]?.modes.length,2);
  const trip = [0,1].find(t => tt2.routes[tripCalls(tt2,t)?.route ?? -1]?.mode === 'rail') ?? -1;
  const p = panelFor(tt2,{fromStop:a,toStop:z,mode:'rail',date:'2026-12-23',after:'08:00',number:'99',agency:'1',ref:{trip,date:'2026-12-23',board:0,alight:2}});
  assert.deepEqual(p.ok && p.value.departures.map(d => [d.depart.display,d.from,d.chosen]),[['08:00','Arula JN',true]]);
});

test('0038 arriveBefore only prunes: it never changes a journey that beats it',()=>{
  const from = [south.stops.findIndex(s => s.name === 'North')], to = [south.stops.findIndex(s => s.name === 'South')], q = {date:'2026-12-23',from,to,departAfter:27_000};
  const all = search(south,q), arrive = all.ok ? all.value[0]?.arrive ?? 0 : 0;
  assert.deepEqual(search(south,{...q,arriveBefore:arrive+1}),all);
  assert.deepEqual(search(south,{...q,arriveBefore:arrive}),{ok:true,value:[]});
});

// Third synthetic region (decision 0041), from faults found by reading 20 everyday trips.
const pick = (tt:Timetable,q:string) => findPlaces(tt,q)[0]?.id ?? -1;
const make = (files:Record<string,string>):Timetable => { const r = compileFeeds([{key:'x',files:{...files,'calendar.txt':everyDay}}],{name:'x',attribution:'synthetic',licence:'test only',railWalkMetres:1500,railEntrySeconds:600,places:true}); if (!r.ok) assert.fail(r.code); return r.value; };
const plan = (tt:Timetable,a:string,b:string,time:string) => { const r = planGo(tt,{from:pick(tt,a),to:pick(tt,b),date:'2026-12-23',time}); if (!r.ok) assert.fail(r.code); return r.value; };

test('0041 a metro trip with a line change is offered beside a slower direct bus, and is not called tight',()=>{
  // Metro 09:00 to 09:50 with a change; bus 09:20 to 09:55. A line change is minutes, not a 20 minute penalty.
  const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`m1,Nila,${at(0)}`,`b1,Nila,${at(120)}`,`m2,Madhya,${at(8000)}`,`m3,Rekha,${at(16_000)}`,`b3,Rekha,${at(16_100)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','red,hmr,R,1','blue,hmr,B,1','bus,TGSRTC,195,3'),'trips.txt':csv('route_id,service_id,trip_id','red,ALL,r','blue,ALL,b','bus,ALL,u'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','r,09:00:00,09:00:00,m1,1','r,09:25:00,09:25:00,m2,2','b,09:28:00,09:28:00,m2,1','b,09:50:00,09:50:00,m3,2','u,09:20:00,09:20:00,b1,1','u,09:55:00,09:55:00,b3,2')});
  const v = plan(tt2,'nila','rekha','08:55');
  // (Tomorrow's 09:20 bus follows them.)
  assert.deepEqual(v.options.slice(0,2).map(o => [o.depart.display,o.arrive.display,o.legs.filter(l => l.kind === 'ride').map(l => l.kind === 'ride' && l.mode).join('+'),o.tight]),[['09:00','09:50','metro+metro',null],['09:20','09:55','bus',null]]);
});

test('0041 nobody is told to leave hours early for a connection: the last first bus with half an hour to spare is used',()=>{
  // Four buses reach Bela; the only onward bus leaves at 12:00. 10:30 arrives 11:30, exactly 30 minutes before.
  const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,Arula Bus Station,${at(0)}`,`b,Bela Bus Station,${at(40_000)}`,`c,Cila Bus Station,${at(80_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3','q,TGSRTC,2,3'),'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1','p,ALL,p2','p,ALL,p3','p,ALL,p4','q,ALL,q1'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence',...['07:00,08:00','09:00,10:00','10:30,11:30','10:45,11:45'].flatMap((x,i) => { const [d,r] = x.split(','); return [`p${i+1},${d}:00,${d}:00,a,1`,`p${i+1},${r}:00,${r}:00,b,2`]; }),'q1,12:00:00,12:00:00,b,1','q1,13:00:00,13:00:00,c,2')});
  const o = plan(tt2,'arula','cila','06:30').options;
  // The 10:45, 15 minutes before the change, is shown after it with its warning.
  assert.deepEqual(o.slice(0,2).map(x => [x.depart.display,x.arrive.display,x.duration,x.tight !== null]),[['10:30','13:00','2 h 30 min',false],['10:45','13:00','2 h 15 min',true]]);
  // The live reference still names the bus that is shown.
  const leg = o[0]?.legs[0]; assert.ok(leg?.kind === 'ride');
  assert.equal(tripCalls(tt2,leg.ref.trip)?.stops[leg.ref.board]?.depart,10.5*3600);
});

test('0041 an arrival rounded up across midnight keeps the right date for its exact time',()=>{
  const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,Arula Bus Station,${at(0)}`,`b,Bela Bus Station,${at(40_000)}`),'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3'),
    'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1'),'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,23:00:00,23:00:00,a,1','p1,23:59:30,23:59:30,b,2')});
  const x = plan(tt2,'arula','bela','22:00').options[0]?.arrive;
  assert.deepEqual([x?.display,x?.date,x?.day,x?.exact,x?.exactDate],['00:00','2026-12-24',1,'23:59:30','2026-12-23']);
});

test('0041 a trip with trains only says that buses may still run; one with a bus does not',()=>{
  const cila = plan(tt,'arula','cila','00:30'), bela = plan(tt,'arula','bela','07:00');
  assert.match(cila.note ?? '',/no suitable bus/); assert.equal(bela.note,null);
});

test('0041 two spellings of one town join, but not across a long distance',()=>{
  const town = (far:number) => { const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,ANANTHARA Bus Station,${at(0)}`,`r,ANANTARA,${at(far)}`,`z,ZEDA,${at(300_000)}`),'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3','t,1,7,2'),
    'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1','t,ALL,t1'),'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,08:00:00,08:00:00,a,1','p1,13:00:00,13:00:00,z,2','t1,09:00:00,09:00:00,r,1','t1,12:00:00,12:00:00,z,2')});
    return findPlaces(tt2,'ananthara').find(p => p.kind === 'town')?.modes; };
  assert.deepEqual([town(3000),town(40_000)],[['bus','rail'],['bus']]);
});

test('0042 a town opens from its spellings, slips, consonants and Telugu script; the town comes before its own station',()=>{
  // The bus feed says NIZAMABADU, the train feed NIZAMABAD, 3 km apart.
  const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`b,NIZAMABADU Bus Station,${at(0)}`,`r,NIZAMABAD JN,${at(3000)}`,`k,Khammam Bus Station,${at(90_000)}`,`m,KEM Bus Station,${at(150_000)}`,`z,ZEDA,${at(200_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3','t,1,7,2'),'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1','t,ALL,t1'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,08:00:00,08:00:00,b,1','p1,10:00:00,10:00:00,k,2','p1,11:30:00,11:30:00,m,3','t1,09:00:00,09:00:00,r,1','t1,12:00:00,12:00:00,z,2')});
  const first = (q:string) => { const p = findPlaces(tt2,q)[0]; return p && [p.name,p.kind,p.modes.length]; };
  for (const q of ['nizamabadu','nizamabad','NIZAMABAD ','nizmabad','nijamabad','నిజామాబాద్']) assert.deepEqual(first(q),['Nizamabadu','town',2],q);
  assert.equal(first('ఖమ్మం')?.[0],'Khammam');
  for (const q of ['','x','zzzzz','!!!','<b>','క']) assert.deepEqual(findPlaces(tt2,q),[],q);
});

test('0042 direction notes in any form leave the stop name alone, and look-alike stops are told apart',()=>{
  assert.deepEqual(['GOPUR X ROADtwd Medak','Market (Twd Station)','Depot -Towards Kothi','Water Tank Twds Uppal','Twd Bazar'].map(tidy),['Gopur X Road','Market','Depot','Water Tank','Bazar']);
});

test('0042 two walking links are never chained into one long walk',()=>{
  // The bus calls at Bina, then Bina Halt 1,400 m on; Cila Road is 1,400 m further, over the 1.5 km limit from Bina.
  const tt2 = make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,Arula Bus Station,${at(0)}`,`b,Bina Bus Station,${at(40_000)}`,`h,BINA HALT,${at(41_400)}`,`c,Cila Bus Station,${at(42_800)}`,`d,Dala Bus Station,${at(90_000)}`,`z,ZEDA,${at(200_000)}`),
    'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3','q,TGSRTC,2,3','t,1,7,2'),'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1','q,ALL,q1','t,ALL,t1'),
    'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,08:00:00,08:00:00,a,1','p1,09:00:00,09:00:00,b,2','q1,12:00:00,12:00:00,c,1','q1,13:00:00,13:00:00,d,2','t1,20:00:00,20:00:00,h,1','t1,22:00:00,22:00:00,z,2')});
  assert.deepEqual(planGo(tt2,{from:pick(tt2,'arula'),to:pick(tt2,'dala'),date:'2026-12-23',time:'07:00'}),{ok:false,code:'no_route'});
});

test('0042 dates that do not exist are refused everywhere',()=>{
  for (const date of ['2026-02-29','2026-02-31','2026-13-01','2026-00-10','2026-04-31','9999-12-31','26-12-23','']) {
    assert.deepEqual(planGo(tt,{from:id('arula'),to:id('bela'),date,time:'08:00'}),{ok:false,code:'invalid_date'},date);
    assert.equal(panelFor(tt,{fromStop:0,toStop:1,mode:'bus',date,after:'08:00',number:''}).ok,false,date);
  }
  assert.equal(planGo(tt,{from:id('arula'),to:id('bela'),date:'2026-12-31',time:'08:00'}).ok,true);
});

test('0042 a bus that crawls for hours or stands at a stop for hours is a source error',()=>{
  const run = (last:string,wait = '08:20:00') => make({'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,Asha Bus Station,${at(0)}`,`b,Bina,${at(10_000)}`,`c,Cila Bus Station,${at(27_000)}`),'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3'),
    'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1','p,ALL,p2'),'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,08:00:00,08:00:00,a,1',`p1,08:20:00,${wait},b,2`,`p1,${last},${last},c,3`,'p2,10:00:00,10:00:00,a,1','p2,11:00:00,11:00:00,c,2'),'calendar.txt':everyDay});
  const kept = (t:Timetable) => t.patterns.reduce((n,p) => n+p.trips.length,0), limited = (last:string,wait?:string) => {
    const r = compileFeeds([{key:'x',files:{'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`a,Asha Bus Station,${at(0)}`,`b,Bina,${at(10_000)}`,`c,Cila Bus Station,${at(27_000)}`),'routes.txt':csv('route_id,agency_id,route_short_name,route_type','p,TGSRTC,1,3'),'trips.txt':csv('route_id,service_id,trip_id','p,ALL,p1'),
      'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','p1,08:00:00,08:00:00,a,1',`p1,08:20:00,${wait ?? '08:20:00'},b,2`,`p1,${last},${last},c,3`),'calendar.txt':everyDay}}],{name:'x',attribution:'s',licence:'t',maxBusKmh:85,places:true});
    return r.ok ? kept(r.value) : r.code; };
  assert.equal(kept(run('09:00:00')),2);
  assert.equal(limited('09:00:00'),1);
  // 27 km in 4 h 30 min, and a 3 h 10 min stand: nothing sensible is left, so the feed has no trips.
  assert.equal(limited('12:30:00'),'no_trips'); assert.equal(limited('12:00:00','11:30:00'),'no_trips');
});

test('0037 bad questions fail closed',()=>{
  assert.deepEqual(go('arula','arula','08:00'),{ok:false,code:'same_place'});
  assert.deepEqual(go('nowhere','bela','08:00'),{ok:false,code:'unknown_from'});
  assert.deepEqual(go('arula','bela','25:00'),{ok:false,code:'invalid_time'});
});

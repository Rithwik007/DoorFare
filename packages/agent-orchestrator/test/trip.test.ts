import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '@doorfare/timetable';
import { planTrip, tripStops } from '../src/index.ts';

// Synthetic network: positions are generated offsets, not real places.
const at = (m:number) => [10 + m/111_195, 20].map(v => v.toFixed(6)).join(',');
const files = {
  'stops.txt':['stop_id,stop_name,stop_lat,stop_lon',`A,Alpha,${at(0)}`,`A2,Alpha - Platform 2,${at(30)}`,`B,Bravo,${at(5000)}`,`C,Charlie,${at(9000)}`].join('\n'),
  'routes.txt':'route_id,route_short_name,route_long_name,route_type\nR,7K,Alpha Charlie,3',
  'trips.txt':'route_id,service_id,trip_id,trip_headsign\nR,ALL,t1,Charlie\nR,ALL,t2,Charlie\nR,ALL,t3,Charlie',
  'stop_times.txt':['trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    't1,04:55:00,04:55:00,A2,1','t1,05:19:08,05:19:08,C,2','t2,05:05:00,05:05:00,A2,1','t2,05:31:00,05:31:00,C,2',
    't3,23:50:00,23:50:00,A2,1','t3,24:20:30,24:20:30,C,2'].join('\n'),
  'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231',
  'feed_info.txt':'feed_publisher_name,feed_start_date,feed_end_date,feed_version\nT,20261201,20271231,1'
};
const built = compile(files,{name:'test',attribution:'synthetic',licence:'test'});
if (!built.ok) throw new Error(built.code);
const tt = built.value;

test('R22 trip options come from the timetable and are rounded the safe way',()=>{
  assert.deepEqual(tripStops(tt,'alp'),['Alpha']);
  const r = planTrip(tt,{from:'Alpha',to:'Charlie',date:'2026-12-17',time:'04:52'});
  assert.ok(r.ok);
  const [first,second] = r.value.options;
  // "Alpha" merges its platform, so the trip starts on the bus: 7K 04:55 → 05:19:08.
  // The arrival shows as 05:20 (rounded up); 24 min 8 s rounds up to 25 min.
  assert.deepEqual([first?.depart.display,first?.depart.exact,first?.arrive.display,first?.arrive.exact,first?.rides,first?.duration],
    ['04:55','04:55:00','05:20','05:19:08',1,'25 min']);
  const ride = first?.legs.find(l => l.kind === 'ride');
  assert.deepEqual(ride && ride.kind === 'ride' && [ride.route,ride.depart.display,ride.from,ride.to],['7K','04:55','Alpha','Charlie']);
  // The next option leaves after the first one's bus: 05:05 → 05:31.
  assert.deepEqual([second?.legs.find(l => l.kind === 'ride')?.depart.display,second?.arrive.display],['05:05','05:31']);
});

test('R22 late-night arrivals past midnight are flagged as next day',()=>{
  const r = planTrip(tt,{from:'Alpha',to:'Charlie',date:'2026-12-17',time:'23:40'});
  assert.ok(r.ok);
  // 24:20:30 is 00:20:30 the next day, shown as 00:21.
  assert.deepEqual([r.value.options[0]?.arrive.display,r.value.options[0]?.arrive.nextDay],['00:21',true]);
});

test('R34 trip planning fails closed on unknown stops, bad input and out-of-range dates',()=>{
  assert.deepEqual(planTrip(tt,{from:'Nowhere',to:'Charlie',date:'2026-12-17',time:'04:52'}),{ok:false,code:'unknown_from'});
  assert.deepEqual(planTrip(tt,{from:'Alpha',to:'Alpha',date:'2026-12-17',time:'04:52'}),{ok:false,code:'same_stop'});
  assert.deepEqual(planTrip(tt,{from:'Alpha',to:'Charlie',date:'2026-12-17',time:'4:52'}),{ok:false,code:'invalid_time'});
  assert.deepEqual(planTrip(tt,{from:'Alpha',to:'Charlie',date:'2030-01-01',time:'04:52'}),{ok:false,code:'outside_feed'});
  assert.deepEqual(planTrip(tt,{from:'Charlie',to:'Alpha',date:'2026-12-17',time:'04:52'}),{ok:false,code:'no_route'});
});

test('R23 a sub-minute change shows exact clocks instead of an impossible rounded pair',()=>{
  const net = compile({
    'stops.txt':['stop_id,stop_name,stop_lat,stop_lon',`A,Able,${at(0)}`,`B,Baker,${at(6000)}`,`C,Cable,${at(6030)}`,`D,Dog,${at(12000)}`].join('\n'),
    'routes.txt':'route_id,route_short_name,route_long_name,route_type\nR1,1,x,3\nR2,2,y,3',
    'trips.txt':'route_id,service_id,trip_id,trip_headsign\nR1,ALL,p,Baker\nR2,ALL,q,Dog',
    'stop_times.txt':['trip_id,arrival_time,departure_time,stop_id,stop_sequence',
      'p,05:10:00,05:10:00,A,1','p,05:28:40,05:28:40,B,2','q,05:29:30,05:29:30,C,1','q,05:50:00,05:50:00,D,2'].join('\n'),
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231'
  },{name:'t',attribution:'synthetic',licence:'test'});
  if (!net.ok) assert.fail(net.code);
  const r = planTrip(net.value,{from:'Able',to:'Dog',date:'2026-12-17',time:'05:00'});
  assert.ok(r.ok);
  const legs = r.value.options[0]?.legs ?? [];
  // Walk Baker → Cable, 30 m: ceil(30 × 1.3 / 1.2) = 33 s, so 05:28:40 → 05:29:13; bus 2 leaves 05:29:30.
  // Rounded, that would read "arrive 05:30, bus 05:29"; exact clocks are shown instead.
  assert.deepEqual(legs.map(l => [l.kind,l.depart.display,l.arrive.display]),
    [['ride','05:10','05:29'],['walk','05:29','05:29:13'],['ride','05:29:30','05:50']]);
  // A slower walking pace: 33 s × 4/3 = 44 s, so Cable at 05:29:24, still six seconds before bus 2.
  const slow = planTrip(net.value,{from:'Able',to:'Dog',date:'2026-12-17',time:'05:00',walk:'slower'});
  assert.ok(slow.ok);
  assert.deepEqual(slow.value.options[0]?.legs.map(l => [l.kind,l.depart.display,l.arrive.display]),
    [['ride','05:10','05:29'],['walk','05:29','05:29:24'],['ride','05:29:30','05:50']]);
});

test('R10 one metro fare per entry and exit; an unpriced bus makes the total a subtotal, never zero',()=>{
  const net = compile({
    'stops.txt':['stop_id,stop_name,stop_lat,stop_lon,zone_id',`P,Park,${at(0)},Z1`,`I1,Interchange,${at(5000)},Z2`,`I2,Interchange,${at(5040)},Z2`,
      `Q,Quay,${at(9000)},Z3`,`S,Stand,${at(9030)},`,`T,Town,${at(15000)},`].join('\n'),
    'routes.txt':'route_id,route_short_name,route_type\nRED,C1_RED,1\nBLUE,C3_BLUE,1\nBUS,9X,3',
    'trips.txt':'route_id,service_id,trip_id\nRED,ALL,r\nBLUE,ALL,b\nBUS,ALL,u',
    'stop_times.txt':['trip_id,arrival_time,departure_time,stop_id,stop_sequence','r,06:00:00,06:00:00,P,1','r,06:10:00,06:10:00,I1,2',
      'b,06:13:00,06:13:00,I2,1','b,06:25:00,06:25:00,Q,2','u,06:30:00,06:30:00,S,1','u,06:50:00,06:50:00,T,2'].join('\n'),
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231',
    'fare_attributes.txt':'fare_id,price,currency_type\nF40,40,INR\nF12,12,INR','fare_rules.txt':'fare_id,origin_id,destination_id\nF40,Z1,Z3\nF12,Z1,Z2'
  },{name:'m',attribution:'synthetic',licence:'test'});
  if (!net.ok) assert.fail(net.code);
  // Park → Quay changes lines inside "Interchange": one fare Z1→Z3 = ₹40, not ₹12 + something.
  const metro = planTrip(net.value,{from:'Park',to:'Quay',date:'2026-12-17',time:'05:55'});
  assert.ok(metro.ok);
  assert.deepEqual(metro.value.options[0]?.fare,{text:'₹40',complete:true,paise:4000});
  assert.deepEqual(metro.value.options[0]?.legs.filter(l => l.kind === 'ride').map(l => l.kind === 'ride' && l.route),['Red line','Blue line']);
  // Continuing by bus: the bus has no published fare, so ₹40 is a subtotal.
  const both = planTrip(net.value,{from:'Park',to:'Town',date:'2026-12-17',time:'05:55'});
  assert.ok(both.ok);
  assert.deepEqual(both.value.options[0]?.fare,{text:'₹40',complete:false,paise:4000});
  // A bus-only trip has nothing priced: Unknown, not ₹0.
  const bus = planTrip(net.value,{from:'Stand',to:'Town',date:'2026-12-17',time:'06:00'});
  assert.ok(bus.ok);
  assert.deepEqual(bus.value.options[0]?.fare,{text:'Unknown',complete:false,paise:null});
});

test('R22 an option that leaves earlier but arrives later than another is not offered',()=>{
  const net = compile({
    'stops.txt':['stop_id,stop_name,stop_lat,stop_lon',`A,Ash,${at(0)}`,`B,Birch,${at(5000)}`,`C,Cedar,${at(10000)}`].join('\n'),
    'routes.txt':'route_id,route_short_name,route_type\nSLOW,S1,3\nF1,F1,3\nF2,F2,3',
    'trips.txt':'route_id,service_id,trip_id\nSLOW,ALL,s\nF1,ALL,f\nF2,ALL,g',
    'stop_times.txt':['trip_id,arrival_time,departure_time,stop_id,stop_sequence','s,07:58:00,07:58:00,A,1','s,09:30:00,09:30:00,C,2',
      'f,08:00:00,08:00:00,A,1','f,08:20:00,08:20:00,B,2','g,08:25:00,08:25:00,B,1','g,08:50:00,08:50:00,C,2'].join('\n'),
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231'
  },{name:'d',attribution:'synthetic',licence:'test'});
  if (!net.ok) assert.fail(net.code);
  const r = planTrip(net.value,{from:'Ash',to:'Cedar',date:'2026-12-17',time:'07:50'});
  assert.ok(r.ok);
  // Pareto by vehicles yields S1 07:58 → 09:30 and F1+F2 08:00 → 08:50; leaving at 07:58 to arrive
  // 40 minutes later than the 08:00 option is useless, so only the two-bus option remains.
  assert.deepEqual(r.value.options.map(o => [o.depart.display,o.arrive.display,o.rides]),[['08:00','08:50',2]]);
});

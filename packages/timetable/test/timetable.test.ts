import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeServices, compile, compileFeeds, findStops, rows, search } from '../src/index.ts';
import type { Journey, Timetable } from '../src/index.ts';

// Synthetic feed. Positions are generated, not real places: an origin point plus small
// north offsets, so stop C and stop D are about 100 m apart and nothing else is near.
const base = [10, 20] as const;
const at = (northMetres:number) => [base[0] + northMetres/111_195, base[1]].map(v => v.toFixed(6)).join(',');
const stops = ['stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station',
  `A,"Alpha Square, Gate ""1""",${at(0)},,`, `B,Bravo,${at(5000)},,`, `C,Charlie - Platform 1,${at(10000)},,`,
  `D,Delta,${at(10100)},,`, `E,Echo,${at(20000)},,`].join('\n');
const routes = 'route_id,route_short_name,route_long_name,route_type\nR1,1A,Alpha Charlie,3\nR2,2B,Delta Echo,3\nR3,3C,Alpha Echo slow,3\nM,Red,Metro red,1';
const trips = ['route_id,service_id,trip_id,trip_headsign', 'R1,WK,t1,Charlie', 'R1,WK,t2,Charlie', 'R2,WK,u1,Echo', 'R2,WK,u2,Echo',
  'R3,ALL,v1,Echo', 'M,ALL,late,Echo'].join('\n');
const st = ['trip_id,arrival_time,departure_time,stop_id,stop_sequence',
  't1,08:00:00,08:00:00,A,1','t1,08:10:00,08:10:00,B,2','t1,08:20:00,08:20:00,C,3',
  't2,08:10:00,08:10:00,A,1','t2,08:20:00,08:20:00,B,2','t2,08:30:00,08:30:00,C,3',
  'u1,08:25:00,08:25:00,D,1','u1,08:50:00,08:50:00,E,2','u2,08:40:00,08:40:00,D,1','u2,09:05:00,09:05:00,E,2',
  'v1,08:05:00,08:05:00,A,1','v1,09:30:00,09:30:00,E,2',
  'late,24:30:00,24:30:00,A,1','late,25:10:00,25:10:00,E,2'].join('\n');
// WK runs Monday to Friday; ALL runs every day. 2026-12-17 is a Thursday, 2026-12-20 a Sunday.
const calendar = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n'+
  'WK,1,1,1,1,1,0,0,20261201,20271231\nALL,1,1,1,1,1,1,1,20261201,20271231';
const feed = 'feed_publisher_name,feed_start_date,feed_end_date,feed_version\nTest,20261201,20271231,v1';

function build():Timetable {
  const r = compile({'stops.txt':stops,'routes.txt':routes,'trips.txt':trips,'stop_times.txt':st,'calendar.txt':calendar,'feed_info.txt':feed},
    {name:'test',attribution:'synthetic',licence:'test only'});
  if (!r.ok) assert.fail(r.code);
  return r.value;
}
const id = (tt:Timetable, name:string) => tt.stops.findIndex(s => s.name.startsWith(name));
const hms = (h:number,m:number,s = 0) => h*3600+m*60+s;
const shape = (j:Journey) => j.legs.map(l => l.kind === 'walk' ? `walk ${l.depart}-${l.arrive}` : `ride ${l.depart}-${l.arrive}`);

test('CSV reader handles BOM, quotes, escaped quotes and CRLF',()=>{
  const out = [...rows('\ufeffa,b\r\n"x, y","say ""hi"""\r\n\r\n3,4')];
  assert.deepEqual(out,[{a:'x, y',b:'say "hi"'},{a:'3',b:'4'}]);
});

test('compiled timetables keep names and walking seconds, never coordinates',()=>{
  const tt = build();
  const text = JSON.stringify(tt);
  assert.ok(!/\d+\.\d{4,}/.test(text),'no decimal coordinates survive compilation');
  assert.equal(tt.stops[id(tt,'Alpha')]?.name,'Alpha Square, Gate "1"');
  // C to D is 100 m: ceil(100 × 1.3 / 1.2) = 109 s, both directions; no other pair is within 400 m.
  const c = id(tt,'Charlie'), d = id(tt,'Delta');
  assert.deepEqual(tt.footpaths.map(f => [...f]).sort(),[[c,d,109],[d,c,109]].sort());
});

test('calendar: weekday services run on Thursday, not on Sunday',()=>{
  const tt = build();
  assert.deepEqual([...activeServices(tt,'2026-12-17')].sort(),['ALL','WK']);
  assert.deepEqual([...activeServices(tt,'2026-12-20')],['ALL']);
  assert.deepEqual([...activeServices(tt,'2028-01-03')],[]);
});

test('search returns the Pareto set: one slow ride, or two faster rides with a walk',()=>{
  const tt = build();
  const r = search(tt,{date:'2026-12-17',from:[id(tt,'Alpha')],to:[id(tt,'Echo')],departAfter:hms(7,55)});
  assert.ok(r.ok);
  const [direct,fast] = r.value;
  // Direct 3C: 08:05 → 09:30.
  assert.deepEqual([direct?.rides,direct?.depart,direct?.arrive],[1,hms(8,5),hms(9,30)]);
  // 1A 08:00 → C 08:20; walk 109 s → D 08:21:49; 2B 08:25 → E 08:50.
  assert.deepEqual([fast?.rides,fast && shape(fast)],[2,[`ride ${hms(8,0)}-${hms(8,20)}`,`walk ${hms(8,20)}-${hms(8,21,49)}`,`ride ${hms(8,25)}-${hms(8,50)}`]]);
});

test('a slower walking pace scales every walk by an exact ratio, rounded up to whole seconds',()=>{
  const tt = build();
  const q = {date:'2026-12-17',from:[id(tt,'Alpha')],to:[id(tt,'Echo')],departAfter:hms(7,55)};
  // 109 s × 4/3 = 145.33 → 146 s: C 08:20 → D 08:22:26, still in time for 2B at 08:25.
  const slower = search(tt,{...q,walkScale:[4,3]});
  assert.ok(slower.ok);
  assert.deepEqual(slower.value[1] && shape(slower.value[1]),[`ride ${hms(8,0)}-${hms(8,20)}`,`walk ${hms(8,20)}-${hms(8,22,26)}`,`ride ${hms(8,25)}-${hms(8,50)}`]);
  // 109 s × 3 = 327 s: D at 08:25:27 misses the 08:25 and takes the 08:40, arriving 09:05.
  const slowest = search(tt,{...q,walkScale:[3,1]});
  assert.ok(slowest.ok);
  assert.deepEqual([slowest.value[1]?.arrive,slowest.value[1]?.rides],[hms(9,5),2]);
  // Faster than standard, zero, fractions and huge ratios are refused.
  for (const walkScale of [[1,2],[0,1],[1,0],[1.5,1],[4,1],[2,13]] as const)
    assert.deepEqual(search(tt,{...q,walkScale}),{ok:false,code:'invalid_walk'},String(walkScale));
});

test('a later start catches the later trips; one second late misses a connection',()=>{
  const tt = build();
  const from = [id(tt,'Alpha')], to = [id(tt,'Echo')];
  // Leaving 08:00:01 misses t1 (08:00); t2 08:10 → C 08:30, walk → 08:31:49, misses u1, takes u2 08:40 → 09:05.
  const r = search(tt,{date:'2026-12-17',from,to,departAfter:hms(8,0,1)});
  assert.ok(r.ok);
  assert.equal(r.value.at(-1)?.arrive,hms(9,5));
  // On Sunday only the every-day direct trip runs; it left at 08:05, so nothing until the 24:30 metro.
  const sun = search(tt,{date:'2026-12-20',from,to,departAfter:hms(7,55)});
  assert.ok(sun.ok);
  assert.deepEqual(sun.value.map(j => [j.rides,j.arrive]),[[1,hms(9,30)]]);
});

test('past-midnight trips from the previous service day are found after midnight',()=>{
  const tt = build();
  // The 24:30 trip of 17 Dec is 00:30 on 18 Dec.
  const r = search(tt,{date:'2026-12-18',from:[id(tt,'Alpha')],to:[id(tt,'Echo')],departAfter:hms(0,10)});
  assert.ok(r.ok);
  assert.deepEqual(r.value.map(j => [j.depart,j.arrive]),[[hms(0,30),hms(1,10)]]);
});

test('invalid queries fail closed with a code',()=>{
  const tt = build();
  assert.deepEqual(search(tt,{date:'17-12-2026',from:[0],to:[1],departAfter:0}),{ok:false,code:'invalid_date'});
  assert.deepEqual(search(tt,{date:'2026-12-17',from:[],to:[1],departAfter:0}),{ok:false,code:'no_stops'});
  assert.deepEqual(search(tt,{date:'2029-01-01',from:[0],to:[1],departAfter:0}),{ok:false,code:'outside_feed'});
  assert.deepEqual(search(tt,{date:'2026-12-17',from:[0],to:[1],departAfter:-5}),{ok:false,code:'invalid_time'});
});

test('stop search groups platforms and ranks prefix matches first',()=>{
  const tt = build();
  assert.deepEqual(findStops(tt,'char').map(c => c.name),['Charlie']);
  assert.deepEqual(findStops(tt,'a').length,0);
  assert.deepEqual(findStops(tt,'ECHO')[0]?.name,'Echo');
});

test('fares: prices become integer paise without floating point; conflicting pairs are dropped',async()=>{
  const { minorUnits } = await import('../src/index.ts');
  assert.deepEqual(['12','12.5','12.05','0','1.234','-3','abc'].map(minorUnits),[1200,1250,1205,0,null,null,null]);
  const r = compile({'stops.txt':'stop_id,stop_name,stop_lat,stop_lon,zone_id\nX,Xa,,,ZX\nY,Ya,,,ZY',
    'routes.txt':'route_id,route_short_name,route_type\nM,C1_RED,1\nB,C1_RED,3','trips.txt':'route_id,service_id,trip_id\nM,ALL,m',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nm,06:00:00,06:00:00,X,1\nm,06:10:00,06:10:00,Y,2',
    'fare_attributes.txt':'fare_id,price,currency_type\nF1,30,INR\nF2,40,INR\nF3,12,INR',
    'fare_rules.txt':'fare_id,origin_id,destination_id,route_id\nF1,ZX,ZY,\nF3,ZY,ZX,\nF2,ZY,ZX,\nF1,ZX,ZX,M'},{name:'f',attribution:'a',licence:'l'});
  assert.ok(r.ok);
  // ZX→ZY = ₹30; ZY→ZX has two different prices → unknown; route-specific rules are not compiled.
  assert.deepEqual([r.value.fares,r.value.currency],[{'ZX|ZY':3000},'INR']);
  // Metro colour codes get readable names; buses keep their route number.
  assert.deepEqual(r.value.routes.map(x => x.short),['Red line','C1_RED']);
});

test('stop search merges direction variants of one stop',()=>{
  const r = compile({'stops.txt':'stop_id,stop_name\nA,Punjagutta Twd Mehdipatnam\nB,Punjagutta Twd Patancheruvu\nC,Erragadda Towards Mgbs',
    'routes.txt':'route_id,route_short_name,route_type\nR,1,3','trips.txt':'route_id,service_id,trip_id\nR,ALL,t',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nt,06:00:00,06:00:00,A,1\nt,06:10:00,06:10:00,C,2'},
    {name:'d',attribution:'a',licence:'l'});
  assert.ok(r.ok);
  const [choice] = findStops(r.value,'punjag');
  assert.deepEqual([choice?.name,choice?.stops.length],['Punjagutta',2]);
  assert.deepEqual(findStops(r.value,'erra').map(c => c.name),['Erragadda']);
});

test('several feeds compile into one network: prefixed ids, cross-feed walks, shared validity',()=>{
  // Metro feed and bus feed both use id "S1" and service "ALL"; the bus stop is 60 m from the metro station.
  const metro = {'stops.txt':`stop_id,stop_name,stop_lat,stop_lon,zone_id\nS1,Home Metro,${at(0)},Z1\nS2,Market Metro,${at(8000)},Z2`,
    'routes.txt':'route_id,route_short_name,route_type\nR,C1_RED,1','trips.txt':'route_id,service_id,trip_id\nR,ALL,m',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nm,07:00:00,07:00:00,S1,1\nm,07:15:00,07:15:00,S2,2',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20301231',
    'feed_info.txt':'feed_publisher_name,feed_start_date,feed_end_date,feed_version\nM,20261103,20300101,m1',
    'fare_attributes.txt':'fare_id,price,currency_type\nF,30,INR','fare_rules.txt':'fare_id,origin_id,destination_id\nF,Z1,Z2'};
  const bus = {'stops.txt':`stop_id,stop_name,stop_lat,stop_lon\nS1,Market Bus Stop,${at(8060)}\nS2,Bus Station,${at(14000)}`,
    'routes.txt':'route_id,route_short_name,route_type\nR,5K,3','trips.txt':'route_id,service_id,trip_id\nR,ALL,b',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nb,07:20:00,07:20:00,S1,1\nb,07:40:00,07:40:00,S2,2',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,0,0,0,0,0,1,1,20260901,20310901',
    'feed_info.txt':'feed_publisher_name,feed_start_date,feed_end_date,feed_version\nB,20260901,20310901,b1'};
  const r = compileFeeds([{key:'hmrl',files:metro},{key:'tgsrtc',files:bus}],{name:'Hyd',attribution:'a',licence:'l'});
  assert.ok(r.ok);
  const tt = r.value;
  // Validity is the overlap of both feeds; service ids no longer collide.
  assert.deepEqual([tt.feed.validFrom,tt.feed.validTo,tt.feed.version],['20261103','20300101','m1+b1']);
  assert.deepEqual(Object.keys(tt.services).sort(),['hmrl:ALL','tgsrtc:ALL']);
  assert.deepEqual(tt.fares,{'hmrl:Z1|hmrl:Z2':3000});
  assert.deepEqual(tt.stops.map(s => s.mode),['metro','metro','bus','bus']);
  // 60 m between feeds: ceil(60 × 1.3 / 1.2) = 65 s, plus 120 s to leave the station = 185 s;
  // the other way adds 240 s to enter it = 305 s.
  const m = id(tt,'Market Metro'), b = id(tt,'Market Bus');
  assert.ok(tt.footpaths.some(([x,y,s]) => x === m && y === b && s === 185));
  assert.ok(tt.footpaths.some(([x,y,s]) => x === b && y === m && s === 305));
  // Weekend only for the bus (2026-12-19 is a Saturday): metro 07:00 → 07:15, walk 185 s → 07:18:05, bus 07:20 → 07:40.
  const trip = search(tt,{date:'2026-12-19',from:[id(tt,'Home')],to:[id(tt,'Bus Station')],departAfter:hms(6,55)});
  assert.ok(trip.ok);
  assert.deepEqual(trip.value.map(j => [j.rides,j.depart,j.arrive]),[[2,hms(7,0),hms(7,40)]]);
  // On a Thursday the bus does not run, so nothing reaches the bus station.
  const weekday = search(tt,{date:'2026-12-17',from:[id(tt,'Home')],to:[id(tt,'Bus Station')],departAfter:hms(6,55)});
  assert.ok(weekday.ok);
  assert.deepEqual(weekday.value,[]);
});

test('0040 a line is cut between two stops in order, refused when it does not pass them, and thinned without losing its shape',async()=>{
  const { between, metresApart, thin } = await import('../src/index.ts');
  const p = (n:number,e = 0):readonly [number,number] => [10+n/111_195,20+e/111_195];
  const line = Array.from({length:201},(_,i) => p(i*100,i === 100 ? 2000 : 0));
  const cut = between(line,p(3010),p(15_020));
  assert.deepEqual([cut?.length,cut?.[0],cut?.at(-1)],[121,line[30],line[150]]);
  // Going back along a one-way line, or a stop 5 km off it, is no match.
  assert.equal(between(line,p(15_000),p(3000)),null);
  assert.equal(between(line,p(0),p(10_000,5000)),null);
  const few = thin(line,50);
  assert.ok(few.length <= 50 && few.includes(line[100] ?? p(0)) && few[0] === line[0] && few.at(-1) === line.at(-1));
  assert.ok(Math.abs(metresApart(p(0),p(1000))-1000) < 2);
});

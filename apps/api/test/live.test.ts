import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileTimetables, encodeGeometry, localRules, parseSample, serviceMidnight } from '@doorfare/agent-orchestrator';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.ts';
import { mapFile } from '../src/geometry.ts';
import { liveSource, readTripUpdates, readVehicles, vehicleSource } from '../src/gtfsrt.ts';

// A tiny protobuf writer, so the reader is tested on real bytes. No network anywhere in this file.
const varint = (n:number|bigint):number[] => { let v = BigInt.asUintN(64,BigInt(n)); const out:number[] = []; do { const b = Number(v&127n); v >>= 7n; out.push(v ? b|128 : b); } while (v); return out; };
const int = (f:number,n:number) => [...varint(f<<3),...varint(n)];
const bytes = (f:number,b:readonly number[]) => [...varint(f<<3|2),...varint(b.length),...b];
const str = (f:number,s:string) => bytes(f,[...new TextEncoder().encode(s)]);
type U = {id:string;date?:string;seen?:number;calls:[seq:number,time:number,rel?:number][]};
const feedOf = (at:number, updates:readonly U[]) => Uint8Array.from([...bytes(1,[...str(1,'2.0'),...int(3,at)]),
  ...updates.flatMap((u,i) => bytes(2,[...str(1,'e'+i),...bytes(3,[...bytes(1,[...str(1,u.id),...str(3,u.date ?? '20261223')]),
    ...u.calls.flatMap(([s,t,rel]) => bytes(2,[...int(1,s),...bytes(2,[...int(1,-60),...int(2,t)]),...(rel === undefined ? [] : int(5,rel))])),...int(4,u.seen ?? at-60)])]))]);

test('0039 trip updates are read from real protobuf bytes; skipped calls are not predictions',()=>{
  const f = readTripUpdates(feedOf(1000,[{id:'T1',seen:940,calls:[[5,2000],[3,1500],[7,2500,1]]},{id:'T2',calls:[]}]));
  assert.deepEqual(f,{at:1000,updates:[{id:'T1',date:'20261223',seen:940,calls:[{seq:3,time:1500},{seq:5,time:2000}]},{id:'T2',date:'20261223',seen:940,calls:[]}]});
});

test('0039 damaged or empty feeds are refused, never half read',()=>{
  const good = feedOf(1000,[{id:'T1',calls:[[3,1500]]}]);
  assert.throws(() => readTripUpdates(new Uint8Array()),/rt_header/);
  assert.throws(() => readTripUpdates(good.subarray(0,good.length-3)),/rt_/);
  assert.throws(() => readTripUpdates(new Uint8Array(12).fill(255)),/rt_/);
  assert.throws(() => readTripUpdates(new TextEncoder().encode('<html>Bad gateway</html>')));
});

test('0039 one shared request per 20 seconds, only for known networks, and failure means no data',async()=>{
  let now = 0, asked:string[] = [], answer:()=>Promise<Response> = async () => new Response(feedOf(1000,[]));
  const live = liveSource('https://live.test',['apsrtc'],async url => { asked.push(url); return answer(); },() => now);
  const [a,b] = await Promise.all([live('apsrtc'),live('apsrtc')]);
  assert.equal(a,b); assert.deepEqual(asked,['https://live.test/apsrtc/rt/trip_updates.pb']);
  now = 19_999; await live('apsrtc'); assert.equal(asked.length,1);
  now = 20_000; answer = async () => new Response('gone',{status:502});
  assert.equal(await live('apsrtc'),null); assert.equal(asked.length,2);
  // Still failing inside the hold: not asked again.
  now = 30_000; assert.equal(await live('apsrtc'),null); assert.equal(asked.length,2);
  now = 40_000; answer = async () => { throw new Error('down'); }; assert.equal(await live('apsrtc'),null);
  now = 60_000; answer = async () => new Response('x',{headers:{'content-length':'9000000'}}); assert.equal(await live('apsrtc'),null);
  assert.equal(await live('elsewhere'),null); assert.equal(asked.length,4);
});

// Arula → Bela → Cila by APSRTC bus L1, then bus N1 from Cila. Positions are invented.
const at = (m:number) => [10+m/111_195,20].map(v => v.toFixed(6)).join(',');
const csv = (...r:string[]) => r.join('\n');
const built = compileTimetables([{key:'a',live:true,files:{'stops.txt':csv('stop_id,stop_name,stop_lat,stop_lon',`A,Arula Bus Station,${at(0)}`,`B,Bela Bus Station,${at(40_000)}`,`C,Cila Bus Station,${at(80_000)}`,`D,Dala Bus Station,${at(120_000)}`),
  'routes.txt':csv('route_id,agency_id,route_short_name,route_type','r,APSRTC,L1,3','s,APSRTC,N1,3'),'trips.txt':csv('route_id,service_id,trip_id','r,ALL,L1_1','s,ALL,N1_1'),
  'stop_times.txt':csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence','L1_1,08:00:00,08:00:00,A,1','L1_1,09:00:00,09:05:00,B,4','L1_1,10:00:00,10:00:00,C,9','N1_1,10:30:00,10:30:00,C,1','N1_1,11:30:00,11:30:00,D,2'),
  'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231'}}],{name:'r',attribution:'synthetic',licence:'test',places:true,geometry:true});
if (!built.ok) throw new Error(built.code);
const parsed = parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8')));
if (!parsed.ok) throw new Error('sample');
const sample = parsed.value, region = built.value, midnight = serviceMidnight('2026-12-23');
const T = (h:number,m:number,s = 0) => midnight+h*3600+m*60+s;
type Json = Record<string,unknown>;
type Leg = {state:string;headline:string;detail:string|null;depart:string|null;arrive:string|null;late:number|null;nextStop:string|null;seen:string|null;tone:string};
async function ask(now:number, updates:readonly U[]|null, date = '2026-12-23', feedAt = now-20, from = 'arula', to = 'dala') {
  const app = createApp({sample,providerLabel:'fake',provider:localRules,region,clock:() => now*1000,live:async () => updates ? readTripUpdates(feedOf(feedAt,updates)) : null});
  const place = async (q:string) => (((await app.handle('POST','/api/go/places',{q})).body as Json).places as Json[])[0]?.id;
  const go = (await app.handle('POST','/api/go',{from:await place(from),to:await place(to),date,time:'07:00'})).body as Json;
  const rides = (((go.go as Json).options as Json[])[0]?.legs as Json[]).filter(l => l.kind === 'ride');
  const r = await app.handle('POST','/api/go/live',{legs:rides.map(l => l.ref)});
  assert.equal(r.status,200);
  return (r.body as {live:{legs:Leg[];risks:{after:number;text:string;missed:boolean}[];poll:boolean;credit:string|null}}).live;
}

test('0039 midnight in India for a service day',()=>{
  assert.equal(serviceMidnight('1970-01-01'),-19_800);
  assert.equal(serviceMidnight('2026-12-23'),Date.UTC(2026,11,23)/1000-19_800);
  assert.equal(serviceMidnight('2028-02-29'),Date.UTC(2028,1,29)/1000-19_800);
});

test('0039 a late bus shows its next stop, expected times and minutes late, and breaks the connection',async()=>{
  // 08:40, forecast Bela 09:40 and Cila 10:35:20. Boarded at Arula, so ask from Bela: due out 09:05, now 09:40 = 35 late.
  const v = await ask(T(8,40),[{id:'L1_1',calls:[[4,T(9,40)],[9,T(10,35,20)]]}],undefined,undefined,'bela');
  assert.deepEqual([v.legs[0]?.state,v.legs[0]?.headline,v.legs[0]?.depart,v.legs[0]?.arrive,v.legs[0]?.late,v.legs[0]?.tone,v.legs[0]?.seen],['live','35 min late','09:40','10:36',35,'warn','Signal just now']);
  assert.equal(v.legs[0]?.detail,'It is on the way to your stop now.');
  // Arrives 10:35:20, next bus 10:30: missed by 5 min 20 s, said as 6.
  assert.deepEqual(v.risks,[{after:0,missed:true,text:'At the moment you would miss the connection at Cila Bus Station by about 6 min.'}]);
  assert.equal(v.legs[1]?.state,'waiting'); assert.equal(v.poll,true); assert.match(v.credit ?? '',/reclaim\.city/);
});

test('0039 an early forecast never tells anyone the bus leaves before its published time',async()=>{
  const v = await ask(T(8,30),[{id:'L1_1',calls:[[4,T(8,50)],[9,T(9,50)]]}],undefined,undefined,'bela');
  assert.deepEqual([v.legs[0]?.headline,v.legs[0]?.depart,v.legs[0]?.late,v.risks],['On time','09:05',0,[]]);
});

test('0039 a tracker more than ten minutes ahead of the timetable is a doubt, not "On time"',async()=>{
  // The next stop, Bela, is due at 09:00. Exactly ten minutes ahead is believed; a second more is not.
  const at = async (s:number) => (await ask(T(8,30),[{id:'L1_1',calls:[[4,T(9,0)-s],[9,T(9,50)]]}],undefined,undefined,'bela')).legs[0];
  assert.deepEqual([(await at(600))?.headline,(await at(600))?.state],['On time','live']);
  const doubt = await at(601);
  assert.deepEqual([doubt?.headline,doubt?.state,doubt?.depart,doubt?.arrive,doubt?.late],['Tracker does not fit the timetable','quiet',null,null,null]);
  assert.match(doubt?.detail ?? '',/ahead of its times/);
  // A bus waiting at its first stop is early by nature.
  const first = (await ask(T(6,30),[{id:'L1_1',calls:[[1,T(6,31)],[4,T(9,0)],[9,T(10,0)]]}])).legs[0];
  assert.equal(first?.state,'live');
});

test('0039 "due now" with no forecast behind it is said in words, not as a time',async()=>{
  const now = T(9,8), v = await ask(now,[{id:'L1_1',calls:[[4,now-20],[9,T(10,5)]]}],undefined,undefined,'bela');
  assert.deepEqual([v.legs[0]?.headline,v.legs[0]?.depart,v.legs[0]?.late],['Due at Bela Bus Station now',null,null]);
  // Heard at 09:48:40, still short of a 09:05 stop: 43 whole minutes late at least. Cila at 10:45 misses the 10:30.
  const later = T(9,50), w = await ask(later,[{id:'L1_1',calls:[[4,later-20],[9,T(10,45)]]}],undefined,undefined,'bela');
  assert.deepEqual([w.legs[0]?.headline,w.legs[0]?.depart,w.legs[0]?.tone,w.risks[0]?.missed],['At least 43 min late',null,'warn',true]);
  assert.match(w.legs[0]?.detail ?? '',/may have left already/);
  // Overdue at the stop before yours: Bela was due 09:00 and it was last heard at 09:29:40, short of it.
  const app = createApp({sample,providerLabel:'fake',provider:localRules,region:{...region,routes:region.routes.map(r => ({...r}))},clock:() => T(9,30)*1000,
    live:async () => readTripUpdates(feedOf(T(9,30),[{id:'L1_1',seen:T(9,29,40),calls:[[1,T(9,30)],[4,T(10,30)],[9,T(11,30)]]}]))});
  const x = (((await app.handle('POST','/api/go/live',{legs:[{trip:0,date:'2026-12-23',board:1,alight:2}]})).body as Json).live as Json).legs as Leg[];
  assert.deepEqual([x[0]?.headline,x[0]?.tone],['1 h 25 min late','warn']);
  assert.match(x[0]?.detail ?? '',/long overdue at Arula Bus Station, 1 before yours.*may be closer/);
});

test('0039 a bus that has left your stop says so',async()=>{
  const v = await ask(T(9,30),[{id:'L1_1',calls:[[9,T(10,5)]]}],undefined,undefined,'bela');
  assert.deepEqual([v.legs[0]?.state,v.legs[0]?.headline,v.legs[0]?.arrive,v.legs[0]?.depart],['passed','This bus has already left Bela Bus Station','10:05',null]);
  // 25 minutes for the change: fine.
  assert.deepEqual(v.risks,[]);
  // The same report half an hour before the bus is due there is a doubt, with no times built on it.
  const e = await ask(T(8,35),[{id:'L1_1',calls:[[9,T(9,30)]]}],undefined,undefined,'bela');
  assert.deepEqual([e.legs[0]?.headline,e.legs[0]?.arrive,e.legs[0]?.nextStop,e.risks],['Tracker does not fit the timetable',null,null,[]]);
});

test('0039 no signal, an old signal, a dead feed and another day are never called live',async()=>{
  const on:[number,readonly U[]|null,string,number][] = [[T(8,30),[],'2026-12-23',T(8,30)],[T(8,30),[{id:'L1_1',seen:T(8,10),calls:[[4,T(9,0)]]}],'2026-12-23',T(8,30)],
    [T(8,30),null,'2026-12-23',T(8,30)],[T(8,30),[{id:'L1_1',calls:[[4,T(9,0)]]}],'2026-12-23',T(8,20)],[T(8,30),[{id:'L1_1',calls:[[4,T(9,0)]]}],'2026-12-24',T(8,30)],
    [T(8,30),[{id:'L1_9',calls:[[4,T(9,0)]]}],'2026-12-23',T(8,30)]];
  const seen:unknown[] = [];
  for (const [now,u,date,feedAt] of on) { const v = await ask(now,u,date,feedAt); seen.push([v.legs[0]?.state,v.legs[0]?.depart,v.risks.length,v.poll]); }
  assert.deepEqual(seen,[['quiet',null,0,true],['quiet',null,0,true],['off',null,0,false],['off',null,0,false],['waiting',null,0,false],['quiet',null,0,true]]);
});

test('0039 a TGSRTC bus matched two hours late is doubted; an APSRTC one names its own trip and is believed',async()=>{
  const as = (agency:string) => ({...region,routes:region.routes.map(r => ({...r,agency}))}), late = [{id:'L1_1',calls:[[4,T(11,0)],[9,T(12,0)]]}] as U[], seen:string[] = [];
  for (const agency of ['APSRTC','TGSRTC']) {
    const app = createApp({sample,providerLabel:'fake',provider:localRules,region:as(agency),clock:() => T(9,30)*1000,live:async () => readTripUpdates(feedOf(T(9,30),late))});
    const r = await app.handle('POST','/api/go/live',{legs:[{trip:0,date:'2026-12-23',board:1,alight:2}]});
    seen.push(((r.body as {live:{legs:Leg[]}}).live.legs[0]?.headline) ?? '');
  }
  assert.deepEqual(seen,['1 h 55 min late','Tracker does not fit the timetable']);
});

test('0039 at the first stop the bus has not left, rather than being on its way',async()=>{
  const v = await ask(T(7,50),[{id:'L1_1',calls:[[1,T(8,0)],[4,T(9,0)],[9,T(10,0)]]}]);
  assert.deepEqual([v.legs[0]?.headline,v.legs[0]?.detail,v.legs[0]?.depart],['Not left yet','The bus starts here and its tracker is on.','08:00']);
});

test('0039 bad live questions fail closed',async()=>{
  const app = createApp({sample,providerLabel:'fake',provider:localRules,region});
  const leg = {trip:0,date:'2026-12-23',board:0,alight:1};
  for (const legs of [undefined,[],Array(9).fill(leg),[{...leg,trip:1.5}],[{...leg,trip:9e9}],[{...leg,board:1,alight:1}],[{...leg,alight:99}],[{...leg,date:'23-12-2026'}],[null]])
    assert.equal((await app.handle('POST','/api/go/live',{legs})).status,400,JSON.stringify(legs)?.slice(0,60));
  // No source configured: answered, and honestly.
  assert.equal(((((await app.handle('POST','/api/go/live',{legs:[leg]})).body as Json).live as Json).legs as Json[])[0]?.state,'off');
});

// A vehicle feed in real bytes. The place is the invented origin of these tests plus metres north,
// moved into the range the reader accepts.
const f32 = (f:number,v:number) => { const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0,v,true); return [...varint(f<<3|5),...b]; };
type V = {id:string;seen:number;lat?:number;lon?:number};
const carFeed = (now:number, cars:readonly V[]) => Uint8Array.from([...bytes(1,int(3,now)),...cars.flatMap(c => bytes(2,[...str(1,'v'),...bytes(4,[...(c.id ? bytes(1,[...str(1,c.id),...str(3,'20261223')]) : []),
  ...bytes(2,[...f32(1,c.lat ?? 10),...f32(2,c.lon ?? 70)]),...int(5,c.seen),...bytes(8,[...str(1,'1'),...str(3,'PLATE-1')])])]))]);

test('0040 only vehicles on a named trip are read, plates never are, and impossible places are dropped',()=>{
  const v = readVehicles(carFeed(1000,[{id:'L1_1',seen:900},{id:'',seen:900},{id:'X',seen:900,lat:0,lon:0}]));
  assert.deepEqual(v,{at:1000,vehicles:[{id:'L1_1',date:'20261223',seen:900,lat:10,lon:70}]});
  assert.ok(!JSON.stringify(v).includes('PLATE'));
});

test('0040 the bus position comes only for an open map, and only when its live state is trusted',async()=>{
  const asked:string[] = [], pos = vehicleSource('https://live.test',['apsrtc'],async url => { asked.push(url); return new Response(carFeed(T(8,40),[{id:'L1_1',seen:T(8,38)}])); },() => 0);
  const call = async (updates:readonly U[], map:unknown, board = 1) => {
    const app = createApp({sample,providerLabel:'fake',provider:localRules,region,clock:() => T(8,40)*1000,live:async () => readTripUpdates(feedOf(T(8,40),updates)),vehicles:pos});
    return ((await app.handle('POST','/api/go/live',{legs:[{trip:0,date:'2026-12-23',board,alight:2}],map})).body as {live:{legs:(Leg&{at:unknown})[]}}).live.legs[0]?.at;
  };
  const ok:U[] = [{id:'L1_1',calls:[[4,T(9,10)],[9,T(10,5)]]}];
  assert.equal(await call(ok,false),null); assert.equal(await call(ok,'yes'),null); assert.deepEqual(asked,[]);
  assert.deepEqual(await call(ok,true),[10,70]); assert.deepEqual(asked,['https://live.test/apsrtc/rt/vehicle_positions.pb']);
  // Reported past Bela 25 minutes before it is due there: in doubt, so not drawn.
  assert.equal(await call([{id:'L1_1',calls:[[9,T(10,5)]]}],true),null);
  assert.equal(await call([{id:'L1_1',seen:T(8,20),calls:[[4,T(9,10)]]}],true),null);
});

test('0040 the map draws the road between your stops, the way there, and says when it only joins stops',async()=>{
  if (!built.ok || !built.geometry) assert.fail('geometry');
  const g = built.geometry, dir = mkdtempSync(join(tmpdir(),'df-geo-')), file = join(dir,'x.geo');
  const p = (north:number, east = 0) => [Math.round((10+north/111_195)*1e5),Math.round((20+east/111_195)*1e5)];
  // A road that bends 900 m east half way along each stretch.
  const road = [0,20_000,40_000,60_000,80_000].flatMap((n,i) => p(n,i%2 ? 900 : 0)), named = g.shapeOf.map((_,i) => i === 0 ? 'a:road' : '');
  try {
    writeFileSync(file,encodeGeometry(g.stops,named,new Map([['a:road',road]])));
    const map = mapFile(file), app = createApp({sample,providerLabel:'fake',provider:localRules,region,map});
    const ask = async (legs:unknown) => app.handle('POST','/api/go/map',{legs});
    const r = await ask([{trip:0,date:'2026-12-23',board:1,alight:2},{trip:1,date:'2026-12-23',board:0,alight:1}]);
    const m = (r.body as {map:{legs:{road:boolean;line:number[][];approach:number[][];stops:{name:string;role:string}[]}[];walks:unknown[];tiles:{credit:string}}}).map;
    assert.equal(r.status,200);
    assert.deepEqual(m.legs.map(l => [l.road,l.stops.map(s => s.role+' '+s.name)]),[[true,['on Bela Bus Station','off Cila Bus Station']],[false,['on Cila Bus Station','off Dala Bus Station']]]);
    // Bela to Cila keeps the bend; Arula to Bela is the way there; the second trip has no shape: two points.
    assert.ok(m.legs[0]?.line.some(q => (q[1] ?? 0) > 20.005)); assert.ok((m.legs[0]?.approach.length ?? 0) >= 3); assert.equal(m.legs[1]?.line.length,2);
    assert.deepEqual(m.walks,[]); assert.match(m.tiles.credit,/OpenStreetMap/);
    for (const bad of [[],[{trip:0,date:'2026-12-23',board:2,alight:1}],[{trip:9,date:'2026-12-23',board:0,alight:1}],undefined]) assert.equal((await ask(bad)).status,400);
    assert.equal((await createApp({sample,providerLabel:'fake',provider:localRules,region}).handle('POST','/api/go/map',{legs:[{trip:0,date:'2026-12-23',board:0,alight:1}]})).status,503);
    writeFileSync(join(dir,'bad.geo'),'not a map file at all'); assert.throws(() => mapFile(join(dir,'bad.geo')),/not_a_geometry_file/);
  } finally { try { rmSync(dir,{recursive:true,force:true}); } catch { /* Windows keeps the open file until exit */ } }
});

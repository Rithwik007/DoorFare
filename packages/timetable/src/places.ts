import type { Place, Route, Timetable } from './types.ts';

// Places a traveller can choose (decision 0037). Across a whole state many villages share a stop
// name, so stops merge into one place only when they are also close together, and every place says
// which town it is near. Distances come from coordinates at compile time; none are kept.
export const norm = (s:string):string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const plain = (s:string) => s.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twds?|towards)\s+.*$/i,'').replace(/\s+/g,' ').trim();
// Feeds shout: NIZAMABAD Bus Station. Short all-capital words (MGBS, JBS, KSR) stay as they are.
const initials = /^(mgbs|jbs|cbs|lb|kphb|ecil|bhel|pnbs)$/i;
export const tidy = (s:string):string => plain(s).split(' ').map(w => initials.test(w) ? w.toUpperCase() : /^[A-Z]{5,}\.?$/.test(w) || /^(NEW|OLD|ROAD|TOWN|CITY|FORT|HALT)$/.test(w) ? w[0]+w.slice(1).toLowerCase() : w).join(' ');
const busTown = /^(.+?)\s+(?:(?:new|old|hi ?tech)\s+)?(?:bus ?station|bus ?stand)$/i;
// Words that mark a stop inside a town rather than a town.
const minor = /\b(metro|airport|colony|circle|cross|road|bypass|junction|toll|tollplaza|gate|hospital|college|nagar|stage|village|centre|center|school|office|temple|bridge|railway|x)\b/;
// Spellings differ between feeds (Anantapur, Ananthapur). Only ever compared for stops close together.
const fold = (key:string) => key.replace(/th/g,'t').replace(/dh/g,'d').replace(/(.)\1/g,'$1');
const railWord = /\s+(jn|junction|town|city|cantt|road)$/;

// Places served by several main stations under other names. Reviewed by hand: names only.
const cities:Readonly<Record<string,Readonly<{bus:readonly string[];rail:readonly string[]}>>> = {
  Hyderabad:{bus:['mgbs','mgbs bs','jbs','jubilee bus station','hyderabad','hyderabad mgbs'],rail:['hyderabad','secunderabad jn','kacheguda','lingampalli','charlapalli']},
  Bengaluru:{bus:['kempegowda bus terminal','bengaluru','bng majestic','bng kempegowda bs terminal 1','kempegowda bus station bng'],rail:['ksr bengaluru','smvt bengaluru','yesvantpur jn','bangalore cant','krishnarajapurm']},
  Chennai:{bus:['chennai','chennai koyambedu bs'],rail:['puratchi thalaivar dr mgr ctl','chennai egmore','tambaram','perambur']},
  Delhi:{bus:[],rail:['new delhi','delhi jn','hazrat nizamuddin jn','anand vihar terminal']},
  Mumbai:{bus:['mumbai','borivali','parel','kurla','dadar'],rail:['lokmanyatilak','c shivaji mah t','bandra terminus','mumbai central','mumbai csmt','dadar']},
  Tirupati:{bus:['tirupati bus station','tirupathi'],rail:['tirupati']},
  Rajahmundry:{bus:['rajamundry bus station','ht bus stand rajahmundry','rajamahendravaram'],rail:['rajamundry']},
  Mysuru:{bus:['mysuru'],rail:['mysore jn']},
  Hubballi:{bus:['hubballi'],rail:['sss hubballi jn']},
  Mangaluru:{bus:['mangaluru'],rail:['mangalore junction','mangalore central']},
  Pune:{bus:['pune','swargate','shivajinagar'],rail:['pune jn','shivaji nagar','hadapsar']},
  Nashik:{bus:['nashik'],rail:['nasik road']},
  Kolkata:{bus:[],rail:['howrah jn','sealdah','shalimar']},
  Vijayawada:{bus:['pnbs vijayawada','vijayawada','vijayawada1'],rail:['vijayawada jn']},
  Warangal:{bus:['warangal bus station','hanumakonda bus station','hanamkonda bus station'],rail:['warangal','kazipet jn']}
};

export function buildPlaces(stops:Timetable['stops'], modes:readonly (Route['mode']|undefined)[], weight:ArrayLike<number>, townName:readonly boolean[], near:(a:number,b:number)=>number):Place[] {
  const byName = new Map<string,number[]>();
  stops.forEach((s,i) => { if (!modes[i]) return; const k = norm(plain(s.name)); if (k) (byName.get(k) ?? byName.set(k,[]).get(k) ?? []).push(i); });
  const clusters:{key:string;stops:number[]}[] = [];
  for (const [key,ids] of byName) {
    const parts:number[][] = [];
    for (const i of ids) {
      const p = parts.find(x => x.some(j => near(i,j) <= 1500));
      if (p) p.push(i); else parts.push([i]);
    }
    for (const p of parts) clusters.push({key,stops:p});
  }
  const kinds = (ids:readonly number[]) => [...new Set(ids.map(i => modes[i]).filter(m => m !== undefined))].sort();
  const isRail = (c:{stops:number[]}) => c.stops.some(i => modes[i] === 'rail');
  // Towns: a town's bus stations, plus a railway station of the same name within 15 km.
  type Town = {name:string;key:string;stops:number[]};
  const byKey = new Map<string,Town[]>();
  const found = (t:Town) => { towns.push(t); (byKey.get(fold(t.key)) ?? byKey.set(fold(t.key),[]).get(fold(t.key)) ?? []).push(t); };
  const towns:Town[] = [];
  const claimed = new Set<number>();
  for (const [name,list] of Object.entries(cities)) {
    const listed = clusters.filter(c => (isRail(c) && list.rail.includes(c.key)) || (c.stops.some(i => modes[i] !== 'rail') && list.bus.includes(c.key)));
    // A village elsewhere can share a city's name: keep only what is within 40 km of the first main station.
    const main = listed.find(c => c.key === (list.rail[0] ?? list.bus[0]))?.stops[0] ?? listed[0]?.stops[0];
    const ids = main === undefined ? [] : listed.flatMap(c => c.stops).filter(i => near(i,main) <= 40_000);
    if (ids.length) { found({name,key:norm(name),stops:ids}); ids.forEach(i => claimed.add(i)); }
  }
  const cityStops = towns.flatMap(t => t.stops.slice(0,1));
  const named = new Set(towns.map(t => norm(t.name)));
  const add = (raw:string, ids:readonly number[]) => {
    const key = norm(raw), i = ids[0];
    if (i === undefined || !key || named.has(key)) return;
    const hit = byKey.get(fold(key))?.find(t => t.stops.some(j => near(i,j) <= 15_000));
    if (hit) hit.stops.push(...ids); else found({name:tidy(raw),key,stops:[...ids]});
  };
  for (const c of clusters) { const m = busTown.exec(plain(stops[c.stops[0] ?? -1]?.name ?? '')); if (m?.[1] && !isRail(c)) add(m[1],c.stops); }
  // Feeds that use bare town names: "Kurnool", "Guntur Bs", "Nellore Rtc". They join the town of that
  // name nearby; a busy one with no bus station listed becomes a town itself.
  for (const c of clusters) {
    const i = c.stops[0] ?? -1;
    if (!townName[i] || claimed.has(i) || isRail(c)) continue;
    const key = c.key.replace(/( ?\d| o b s| r t c| bs| rtc)$/,''), hit = byKey.get(fold(key))?.find(t => t.stops.some(j => near(i,j) <= 15_000));
    if (hit) { for (const x of c.stops) if (!hit.stops.includes(x)) hit.stops.push(x); }
    else if (/^[a-z]+( [a-z]+){0,2}$/.test(key) && !minor.test(key) && !cityStops.some(x => near(i,x) <= 25_000) && c.stops.reduce((a,x) => a+(weight[x] ?? 0),0) >= 15) found({name:tidy(plain(stops[i]?.name ?? '').replace(/( ?\d| o b s| r t c| bs| rtc)$/i,'')),key,stops:[...c.stops]});
  }
  for (const c of clusters) if (isRail(c)) {
    const key = c.key.replace(railWord,''), i = c.stops[0] ?? -1;
    const hit = byKey.get(fold(key))?.find(t => t.stops.some(j => near(i,j) <= 15_000));
    if (hit && !claimed.has(i)) hit.stops.push(...c.stops);
  }
  // "Near X" names only well-served towns, and a big city wins anywhere within 25 km of it.
  const big = towns.filter(t => Object.hasOwn(cities,t.name)).map(t => ({name:t.name,at:t.stops[0] ?? 0}));
  const anchors = towns.filter(t => t.stops.reduce((a,i) => a+(weight[i] ?? 0),0) >= 20).map(t => ({name:t.name,at:t.stops[0] ?? 0,weight:t.stops.reduce((a,i) => a+(weight[i] ?? 0),0)}));
  const nearest = (i:number) => {
    for (const a of big) if (near(i,a.at) <= 25_000) return a.name;
    let best = '', d = 60_000;
    // Within 8 km the busiest town names the area; further out, the nearest one does.
    let busiest = '', most = 0;
    for (const a of anchors) { const m = near(i,a.at); if (m <= 8000 && a.weight > most) { most = a.weight; busiest = a.name; } if (m < d) { d = m; best = a.name; } }
    return busiest || best;
  };
  const places:Place[] = towns.map(t => ({name:t.name,kind:'town' as const,near:'',modes:kinds(t.stops),stops:[...new Set(t.stops)]}));
  for (const c of clusters) {
    const i = c.stops[0] ?? -1, name = tidy(stops[i]?.name ?? '');
    const close = nearest(i);
    places.push({name,kind:isRail(c) ? 'station' : 'stop',near:close && !norm(name).includes(norm(close)) ? close : '',modes:kinds(c.stops),stops:c.stops});
  }
  return places;
}

export type PlaceChoice = Readonly<{id:number; name:string; kind:Place['kind']; near:string; modes:readonly string[]}>;
const keys = new WeakMap<Timetable,string[]>();
// Older or everyday names people still type.
const alias:Readonly<Record<string,string>> = {bangalore:'bengaluru',blore:'bengaluru',mysore:'mysuru',vizag:'visakhapatnam',hubli:'hubballi',mangalore:'mangaluru',belgaum:'belagavi',gulbarga:'kalaburagi',
  bellary:'ballari',nasik:'nashik',bombay:'mumbai',madras:'chennai',calcutta:'kolkata',tirupathi:'tirupati',rajamahendravaram:'rajahmundry',hanamkonda:'hanumakonda',poona:'pune'};
export function findPlaces(tt:Timetable, query:string, limit = 8):readonly PlaceChoice[] {
  const q = norm(query).split(' ').map(w => Object.hasOwn(alias,w) ? alias[w] ?? w : w).join(' '), places = tt.places ?? [];
  if (q.length < 2) return [];
  let list = keys.get(tt);
  if (!list) { list = places.map(p => norm(p.name+' '+p.near)); keys.set(tt,list); }
  const words = q.split(' ');
  const rank = {town:0,station:1,stop:2} as const;
  const hits:{id:number;score:number}[] = [];
  list.forEach((k,id) => {
    const p = places[id];
    if (!p || !words.every(w => k.startsWith(w) || k.includes(' '+w))) return;
    const name = norm(p.name);
    hits.push({id,score:(name === q ? 0 : name.startsWith(q) ? 1 : 2)*1000+rank[p.kind]*300+Math.min(299,name.length)});
  });
  return hits.sort((a,b) => a.score-b.score || a.id-b.id).slice(0,limit).flatMap(h => {
    const p = places[h.id];
    return p ? [{id:h.id,name:p.name,kind:p.kind,near:p.near,modes:p.modes}] : [];
  });
}

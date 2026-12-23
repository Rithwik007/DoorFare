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
const railWord = /\s+(jn|junction|town|city|cantt|road)$/;

// Places served by several main stations under other names. Reviewed by hand: names only.
const cities:Readonly<Record<string,Readonly<{bus:readonly string[];rail:readonly string[]}>>> = {
  Hyderabad:{bus:['mgbs','mgbs bs','jbs','jubilee bus station'],rail:['hyderabad','secunderabad jn','kacheguda','lingampalli','charlapalli']},
  Bengaluru:{bus:['kempegowda bus terminal'],rail:['ksr bengaluru','smvt bengaluru','yesvantpur jn','bangalore cant','krishnarajapurm']},
  Chennai:{bus:[],rail:['puratchi thalaivar dr mgr ctl','chennai egmore','tambaram']},
  Delhi:{bus:[],rail:['new delhi','delhi jn','hazrat nizamuddin jn','anand vihar terminal']},
  Mumbai:{bus:[],rail:['lokmanyatilak','bandra terminus','mumbai central','mumbai csmt','dadar']},
  Kolkata:{bus:[],rail:['howrah jn','sealdah','shalimar']},
  Vijayawada:{bus:['pnbs vijayawada'],rail:['vijayawada jn']},
  Warangal:{bus:['warangal bus station','hanumakonda bus station','hanamkonda bus station'],rail:['warangal','kazipet jn']}
};

export function buildPlaces(stops:Timetable['stops'], modes:readonly (Route['mode']|undefined)[], weight:ArrayLike<number>, near:(a:number,b:number)=>number):Place[] {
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
  const found = (t:Town) => { towns.push(t); (byKey.get(t.key) ?? byKey.set(t.key,[]).get(t.key) ?? []).push(t); };
  const towns:Town[] = [];
  const claimed = new Set<number>();
  for (const [name,list] of Object.entries(cities)) {
    const ids = clusters.filter(c => isRail(c) ? list.rail.includes(c.key) : list.bus.includes(c.key)).flatMap(c => c.stops);
    if (ids.length) { found({name,key:norm(name),stops:ids}); ids.forEach(i => claimed.add(i)); }
  }
  const named = new Set(towns.map(t => norm(t.name)));
  const add = (raw:string, ids:readonly number[]) => {
    const key = norm(raw), i = ids[0];
    if (i === undefined || !key || named.has(key)) return;
    const hit = byKey.get(key)?.find(t => t.stops.some(j => near(i,j) <= 15_000));
    if (hit) hit.stops.push(...ids); else found({name:tidy(raw),key,stops:[...ids]});
  };
  for (const c of clusters) { const m = busTown.exec(plain(stops[c.stops[0] ?? -1]?.name ?? '')); if (m?.[1] && !isRail(c)) add(m[1],c.stops); }
  for (const c of clusters) if (isRail(c)) {
    const key = c.key.replace(railWord,''), i = c.stops[0] ?? -1;
    const hit = byKey.get(key)?.find(t => t.stops.some(j => near(i,j) <= 15_000));
    if (hit && !claimed.has(i)) hit.stops.push(...c.stops);
  }
  // "Near X" names only well-served towns, and a big city wins anywhere within 25 km of it.
  const big = towns.filter(t => Object.hasOwn(cities,t.name)).map(t => ({name:t.name,at:t.stops[0] ?? 0}));
  const anchors = towns.filter(t => t.stops.reduce((a,i) => a+(weight[i] ?? 0),0) >= 20).map(t => ({name:t.name,at:t.stops[0] ?? 0}));
  const nearest = (i:number) => {
    for (const a of big) if (near(i,a.at) <= 25_000) return a.name;
    let best = '', d = 60_000;
    for (const a of anchors) { const m = near(i,a.at); if (m < d) { d = m; best = a.name; } }
    return best;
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
export function findPlaces(tt:Timetable, query:string, limit = 8):readonly PlaceChoice[] {
  const q = norm(query), places = tt.places ?? [];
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

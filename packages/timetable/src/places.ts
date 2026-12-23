import type { Place, Route, Timetable } from './types.ts';

// Places a traveller can choose (decision 0037). Across a whole state many villages share a stop
// name, so stops merge into one place only when they are also close together, and every place says
// which town it is near. Distances come from coordinates at compile time; none are kept.
export const norm = (s:string):string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
// Direction notes come in every form: "X Twd Y", "X ROADtwd Y", "X (Twd Y)", "X -Towards Y".
const plain = (s:string) => (s.search(/twd|towards/i) > 2 ? s : s.replace(/twds?|towards/gi,' ')).replace(/\s*-\s*Platform.*$/i,'').replace(/[\s(\-]*(?:twd|towards).*$/i,'').replace(/\s+/g,' ').trim();
// Feeds shout: NIZAMABAD Bus Station. Short all-capital words (MGBS, JBS, KSR) stay as they are.
const initials = /^(mgbs|jbs|cbs|lb|kphb|ecil|bhel|pnbs)$/i;
export const tidy = (s:string):string => plain(s).split(' ').map(w => initials.test(w) ? w.toUpperCase() : /^[A-Z]{5,}\.?$/.test(w) || /^(NEW|OLD|ROAD|TOWN|CITY|FORT|HALT)$/.test(w) ? w[0]+w.slice(1).toLowerCase() : w).join(' ');
const busTown = /^(.+?)\s+(?:(?:new|old|hi ?tech)\s+)?(?:bus ?station|bus ?stand)$/i;
// Words that mark a stop inside a town rather than a town.
const minor = /\b(metro|airport|colony|circle|cross|road|bypass|junction|toll|tollplaza|gate|hospital|college|nagar|stage|village|centre|center|school|office|temple|bridge|railway|x)\b/;
// Spellings differ between feeds (Anantapur, Ananthapur). Only ever compared for stops close together.
const fold = (key:string) => key.replace(/th/g,'t').replace(/dh/g,'d').replace(/(.)\1/g,'$1');
const compact = (key:string) => fold(key).replace(/ /g,'');
// Edits between two short words, giving up past `max`.
export function edits(a:string, b:string, max:number):number {
  if (Math.abs(a.length-b.length) > max) return max+1;
  let row = Array.from({length:b.length+1},(_,i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let low = i;
    for (let k = 1; k <= b.length; k++) { const v = Math.min((row[k] ?? 0)+1,(next[k-1] ?? 0)+1,(row[k-1] ?? 0)+(a[i-1] === b[k-1] ? 0 : 1)); next.push(v); low = Math.min(low,v); }
    if (low > max) return max+1;
    row = next;
  }
  return row[b.length] ?? max+1;
}
const railWord = /\s+(jn|junction|town|city|cantt|road)$/;

// Places served by several main stations under other names. Reviewed by hand: names only.
const cities:Readonly<Record<string,Readonly<{bus:readonly string[];rail:readonly string[];small?:boolean}>>> = {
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
  // District towns whose bus stand and railway station go by different spellings or names.
  Bhongir:{small:true,bus:['bhuvanagiri bus station'],rail:['bhongir']},
  Jagtial:{small:true,bus:['jagityal bus station','jagityal old bus station','jagtial old bus station'],rail:[]},
  Mahabubnagar:{small:true,bus:['mahabubnagar bus station'],rail:['mahbubnagar']},
  Srikalahasti:{small:true,bus:['sri kala hasthi','srikalahasti','srikalahasti bus station'],rail:['sri kalahasti']},
  Madanapalle:{small:true,bus:['madanapally','madanapalli'],rail:['madanapalle rd']},
  Anakapalle:{small:true,bus:['anakapalli'],rail:['anakapalle']},
  Anantapur:{small:true,bus:['anantapur','ananthapur bus station'],rail:['anantapur']},
  Nandyal:{small:true,bus:['nandyal','nandyala bus station'],rail:['nandyal']},
  Adoni:{small:true,bus:['adoni','adoni1','adhoni bus station'],rail:['adoni']},
  Proddatur:{small:true,bus:['proddutur','proddutur old busstand'],rail:['proddatur']},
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
  const nameKey = (i:number) => norm(plain(stops[i]?.name ?? ''));
  const byKey = new Map<string,Town[]>();
  const byLetter = new Map<string,{t:Town;a:string}[]>();
  const found = (t:Town) => { towns.push(t); const a = compact(t.key), k = a[0] ?? ''; (byLetter.get(k) ?? byLetter.set(k,[]).get(k) ?? []).push({t,a}); (byKey.get(fold(t.key)) ?? byKey.set(fold(t.key),[]).get(fold(t.key)) ?? []).push(t); };
  const towns:Town[] = [];
  const claimed = new Set<number>();
  for (const [name,list] of Object.entries(cities)) {
    const listed = clusters.filter(c => (isRail(c) && list.rail.includes(c.key)) || (c.stops.some(i => modes[i] !== 'rail') && list.bus.includes(c.key)));
    // A village elsewhere can share a city's name: keep only what is within 40 km of the first main station.
    const main = listed.find(c => c.key === (list.rail[0] ?? list.bus[0]))?.stops[0] ?? listed[0]?.stops[0];
    const ids = main === undefined ? [] : listed.flatMap(c => c.stops).filter(i => near(i,main) <= 40_000);
    if (ids.length) { found({name,key:norm(name),stops:ids}); ids.forEach(i => claimed.add(i)); }
  }
  // The town a stop belongs to: the same name (spelling aside) within 15 km, or one a letter or two
  // different within 6 km.
  const townFor = (key:string, i:number) => byKey.get(fold(key))?.find(t => t.stops.some(j => near(i,j) <= 15_000))
    ?? (() => { const b = compact(key); return b.length < 5 ? undefined : byLetter.get(b[0] ?? '')?.find(({t,a}) => {
      const short = Math.min(a.length,b.length), slips = short >= 9 ? 2 : 1;
      return short >= 5 && Math.abs(a.length-b.length) <= slips && near(i,t.stops[0] ?? i) <= 12_000 && edits(a,b,slips) <= slips && t.stops.some(j => near(i,j) <= 6000);
    })?.t; })();
  const cityStops = towns.filter(t => !cities[t.name]?.small).flatMap(t => t.stops.slice(0,1));
  const named = new Set(towns.map(t => norm(t.name)));
  const add = (raw:string, ids:readonly number[]) => {
    const key = norm(raw), i = ids[0];
    if (i === undefined || !key || named.has(key) || claimed.has(i)) return;
    const hit = townFor(key,i);
    if (hit) hit.stops.push(...ids); else found({name:tidy(raw),key,stops:[...ids]});
  };
  for (const c of clusters) { const m = busTown.exec(plain(stops[c.stops[0] ?? -1]?.name ?? '')); if (m?.[1] && !isRail(c)) add(m[1],c.stops); }
  // Feeds that use bare town names: "Kurnool", "Guntur Bs", "Nellore Rtc". They join the town of that
  // name nearby; a busy one with no bus station listed becomes a town itself.
  for (const c of clusters) {
    const i = c.stops[0] ?? -1;
    // A town's bus stop often shares its cluster with the railway station next door.
    if (!c.stops.some(x => townName[x] && modes[x] !== 'rail') || claimed.has(i)) continue;
    const key = c.key.replace(/( ?\d| o b s| r t c| bs| rtc)$/,''), hit = townFor(key,i);
    if (hit) { for (const x of c.stops) if (!hit.stops.includes(x)) hit.stops.push(x); }
    else if (/^[a-z]+( [a-z]+){0,2}$/.test(key) && !minor.test(key) && !cityStops.some(x => near(i,x) <= 25_000) && c.stops.reduce((a,x) => a+(weight[x] ?? 0),0) >= 15) found({name:tidy(plain(stops[i]?.name ?? '').replace(/( ?\d| o b s| r t c| bs| rtc)$/i,'')),key,stops:[...c.stops]});
  }
  for (const c of clusters) if (isRail(c)) {
    const key = c.key.replace(railWord,''), i = c.stops[0] ?? -1;
    const hit = townFor(key,i);
    if (hit && !claimed.has(i)) hit.stops.push(...c.stops);
  }
  // "Near X" names only well-served towns, and a big city wins anywhere within 25 km of it.
  const big = towns.filter(t => cities[t.name]?.small === false || (Object.hasOwn(cities,t.name) && !cities[t.name]?.small)).map(t => ({name:t.name,at:t.stops[0] ?? 0}));
  // Any other stop that simply carries the town's name, close to it, is part of the town too.
  for (const c of clusters) {
    const i = c.stops[0] ?? -1, t = claimed.has(i) ? undefined : byKey.get(fold(c.key))?.find(x => x.stops.some(j => near(i,j) <= 5000));
    if (t) for (const x of c.stops) if (!t.stops.includes(x)) t.stops.push(x);
  }
  const anchors = towns.filter(t => t.stops.reduce((a,i) => a+(weight[i] ?? 0),0) >= 20).map(t => ({name:t.name,at:t.stops[0] ?? 0,weight:t.stops.reduce((a,i) => a+(weight[i] ?? 0),0)}));
  const nearest = (i:number) => {
    for (const a of big) if (near(i,a.at) <= 25_000) return a.name;
    let best = '', d = 60_000;
    // Within 8 km the busiest town names the area; further out, the nearest one does.
    let busiest = '', most = 0;
    for (const a of anchors) { const m = near(i,a.at); if (m <= 8000 && a.weight > most) { most = a.weight; busiest = a.name; } if (m < d) { d = m; best = a.name; } }
    return busiest || best;
  };
  const places:Place[] = towns.map(t => ({name:t.name,kind:'town' as const,near:'',modes:kinds(t.stops),stops:[...new Set(t.stops)],
    aka:[...new Set(t.stops.map(i => nameKey(i).replace(/ (new |old )?bus ?(station|stand)$/,'').replace(railWord,'')))].filter(k => k && k !== norm(t.name))}));
  for (const c of clusters) {
    const i = c.stops[0] ?? -1, name = tidy(stops[i]?.name ?? '');
    const close = nearest(i);
    places.push({name,kind:isRail(c) ? 'station' : 'stop',near:close && !norm(name).includes(norm(close)) ? close : '',modes:kinds(c.stops),stops:c.stops});
  }
  // Two towns of one name say which larger town each is near.
  const twins = new Map<string,number>();
  for (const t of towns) twins.set(norm(t.name),(twins.get(norm(t.name)) ?? 0)+1);
  towns.forEach((t,n) => {
    const p = places[n], at = t.stops[0];
    if (!p || at === undefined || (twins.get(norm(t.name)) ?? 0) < 2) return;
    let close = '', d = 80_000;
    for (const a of anchors) if (norm(a.name) !== norm(t.name)) { const m = near(at,a.at); if (m < d) { d = m; close = a.name; } }
    places[n] = {...p,near:close};
  });
  // Places that would look the same in a list are told apart by a well-served stop beside them.
  const same = new Map<string,Place[]>();
  for (const p of places) if (p.kind !== 'town') { const k = p.kind+norm(p.name)+'|'+p.near; (same.get(k) ?? same.set(k,[]).get(k) ?? []).push(p); }
  const known = clusters.filter(c => c.stops.reduce((a,x) => a+(weight[x] ?? 0),0) >= 30).map(c => ({key:c.key,at:c.stops[0] ?? 0,name:tidy(stops[c.stops[0] ?? -1]?.name ?? '')}));
  const renamed = new Map<Place,Place>();
  for (const group of same.values()) if (group.length > 1) for (const p of group) {
    const i = p.stops[0] ?? 0;
    let best = '', d = 6000;
    for (const k of known) if (k.key !== norm(p.name)) { const m = near(i,k.at); if (m < d) { d = m; best = k.name; } }
    if (best) renamed.set(p,{...p,near:p.near && norm(best) !== norm(p.near) ? best+', '+p.near : best});
  }
  return places.map(p => renamed.get(p) ?? p);
}

export type PlaceChoice = Readonly<{id:number; name:string; kind:Place['kind']; near:string; modes:readonly string[]}>;
// Older or everyday names people still type.
const alias:Readonly<Record<string,string>> = {bangalore:'bengaluru',blore:'bengaluru',mysore:'mysuru',vizag:'visakhapatnam',hubli:'hubballi',mangalore:'mangaluru',belgaum:'belagavi',gulbarga:'kalaburagi',
  bellary:'ballari',nasik:'nashik',bombay:'mumbai',madras:'chennai',calcutta:'kolkata',tirupathi:'tirupati',rajamahendravaram:'rajahmundry',rajahmahendravaram:'rajahmundry',anantapuram:'anantapur',anantapuramu:'anantapur',hanamkonda:'hanumakonda',poona:'pune',hyd:'hyderabad',
  secbad:'secunderabad',bezawada:'vijayawada',cuddapah:'kadapa',ysr:'kadapa',masulipatnam:'machilipatnam',bandar:'machilipatnam',waltair:'visakhapatnam',palamuru:'mahabubnagar',indur:'nizamabad',yadadri:'yadagirigutta'};
// Telugu script, letter by letter, only to compare consonants with a town's name.
const telugu:Readonly<Record<string,string>> = {'క':'k','ఖ':'k','గ':'g','ఘ':'g','ఙ':'n','చ':'c','ఛ':'c','జ':'j','ఝ':'j','ఞ':'n','ట':'t','ఠ':'t','డ':'d','ఢ':'d','ణ':'n','త':'t','థ':'t','ద':'d','ధ':'d','న':'n','ప':'p','ఫ':'p',
  'బ':'b','భ':'b','మ':'m','య':'y','ర':'r','ఱ':'r','ల':'l','ళ':'l','వ':'v','శ':'s','ష':'s','స':'s','హ':'h','ం':'m','అ':'a','ఆ':'a','ఇ':'i','ఈ':'i','ఉ':'u','ఊ':'u','ఎ':'e','ఏ':'e','ఐ':'a','ఒ':'o','ఓ':'o','ఔ':'a'};
const bones = (latin:string, vowels = true) => { const k = (vowels ? latin.replace(/y(?![aeiou])/g,'') : latin).replace(/[^a-z]/g,'').replace(/z/g,'j').replace(/ch/g,'c').replace(/sh/g,'s').replace(/ph/g,'p').replace(/w/g,'v').replace(/x/g,'ks').replace(/([kgcjtdpb])h/g,'$1').replace(/m(?=[pbkgcjtdns])/g,'n'); return (k[0] ?? '')+k.slice(1).replace(/[aeiou]/g,'').replace(/(.)\1+/g,'$1'); };
const teluguBones = (s:string) => bones([...s].map(c => telugu[c] ?? '').join(''),false);

type Entry = Readonly<{name:string; words:string; folded:string; compact:readonly string[]; bones:readonly string[]}>;
const entries = new WeakMap<Timetable,Entry[]>();
export function findPlaces(tt:Timetable, query:string, limit = 8):readonly PlaceChoice[] {
  const places = tt.places ?? [];
  let list = entries.get(tt);
  if (!list) {
    list = places.map(p => { const name = norm(p.name), words = norm([p.name,...p.aka ?? [],p.near].join(' ')); return {name,words,folded:fold(words),
      compact:p.kind === 'stop' ? [] : [name,...p.aka ?? []].map(compact),bones:p.kind === 'town' ? [name,...p.aka ?? []].map(k => bones(k)) : []}; });
    entries.set(tt,list);
  }
  const rank = {town:0,station:1,stop:2} as const;
  const hits = new Map<number,number>(), add = (id:number, score:number) => { const p = places[id]; if (p) hits.set(id,Math.min(hits.get(id) ?? Infinity,score+rank[p.kind]*300+Math.min(299,p.name.length))); };
  const out = () => [...hits].sort((a,b) => a[1]-b[1] || a[0]-b[0]).slice(0,limit).flatMap(([id]) => { const p = places[id]; return p ? [{id,name:p.name,kind:p.kind,near:p.near,modes:p.modes}] : []; });
  if (/[\u0c00-\u0c7f]/.test(query)) {
    const b = teluguBones(query.normalize('NFC')), letters = [...query].filter(c => /[a-z]/.test(telugu[c] ?? '') && !/[aeiou]/.test(telugu[c] ?? '')).length;
    // Short names can share consonants (Khammam, Kem): the one with as many of them comes first.
    const apart = (name:string) => Math.min(9,Math.abs(letters-name.replace(/([kgcjtdpbs])h/g,'$1').replace(/[^b-df-hj-np-tv-z]/g,'').length));
    if (b.length >= 2) list.forEach((e,id) => { if (e.bones.includes(b)) add(id,apart(e.name)*30); else if (b.length >= 3 && e.bones.some(x => x.startsWith(b) || (b.length >= 4 && edits(x,b,1) <= 1))) add(id,1000); });
    return out();
  }
  const q = norm(query).split(' ').map(w => Object.hasOwn(alias,w) ? alias[w] ?? w : w).join(' ');
  if (q.length < 2) return [];
  const words = q.split(' '), folded = fold(q).split(' '), whole = compact(q);
  list.forEach((e,id) => {
    const has = (text:string, all:readonly string[]) => all.every(w => text.startsWith(w) || text.includes(' '+w));
    if (has(e.words,words)) add(id,(e.name === q ? 0 : e.name.startsWith(q) ? 1 : 2)*1000);
    else if (has(e.folded,folded)) add(id,3000);
    if (whole.length >= 4 && e.compact.includes(whole)) add(id,0);
  });
  // Nothing that is clearly the town asked for: allow a slip or two in a town or station name.
  if (whole.length >= 5 && ![...hits.keys()].some(id => places[id]?.kind === 'town' && (hits.get(id) ?? 9999) < 2300)) {
    const slips = whole.length >= 8 ? 2 : 1;
    list.forEach((e,id) => { const d = Math.min(...e.compact.map(c => c[0] === whole[0] ? edits(c,whole,slips) : 9)); if (d <= slips) add(id,1200+d*400); });
    // "Haidarabad": the same consonants as a town.
    const b = bones(whole);
    if (b.length >= 4) list.forEach((e,id) => { if (e.bones.includes(b)) add(id,2100); });
  }
  return out();
}

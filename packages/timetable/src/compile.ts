import { gtfsSeconds, rows } from './csv.ts';
import { buildPlaces } from './places.ts';
import type { Pattern, Route, Timetable } from './types.ts';

export type FeedFiles = Readonly<Record<string,string|undefined>>;
export type CompileOptions = Readonly<{name:string; attribution:string; licence:string;
  walkMetresPerSecond?:number; maxWalkMetres?:number; detour?:number;
  // Getting into a metro station from the street (stairs, security, platform) and out again.
  // Assumed placeholders (decision 0024): 240 s in, 120 s out.
  stationEntrySeconds?:number; stationExitSeconds?:number;
  // Railway stations often stand further from the bus stand than city stops do from each other, and
  // need time to find the platform. Off unless given (decision 0037).
  railWalkMetres?:number; railEntrySeconds?:number;
  // Leave out trips whose own times imply an impossible speed (km/h). Off unless given (decision 0037).
  maxBusKmh?:number; maxRailKmh?:number;
  // Build the any-town place list.
  places?:boolean}>;
export type CompileError = 'missing_file'|'no_stops'|'no_trips';

const R = 6_371_000;
function metres(a:readonly [number,number], b:readonly [number,number]) {
  const toRad = Math.PI/180, dLat = (b[0]-a[0])*toRad, dLon = (b[1]-a[1])*toRad;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[0]*toRad)*Math.cos(b[0]*toRad)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
// Whole-currency or two-decimal price string to integer minor units, without floating point.
export function minorUnits(price:string):number|null {
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(price.trim());
  if (!m) return null;
  return Number(m[1])*100 + Number((m[2] ?? '').padEnd(2,'0') || '0');
}
// A friendlier line name when the feed's short name is a code such as C1_RED.
function lineName(short:string, long:string, mode:Route['mode']) {
  const colour = mode === 'metro' || mode === 'rail' ? /(red|green|blue|yellow|purple|pink|orange|grey|gray|aqua|magenta)/i.exec(short) : null;
  if (colour?.[1]) return colour[1].charAt(0).toUpperCase()+colour[1].slice(1).toLowerCase()+' line';
  return short || long;
}
const modeOf = (type:string):Route['mode'] => type === '1' || type === '0' ? 'metro' : type === '2' ? 'rail' : type === '3' || type === '700' ? 'bus' : 'other';

// Pure GTFS compiler for one feed.
export function compile(files:FeedFiles, options:CompileOptions) {
  return compileFeeds([{key:'',files}],options);
}

// Several feeds of one city become one network: identifiers are prefixed per feed so they
// cannot collide, and walking links are derived across all stops, so a metro station and the
// bus stop outside it connect. Coordinates are read only for those links and are dropped.
export function compileFeeds(feeds:readonly Readonly<{key:string;files:FeedFiles}>[], options:CompileOptions):
  Readonly<{ok:true;value:Timetable}|{ok:false;code:CompileError}> {
  const speed = options.walkMetresPerSecond ?? 1.2, limit = options.maxWalkMetres ?? 400, detour = options.detour ?? 1.3;
  const entry = options.stationEntrySeconds ?? 240, exit = options.stationExitSeconds ?? 120;
  const railLimit = Math.max(limit,options.railWalkMetres ?? limit), railEntry = options.railEntrySeconds ?? 0;
  const stops:{name:string;group:number;zone?:string;mode?:'metro'|'bus'|'rail'|'other'}[] = [];
  const coords:([number,number]|null)[] = [];
  const services:Record<string,{days:number[];start:string;end:string;added:string[];removed:string[]}> = {};
  const routes:Route[] = [];
  const groups = new Map<string,number>();
  type Trip = {service:string;headsign:string;arr:number[];dep:number[]};
  const patternMap = new Map<string,{route:number;stops:number[];trips:Trip[]}>();
  const fares:Record<string,number> = {};
  const currencies = new Set<string>();
  let validFrom = '', validTo = '', impossible = 0;
  // A minute's grace, because feeds round to whole minutes; hops under 2 km are left alone.
  const tooFast = (list:readonly {stop:number;arr:number;dep:number}[], cap:number) => {
    let far = 0;
    for (let i = 1; i < list.length; i++) {
      const a = list[i-1], b = list[i], x = a && coords[a.stop], y = b && coords[b.stop];
      if (!a || !b || !x || !y) continue;
      const d = metres(x,y);
      far += d;
      if (d >= 2000 && d*3.6 > cap*(b.arr-a.dep+60)) return true;
    }
    return far >= 2000 && far*3.6 > cap*((list.at(-1)?.arr ?? 0)-(list[0]?.dep ?? 0)+60);
  };
  const versions:string[] = [];

  for (const {key,files} of feeds) {
    const pre = (id:string) => key ? key+':'+id : id;
    for (const f of ['stops.txt','routes.txt','trips.txt','stop_times.txt'] as const) if (files[f] === undefined) return {ok:false,code:'missing_file'};

    // Stops. Platforms of one station share a group so the UI can offer one choice.
    const stopIndex = new Map<string,number>();
    const stations = new Map<string,string>();
    const first = stops.length;
    const parentOf:(string|null)[] = [];
    for (const s of rows(files['stops.txt'] ?? '')) {
      const id = s.stop_id ?? '';
      if (!id) continue;
      if (s.location_type === '1') { stations.set(id,s.stop_name ?? id); continue; }
      if (s.location_type && s.location_type !== '0') continue;
      stopIndex.set(id,stops.length);
      const name = (s.stop_name ?? id).trim();
      stops.push(s.zone_id ? {name,group:-1,zone:pre(s.zone_id)} : {name,group:-1});
      const lat = Number(s.stop_lat), lon = Number(s.stop_lon);
      coords.push(Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? [lat,lon] : null);
      parentOf.push(s.parent_station || null);
    }
    for (let i = first; i < stops.length; i++) {
      const s = stops[i];
      if (!s) continue;
      const parent = parentOf[i-first];
      const station = parent ? stations.get(parent) : undefined;
      const gkey = key+'|'+(station !== undefined ? 'p:'+parent : 'n:'+s.name.replace(/\s*-\s*Platform.*$/i,'').toLowerCase());
      if (station !== undefined) s.name = station.trim();
      let g = groups.get(gkey);
      if (g === undefined) { g = groups.size; groups.set(gkey,g); }
      s.group = g;
    }

    for (const c of rows(files['calendar.txt'] ?? '')) {
      services[pre(c.service_id ?? '')] = {days:['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(d => c[d] === '1' ? 1 : 0),
        start:c.start_date ?? '', end:c.end_date ?? '', added:[], removed:[]};
    }
    for (const c of rows(files['calendar_dates.txt'] ?? '')) {
      const s = services[pre(c.service_id ?? '')] ??= {days:[0,0,0,0,0,0,0],start:'',end:'',added:[],removed:[]};
      (c.exception_type === '1' ? s.added : s.removed).push(c.date ?? '');
    }

    const routeIndex = new Map<string,number>();
    for (const r of rows(files['routes.txt'] ?? '')) {
      routeIndex.set(r.route_id ?? '',routes.length);
      const mode = modeOf(r.route_type ?? '');
      routes.push({short:lineName(r.route_short_name ?? '',r.route_long_name ?? '',mode),long:r.route_long_name ?? '',mode});
    }
    const tripInfo = new Map<string,{route:number;service:string;headsign:string}>();
    for (const t of rows(files['trips.txt'] ?? '')) {
      const route = routeIndex.get(t.route_id ?? '');
      if (route === undefined) continue;
      tripInfo.set(t.trip_id ?? '',{route,service:pre(t.service_id ?? ''),headsign:t.trip_headsign ?? ''});
    }

    // Stop times grouped by trip, then ordered by sequence.
    const byTrip = new Map<string,{seq:number;stop:number;arr:number;dep:number}[]>();
    for (const st of rows(files['stop_times.txt'] ?? '')) {
      const stop = stopIndex.get(st.stop_id ?? '');
      const arr = gtfsSeconds(st.arrival_time ?? ''), dep = gtfsSeconds(st.departure_time ?? '');
      if (stop === undefined || !tripInfo.has(st.trip_id ?? '')) continue;
      const list = byTrip.get(st.trip_id ?? '') ?? [];
      if (!byTrip.has(st.trip_id ?? '')) byTrip.set(st.trip_id ?? '',list);
      list.push({seq:Number(st.stop_sequence),stop,arr:arr ?? dep ?? -1,dep:dep ?? arr ?? -1});
    }
    for (const [id,list] of byTrip) {
      list.sort((a,b) => a.seq-b.seq);
      // Interpolation gaps (-1) are not trusted: drop those stops rather than invent a time.
      const kept = list.filter(x => x.arr >= 0 && x.dep >= 0);
      if (kept.length < 2) continue;
      const info = tripInfo.get(id);
      if (!info) continue;
      const mode = routes[info.route]?.mode, cap = mode === 'rail' ? options.maxRailKmh : mode === 'bus' ? options.maxBusKmh : undefined;
      if (cap !== undefined && tooFast(kept,cap)) { impossible++; continue; }
      const pkey = info.route+':'+kept.map(x => x.stop).join(',');
      let p = patternMap.get(pkey);
      if (!p) { p = {route:info.route,stops:kept.map(x => x.stop),trips:[]}; patternMap.set(pkey,p); }
      p.trips.push({service:info.service,headsign:info.headsign,arr:kept.map(x => x.arr),dep:kept.map(x => x.dep)});
    }

    // Zone-pair fares (fare_rules with origin_id and destination_id only).
    const prices = new Map<string,{paise:number;currency:string}>();
    for (const f of rows(files['fare_attributes.txt'] ?? '')) {
      const paise = minorUnits(f.price ?? '');
      if (paise !== null) prices.set(f.fare_id ?? '',{paise,currency:f.currency_type ?? ''});
    }
    const local:Record<string,number> = {};
    for (const r of rows(files['fare_rules.txt'] ?? '')) {
      const price = prices.get(r.fare_id ?? '');
      if (!price || !r.origin_id || !r.destination_id || r.route_id || r.contains_id) continue;
      const fk = pre(r.origin_id)+'|'+pre(r.destination_id);
      // Conflicting rules for one pair make that pair unknown rather than guessed.
      local[fk] = fk in local && local[fk] !== price.paise ? -1 : price.paise;
      currencies.add(price.currency);
    }
    for (const [k,v] of Object.entries(local)) if (v !== -1) fares[k] = v;

    // The combined network is valid only where every feed is.
    const info = [...rows(files['feed_info.txt'] ?? '')][0];
    if (info?.feed_start_date && info.feed_start_date > validFrom) validFrom = info.feed_start_date;
    if (info?.feed_end_date && (!validTo || info.feed_end_date < validTo)) validTo = info.feed_end_date;
    if (info?.feed_version) versions.push(info.feed_version);
  }
  if (!stops.length) return {ok:false,code:'no_stops'};
  if (!patternMap.size) return {ok:false,code:'no_trips'};

  // Sort trips by first departure and split where a later trip would overtake an earlier one.
  const patterns:Pattern[] = [];
  for (const p of patternMap.values()) {
    p.trips.sort((a,b) => (a.dep[0] ?? 0)-(b.dep[0] ?? 0));
    const lanes:Trip[][] = [];
    for (const t of p.trips) {
      const lane = lanes.find(l => { const last = l.at(-1); return !last || t.dep.every((d,i) => d >= (last.dep[i] ?? 0)); });
      if (lane) lane.push(t); else lanes.push([t]);
    }
    for (const trips of lanes) patterns.push({route:p.route,stops:p.stops,trips});
  }
  // Each stop's mode, from the routes that call there (metro wins over bus for display).
  for (const p of patterns) {
    const mode = routes[p.route]?.mode;
    for (const s of p.stops) { const stop = stops[s]; if (stop && mode && stop.mode !== 'metro') stop.mode = mode; }
  }

  // How many patterns call at each stop: a rough measure of how well known a place is.
  const weights = new Int32Array(stops.length);
  for (const p of patterns) for (const s of new Set(p.stops)) weights[s] = (weights[s] ?? 0)+1;

  // Walking links from straight-line distance with a detour factor, on a coarse grid, across feeds.
  const footpaths:[number,number,number][] = [];
  const cell = 0.005, grid = new Map<string,number[]>();
  coords.forEach((c,i) => { if (!c) return; const k = Math.floor(c[0]/cell)+':'+Math.floor(c[1]/cell); (grid.get(k) ?? grid.set(k,[]).get(k) ?? []).push(i); });
  coords.forEach((c,i) => {
    if (!c) return;
    const gy = Math.floor(c[0]/cell), gx = Math.floor(c[1]/cell);
    // One grid cell is at least 480 m wide in India, so the reach grows with the longest link.
    const reach = stops[i]?.mode === 'rail' ? Math.ceil(railLimit/480) : railLimit > limit ? Math.ceil(railLimit/480) : 1;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      for (const j of grid.get((gy+dy)+':'+(gx+dx)) ?? []) {
        const d = j === i ? Infinity : coords[j] ? metres(c,coords[j]) : Infinity;
        const intoRail = stops[j]?.mode === 'rail' && stops[i]?.mode !== 'rail', outRail = stops[i]?.mode === 'rail' && stops[j]?.mode !== 'rail';
        if (d > (intoRail || outRail ? railLimit : limit)) continue;
        const into = stops[j]?.mode === 'metro' && stops[i]?.mode !== 'metro', out = stops[i]?.mode === 'metro' && stops[j]?.mode !== 'metro';
        footpaths.push([i,j,Math.max(30,Math.ceil(d*detour/speed)) + (into ? entry : out ? exit : 0) + (intoRail ? railEntry : 0)]);
      }
    }
  });
  return {ok:true,value:{
    feed:{name:options.name,attribution:options.attribution,licence:options.licence,validFrom,validTo,version:versions.join('+')},
    stops,services,routes,patterns,footpaths,access:{entry,exit},
    ...(impossible ? {dropped:impossible} : {}),
    ...(options.places ? {places:buildPlaces(stops,stops.map(s => s.mode),weights,(a,b) => { const x = coords[a], y = coords[b]; return x && y ? metres(x,y) : Infinity; })} : {}),
    ...(Object.keys(fares).length && currencies.size === 1 ? {fares,currency:[...currencies][0] ?? ''} : {})}};
}

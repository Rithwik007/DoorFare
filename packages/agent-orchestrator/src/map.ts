import { between, stopPoint, thin, tidy, tripCalls } from '@doorfare/timetable';
import type { GeometryIndex, LatLon, Timetable } from '@doorfare/timetable';
import type { LiveRef } from './go.ts';
import { freeze } from './inputs.ts';

// What the map draws for one chosen plan (decision 0040): each vehicle's road line between where you
// get on and off, the stops on the way, and walks as straight links. Positions of public stops only.
export type MapSource = Readonly<{index:GeometryIndex; line:(pattern:number)=>readonly LatLon[]}>;
export type MapLeg = Readonly<{mode:'metro'|'bus'|'rail'|'other'; road:boolean; line:readonly LatLon[];
  // The way the bus comes before your stop, so a bus still on its way there makes sense on the map.
  approach:readonly LatLon[];
  stops:readonly Readonly<{name:string; at:LatLon; role:'on'|'off'|'via'}>[]}>;
export type MapView = Readonly<{legs:readonly MapLeg[]; walks:readonly (readonly [LatLon,LatLon])[];
  tiles:Readonly<{url:string; credit:string; creditUrl:string; maxZoom:number}>}>;
// Fixed here, like the booking links. The browser loads map images only after someone opens a map.
const tiles = freeze({url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',credit:'© OpenStreetMap contributors',creditUrl:'https://www.openstreetmap.org/copyright',maxZoom:19});

export function mapView(tt:Timetable, map:MapSource, refs:readonly LiveRef[]):MapView|null {
  const legs:MapLeg[] = [], walks:(readonly [LatLon,LatLon])[] = [];
  for (const ref of refs) {
    const trip = tripCalls(tt,ref.trip);
    if (!trip || ref.board < 0 || ref.board >= ref.alight || ref.alight >= trip.stops.length) return null;
    const calls = trip.stops.slice(ref.board,ref.alight+1).flatMap(c => { const at = stopPoint(map.index,c.stop); return at ? [{name:tidy(tt.stops[c.stop]?.name ?? 'Stop'),at,stop:c.stop}] : []; });
    const a = calls[0], b = calls.at(-1);
    // A stop without a position cannot be drawn; the leg is left out rather than guessed.
    if (!a || !b || a === b || a.stop !== trip.stops[ref.board]?.stop || b.stop !== trip.stops[ref.alight]?.stop) { legs.push(freeze({mode:tt.routes[trip.route]?.mode ?? 'other',road:false,line:[],approach:[],stops:[]})); continue; }
    // The train feed's shapes only join stations, so a train line is never presented as the track.
    const mode = tt.routes[trip.route]?.mode ?? 'other', shape = mode === 'rail' ? [] : map.line(trip.pattern), road = between(shape,a.at,b.at);
    const start = stopPoint(map.index,trip.stops[0]?.stop ?? -1), before = ref.board > 0 && start && road ? between(shape,start,a.at) : null;
    const every = Math.ceil((calls.length-2)/60) || 1;
    legs.push(freeze({mode,road:road !== null,approach:before ? thin([...before,a.at],300) : [],line:thin(road ? [a.at,...road,b.at] : calls.map(c => c.at),600),
      stops:calls.flatMap((c,i):MapLeg['stops'][number][] => c === a ? [{name:c.name,at:c.at,role:'on' as const}] : c === b ? [{name:c.name,at:c.at,role:'off' as const}] : i%every === 0 ? [{name:c.name,at:c.at,role:'via' as const}] : [])}));
  }
  for (let i = 1; i < legs.length; i++) {
    const x = legs[i-1]?.stops.at(-1)?.at, y = legs[i]?.stops[0]?.at;
    if (x && y && (x[0] !== y[0] || x[1] !== y[1])) walks.push([x,y]);
  }
  return freeze({legs,walks,tiles});
}

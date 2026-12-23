// A compiled timetable: compact, index-based and free of coordinates (decision 0024).
// Times are integer seconds since service-day midnight and may exceed 86 400.
export type Feed = Readonly<{
  name:string; attribution:string; licence:string; validFrom:string; validTo:string; version:string;
}>;
export type Service = Readonly<{days:readonly number[]; start:string; end:string; added:readonly string[]; removed:readonly string[]}>;
// `agency` is the operator's id in its feed. `approx` marks a route whose source estimated some of its
// times (GTFS timepoint=0, or a headway instead of departures): the page must say so.
export type Route = Readonly<{short:string; long:string; mode:'metro'|'bus'|'rail'|'other'; agency?:string; approx?:boolean}>;
// Plain arrays from the compiler, or views into a binary pack.
export type Times = readonly number[]|Int32Array;
// Something a traveller can pick: a town's main stations, one railway station, or one stop.
export type Place = Readonly<{name:string; kind:'town'|'station'|'stop'; near:string; modes:readonly string[]; stops:readonly number[];
  // Other names and spellings of a town, for search only.
  aka?:readonly string[]}>;
// Trips that visit exactly the same stops in the same order, sorted by first departure,
// with no overtaking (the compiler splits a pattern where a trip would overtake another).
export type Pattern = Readonly<{
  route:number; stops:readonly number[];
  trips:readonly Readonly<{service:string; headsign:string; arr:Times; dep:Times; key?:readonly [number,number]}>[];
  // The feed's own stop_sequence at each stop, kept only for networks with live updates (decision 0039).
  seq?:Times;
  // Packs answer one trip's headsign without building every trip object.
  headsign?:(trip:number)=>string;
}>;
export type Timetable = Readonly<{
  feed:Feed; stops:readonly Readonly<{name:string; group:number; zone?:string; mode?:'metro'|'bus'|'rail'|'other'}>[]; services:Readonly<Record<string,Service>>;
  routes:readonly Route[]; patterns:readonly Pattern[];
  // Walking links between nearby stops: [from, to, seconds]. Distances come from coordinates
  // at compile time only; the coordinates themselves are not kept.
  footpaths:readonly (readonly [number,number,number])[];
  // Published origin→destination fares in integer paise, keyed "originZone|destinationZone".
  // Only simple zone-pair fare rules are compiled; anything else is left out (fare unknown).
  fares?:Readonly<Record<string,number>>; currency?:string;
  // Seconds to get from the street onto a metro platform and back out (compile options).
  access?:Readonly<{entry:number; exit:number}>;
  // Choices for any-town search (decision 0037); absent in city packs.
  places?:readonly Place[];
  // Trips left out because their published times were impossible.
  dropped?:number;
  // Trips kept without one or two stops whose published place or time was impossible.
  repaired?:number;
}>;

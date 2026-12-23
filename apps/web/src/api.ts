import type { CanvasView, DoorView, GoKind, GoLeg, GoPanel, GoPlace, GoView, LiveRef, LiveView, MapView, ProgressView, RecoveryView, RidePanel, TripView } from '@doorfare/agent-orchestrator';

// The browser talks only to the local workspace server on its own origin. It never
// calls a model, a provider or any other host, and it never computes a value it shows.

export type { GoKind, GoLeg, GoLink, GoOption, GoPanel, GoPlace, GoTime, GoView, LiveLeg, LiveView, MapView, RidePanel } from '@doorfare/agent-orchestrator';
export type { DoorView, TripLeg, TripOption, TripView } from '@doorfare/agent-orchestrator';
export type { ProgressView, RecoveryView, RecoveryOption } from '@doorfare/agent-orchestrator';
export type { CanvasView, CanvasLeg, CanvasTransfer, Gauge, DelayRow, Stamp } from '@doorfare/agent-orchestrator';
export type Pending = Readonly<{approval:string;operation:'create'|'lockLeg';score:number;verdict:string;
  lockedBefore:number;lockedAfter:number}>;
export type Turn = Readonly<{stop:string;text:string;label:'recorded'|'what-if';iterations:number;tools:readonly string[];
  pending:Pending|null;recovery?:RecoveryView|null;preference?:Readonly<{key:'transfer_buffer'|'walking_speed';value:string}>|null}>;
export type Outcome = Readonly<{status:'applied'|'replayed'|'rejected'|'declined';code:string}>;
export type Condition = Readonly<{kind:'luggage';label:'carried'}|{kind:'weather';label:'rain'|'heat'}|{kind:'late_night';enabled:true}>;

// Waking note (decision 0035): the API host sleeps when idle and takes up to a minute to wake.
// Any request still open after 4 s counts as slow; the shell shows a note while one is.
let slow = 0;
const watchers = new Set<(n:number) => void>();
export function onSlow(fn:(n:number) => void):() => void { watchers.add(fn); return () => { watchers.delete(fn); }; }
const tell = () => { for (const fn of watchers) fn(slow); };

async function post<T>(path:string, body:object):Promise<T> {
  let counted = false;
  const timer = setTimeout(() => { counted = true; slow++; tell(); },4000);
  try {
    const res = await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const data = await res.json() as T & {error?:string};
    if (!res.ok) throw new Error(data.error ?? 'request_failed');
    return data;
  } finally {
    clearTimeout(timer);
    if (counted) { slow--; tell(); }
  }
}

export type DoorRequest = Readonly<{originCity:string;destinationCity:string;home:string;board:string;date:string;departTime:string;
  reportMinutes:number;drop:string;arriveTime:string;arriveNextDay:boolean;destination:string;alightMinutes:number;busLabel:string;
  busFareRupees:number|null;lateMinutes:number;walk:'standard'|'slower'}>;
export type StopPoints = Readonly<{name:string;points:readonly (readonly [number,number])[]}>;
export type DoorProgress = Readonly<{stop:string;side:'origin'|'destination';behindMinutes:number;text:string;suggestLateMinutes:number|null}>;
export type City = Readonly<{key:string;name:string;attribution:string;licence:string;validFrom:string;validTo:string}>;
export type Preferences = Readonly<{transfer_buffer?:'standard'|'extra';walking_speed?:'standard'|'slower'}>;
export type MemoryState = Readonly<{source:'local'|'hindsight'|'off';consent:boolean;used:boolean;note:string;preferences:Preferences}>;
export type ClockReport = Readonly<{leg:string;event:'started'|'finished';time:string}>;
export const api = {
  goInfo:() => post<{now:{date:string;time:string};region:{name:string;attribution:string;licence:string}|null}>('/api/go/info',{}),
  goPlaces:(q:string) => post<{places:GoPlace[]}>('/api/go/places',{q}),
  go:(from:number,to:number,date:string,time:string,kind:GoKind) => post<{go:GoView}>('/api/go',{from,to,date,time,kind}),
  goLeg:(l:Extract<GoLeg,{kind:'ride'}>) => post<{panel:GoPanel}>('/api/go/leg',{fromStop:l.fromStop,toStop:l.toStop,mode:l.mode,date:l.depart.date,after:l.depart.display,number:l.number,agency:l.agency,ref:l.ref}),
  goLive:(legs:readonly LiveRef[],map:boolean) => post<{live:LiveView}>('/api/go/live',{legs,map}),
  goMap:(legs:readonly LiveRef[]) => post<{map:MapView}>('/api/go/map',{legs}),
  goRide:(metres:number,people:number,at:string,stop:number) => post<{ride:RidePanel}>('/api/go/ride',{metres,people,at,stop}),
  stopFile:(city:string,names:readonly string[]) => post<{stops:StopPoints[]}>('/api/stopfile',{city,names}),
  doorProgress:(r:DoorRequest,atStop:string) => post<{progress:DoorProgress}>('/api/door/progress',{...r,atStop}),
  memoryOwner:() => post<{owner:string}>('/api/memory/owner',{}),
  memory:(owner:string) => post<MemoryState>('/api/memory',{owner}),
  memoryConsent:(owner:string,on:boolean) => post<MemoryState>('/api/memory/consent',{owner,on}),
  memorySet:(owner:string,key:keyof Preferences,value:string) => post<MemoryState>('/api/memory/set',{owner,key,value}),
  memoryForget:(owner:string) => post<{deleted:boolean}>('/api/memory/forget',{owner}),
  door:(r:DoorRequest) => post<{door:DoorView;plannedAt:string}>('/api/door',r),
  doorAsk:(r:DoorRequest,question:string) => post<{door:DoorView;plannedAt:string;
    answer:{text:string;intent:string;source:'model'|'rules';lateMinutes:number}}>('/api/door/ask',{...r,question}),
  cities:() => post<{now:{date:string;time:string};memory:'local'|'hindsight'|'off';cities:City[]}>('/api/cities',{}),
  stops:(city:string,q:string) => post<{stops:{name:string;modes:string[]}[]}>('/api/trip/stops',{city,q}),
  trip:(city:string,from:string,to:string,date:string,time:string,laterMinutes:number) =>
    post<{trip:TripView}>('/api/trip',{city,from,to,date,time,laterMinutes}),
  open:(resume:string|null) => post<{id:string;provider:string;resumed:boolean;view:CanvasView}>('/api/session',resume ? {resume} : {}),
  view:(id:string) => post<{view:CanvasView}>('/api/view',{id}),
  say:(id:string,message:string,owner:string|null = null) => post<{turn:Turn;view:CanvasView}>('/api/say',owner ? {id,message,owner} : {id,message}),
  confirm:(id:string,approval:string) => post<{outcome:Outcome;view:CanvasView}>('/api/confirm',{id,approval}),
  decline:(id:string,approval:string) => post<{outcome:Outcome;view:CanvasView}>('/api/decline',{id,approval}),
  arrival:(id:string,time:string|null) => post<{turn:Pick<Turn,'stop'|'text'|'label'>;view:CanvasView}>('/api/arrival',{id,time}),
  book:(id:string,mode:'metro'|'intercity_bus'|'local_bus') => post<{turn:Turn;view:CanvasView}>('/api/book',{id,mode}),
  recover:(id:string,delayMinutes:number) => post<{recovery:RecoveryView;view:CanvasView}>('/api/recover',{id,delayMinutes}),
  recoverConfirm:(id:string,approval:string) => post<{outcome:Outcome;view:CanvasView}>('/api/recover/confirm',{id,approval}),
  progress:(id:string,clocks:readonly ClockReport[]) => post<{progress:ProgressView;view:CanvasView}>('/api/progress',{id,clocks}),
  activate:(id:string) => post<{outcome:Outcome;view:CanvasView}>('/api/activate',{id}),
  lab:(id:string,conditions:readonly Condition[],delayMinutes:number|null) => post<{view:CanvasView}>('/api/lab',{id,conditions,delayMinutes})
};

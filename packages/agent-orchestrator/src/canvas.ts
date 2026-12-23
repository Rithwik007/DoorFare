import { addSeconds, durationText, formatAmount, parseAmount, parseSeconds, parseService, renderService, replayView,
  sourceName } from '@doorfare/core';
import { saved } from './context.ts';
import type { ToolContext } from './context.ts';
import { freeze } from './inputs.ts';
import { callTool } from './index.ts';

// Read-only projection for the journey canvas. Every displayed time, duration and
// amount is produced here by core formatters from a tool result; the web client only
// lays the strings out. Raw integers are included only where a client needs a shape
// (bar lengths), never to print. Nothing here writes to the session.

type Basis = 'scheduled'|'published'|'observed'|'estimated'|'missing';
// `clock` is exact. `display` is minute-level and conservative: departures round down,
// arrivals round up (VALIDATION.md #3), both through core time arithmetic.
export type Stamp = Readonly<{clock:string;display:string;nextDay:boolean;basis:Basis|null;source:string|null;whatIf:boolean}>;
export type CanvasLeg = Readonly<{
  key:string; mode:'walk'|'metro'|'intercity_bus'|'local_bus'|'personal_lift'; service:string|null;
  from:string; to:string; depart:Stamp|null; arrive:Stamp|null;
  fare:Readonly<{text:string;basis:string|null;source:string|null;classification:string}>|null; locked:boolean;
}>;
export type DelayRow = Readonly<{
  delay:string; delaySeconds:number; kind:'holds'|'breaks'; slack:string; slackShort:string; slackSeconds:number;
  continuation:Readonly<{route:string;departure:string}>|null; continuationCode:string; gate:string|null; gateShort:string|null;
  gateDelay:string|null; gateDelayShort:string|null;
}>;
export type Gauge = Readonly<{
  status:string; allowance:string; slack:string; slackShort:string; slackSeconds:number; firstBreak:string|null; fragile:boolean; rows:readonly DelayRow[];
}>;
export type CanvasTransfer = Readonly<{key:string; label:string; original:Gauge|null; adjusted:Gauge|null}>;
export type CanvasView = Readonly<{
  banner:string; unknowns:readonly string[]; status:string; whatIf:boolean; revision:number; saved:boolean;
  arrival:Readonly<{planning:string|null;basis:string;source:string|null}>|null;
  legs:readonly CanvasLeg[]; transfers:readonly CanvasTransfer[];
  plan:Readonly<{ready:string|null;departure:string|null;service:string|null;gate:string|null;
    backup:Readonly<{service:string;departure:string}>|null}>;
  discrepancy:Readonly<{listing:string;timetable:string;difference:string;text:string}>|null;
  connectionText:string; comparison:string|null; journeyText:readonly string[];
  feasibility:Readonly<{score:number;verdict:string;run:number;passed:number;failed:number;unknown:number;
    checks:readonly Readonly<{constraint:string;status:string;severity:string;reason:string;legs:readonly string[]}>[]}>|null;
  fare:Readonly<{total:string|null;status:string;quality:string;unpriced:number}>;
  alternatives:readonly Readonly<{route:string;departure:string;gate:string}>[];
  conditions:readonly string[]; reportedDelaySeconds:number|null;
  // Set after a confirmed recovery (decision 0014): the saved local bus differs from the recorded one.
  recovered:Readonly<{service:string;departure:string;gate:string}>|null; active:boolean;
}>;

// Reviewed local display names for the pinned sample's places. Shown on this machine only;
// the disclosure filter keeps them away from any provider.
const placeNames:Readonly<Record<string,string>> = freeze({
  'place:street_next_galleria':'Next Galleria Mall, Punjagutta', 'place:pun1':'PUN1 metro',
  'place:mgb1':'MGB1 metro', 'place:mgbs_arm_a':'MGBS Arm A', 'place:kempegowda_drop':'Kempegowda drop-off',
  'place:kempegowda_bmtc':'Kempegowda bus stand', 'place:muneshwara_devasthana':'Muneshwara Devasthana',
  'place:christ_central_gate_1':'CHRIST Central Campus Gate 1'
});
const routes:Readonly<Record<string,string>> = freeze({intercity:'8207'});

type Wire = Readonly<{day:string;seconds:string}>;
// Core's renderService splits the service instant; the clock string is its fields, zero padded.
// (core-gaps: clockText is not exported; decision 0014 should export it.)
function clock(w:Wire, startDay:string, full = false) {
  const t = parseService({day:w.day,seconds:w.seconds});
  if (!t.ok) throw Error('instant');
  const r = renderService(t.value);
  if (!r.ok) throw Error('render');
  const {hour,minute,second} = r.value;
  const parts = full || second ? [hour,minute,second] : [hour,minute];
  return {clock:parts.map(n => String(n).padStart(2,'0')).join(':'), nextDay:r.value.day !== startDay};
}
function duration(raw:string) {
  const negative = raw.startsWith('-');
  const s = parseSeconds(negative ? raw.slice(1) : raw);
  if (!s.ok) throw Error('duration');
  return (negative ? 'short by ' : '')+durationText(s.value);
}
// Minute-level clock: 'down' floors, 'up' ceils to the next whole minute via core addSeconds.
function minuteClock(w:Wire, _startDay:string, way:'down'|'up') {
  const t = parseService({day:w.day,seconds:w.seconds});
  if (!t.ok) throw Error('instant');
  const r = renderService(t.value);
  if (!r.ok) throw Error('render');
  let value = t.value;
  if (way === 'up' && r.value.second) {
    const by = parseSeconds(String(60 - r.value.second));
    if (!by.ok) throw Error('round');
    value = addSeconds(value,by.value);
  }
  const m = renderService(value);
  if (!m.ok) throw Error('render');
  return [m.value.hour,m.value.minute].map(n => String(n).padStart(2,'0')).join(':');
}
// Whole minutes for people: spare time rounds down, lateness rounds up.
function wholeMinutes(raw:string, way:'down'|'up') {
  const negative = raw.startsWith('-');
  const n = parseSeconds(negative ? raw.slice(1) : raw);
  if (!n.ok) throw Error('duration');
  const total = Number(raw.replace('-',''));
  const whole = (negative ? way === 'down' : way === 'up') ? Math.ceil(total/60) : Math.floor(total/60);
  if (whole === 0) return negative ? 'short by under a minute' : total === 0 ? 'no time' : 'under a minute';
  const m = parseSeconds(String(whole*60));
  if (!m.ok) throw Error('duration');
  return (negative ? 'short by ' : '') + durationText(m.value);
}
const source = (key:string|null|undefined) => key ? sourceName(key) ?? 'unnamed source' : null;

// Core values serialise to the wire shape through their own toJSON.
const toWire = (v:unknown):Ev|null => v ? JSON.parse(JSON.stringify(v)) as Ev : null;
type Ev = Readonly<{value:Wire;evidence:Readonly<{basis:Basis;source:string}>}>;
function stamp(e:Ev|null|undefined, startDay:string, whatIf = false, way:'down'|'up' = 'down'):Stamp|null {
  if (!e) return null;
  return freeze({...clock(e.value,startDay),display:minuteClock(e.value,startDay,way),basis:e.evidence.basis,
    source:source(e.evidence.source),whatIf});
}

export type CanvasOptions = Readonly<{arrival:string|null;
  conditions?:readonly Readonly<Record<string,unknown>>[];
  // A traveller-reported delay before each transfer, in whole minutes (1-240). Preview only: nothing is written.
  reportedDelayMinutes?:number|null}>;
const standardOffsets = [1,300,900,1800] as const;

export function canvasView(ctx:ToolContext, options:CanvasOptions):CanvasView {
  const arrival = options.arrival;
  const conditions = options.conditions?.length ? {conditions:options.conditions} : {};
  const planned = callTool(ctx,'planJourney',{arrival});
  if (!planned.result.ok) throw Error('plan:'+planned.result.code);
  const c = planned.context, handle = planned.result.data.planHandle, d = planned.result.data;
  const run = <N extends 'explain'|'checkFeasibility'|'simulateDelays'|'listAlternatives'|'readItinerary'>(
    name:N, args:Record<string,unknown>) => callTool(c,name,{planHandle:handle,...args}).result;
  const explained = run('explain',{});
  const feas = run('checkFeasibility',conditions);
  const minutes = options.reportedDelayMinutes ?? null;
  if (minutes !== null && !(Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 240)) throw Error('reported_delay');
  const reported = minutes === null ? null : minutes*60;
  const offsets = reported === null || (standardOffsets as readonly number[]).includes(reported) ? [...standardOffsets]
    : [...standardOffsets,reported].sort((a,b) => a-b);
  const sims = run('simulateDelays',{fragilityThresholdSeconds:300,offsets,...conditions});
  const alts = run('listAlternatives',conditions);
  const itin = run('readItinerary',{});
  const replay = replayView(ctx.sample,arrival);
  if (!replay.ok) throw Error('replay');
  const view = replay.value;
  const journey = saved(c) ?? ctx.recording.journey;
  const startDay = String(journey.legs[0]?.departure?.value.day ?? ctx.sample.day);
  const whatIf = arrival !== null;
  const locked = new Set(itin.ok && itin.tool === 'readItinerary' ? itin.data.lockedLegIds : []);
  const fareRows = d.fare?.legs ?? [];
  const primary = d.primary, planning = d.arrival.planning;

  // A confirmed recovery replaced the local bus: name it from its own timetable row.
  const routeOf = (ref:string|undefined) => ctx.sample.onward.find(o => o.identity.reference === ref)?.route ?? null;
  const savedOnward = saved(c)?.legs.find(l => l.id === 'leg:onward');
  const recordedOnward = ctx.recording.journey.legs.find(l => l.id === 'leg:onward');
  const savedRef = savedOnward?.identity?.kind === 'incomplete' ? savedOnward.identity.reference : undefined;
  const recordedRef = recordedOnward?.identity?.kind === 'incomplete' ? recordedOnward.identity.reference : undefined;
  const endLeg = saved(c)?.legs.find(l => l.id === 'leg:walk_end');
  const recovered = savedOnward && savedRef !== recordedRef && savedOnward.departure && endLeg?.arrival
    ? freeze({service:routeOf(savedRef) ?? 'Local bus',departure:clock(toWire(savedOnward.departure)?.value ?? {day:'',seconds:'0'},startDay).clock,
      gate:clock(toWire(endLeg.arrival)?.value ?? {day:'',seconds:'0'},startDay).clock}) : null;

  const legs = journey.legs.map((leg,i):CanvasLeg => {
    const key = String.fromCharCode(97+i);
    const later = whatIf && ['leg:walk_transfer','leg:onward','leg:walk_end'].includes(leg.id);
    let depart = stamp(toWire(leg.departure),startDay), arrive = stamp(toWire(leg.arrival),startDay,false,'up');
    let service:string|null = leg.mode === 'walk' ? null : routes[leg.id.slice(4)] ?? null;
    if (leg.id === 'leg:intercity' && whatIf) arrive = stamp(planning,startDay,true,'up');
    if (later) {
      if (leg.id === 'leg:walk_transfer') { depart = stamp(planning,startDay,true); arrive = null; }
      if (leg.id === 'leg:onward') { depart = stamp(primary?.departure,startDay,true); arrive = null; }
      if (leg.id === 'leg:walk_end') { depart = null; arrive = stamp(primary?.gate,startDay,true,'up'); }
    }
    if (leg.id === 'leg:onward') service = recovered && !whatIf ? recovered.service : primary?.route ?? null;
    const f = fareRows.find(r => r.legId === leg.id);
    let fare:CanvasLeg['fare'] = null;
    if (f && f.amount) {
      const amount = parseAmount(f.amount);
      if (!amount.ok) throw Error('amount');
      fare = freeze({text:formatAmount(amount.value),basis:f.basis,source:f.source,classification:f.classification});
    } else if (f && f.classification === 'unpriced') fare = freeze({text:'Unknown',basis:null,source:null,classification:'unpriced'});
    return freeze({key,mode:leg.mode,service,from:placeNames[leg.from] ?? 'Unnamed place',to:placeNames[leg.to] ?? 'Unnamed place',
      depart,arrive,fare,locked:locked.has(leg.id)});
  });

  const gauge = (g:{status:string;allowanceSeconds:string;slackSeconds:string|null;firstBreakSeconds:string|null;fragile:boolean;
    results:readonly {delaySeconds:number;slackSeconds:string|null;kind:'holds'|'breaks';code:string;
      continuation:{route:string;departure:{day:string;seconds:string}}|null;gateArrival:{day:string;seconds:string}|null;
      gateDelaySeconds:string|null}[]}|null):Gauge|null => g && freeze({
    status:g.status, allowance:duration(g.allowanceSeconds), slack:g.slackSeconds === null ? 'Unknown' : duration(g.slackSeconds),
    slackShort:g.slackSeconds === null ? 'Unknown' : wholeMinutes(g.slackSeconds,'down'), slackSeconds:g.slackSeconds === null ? 0 : Number(g.slackSeconds),
    firstBreak:g.firstBreakSeconds === null ? null : duration(g.firstBreakSeconds), fragile:g.fragile,
    rows:g.results.map(r => freeze({delay:duration(String(r.delaySeconds)),delaySeconds:r.delaySeconds,kind:r.kind,
      slack:r.slackSeconds === null ? 'Unknown' : duration(r.slackSeconds),
      slackShort:r.slackSeconds === null ? 'Unknown' : wholeMinutes(r.slackSeconds,'down'),slackSeconds:r.slackSeconds === null ? 0 : Number(r.slackSeconds),continuationCode:r.code,
      continuation:r.continuation && {route:r.continuation.route,departure:clock(r.continuation.departure,startDay).clock},
      gate:r.gateArrival ? clock(r.gateArrival,startDay,true).clock : null,
      gateShort:r.gateArrival ? minuteClock(r.gateArrival,startDay,'up') : null,
      gateDelay:r.gateDelaySeconds === null ? null : duration(r.gateDelaySeconds),
      gateDelayShort:r.gateDelaySeconds === null ? null : wholeMinutes(r.gateDelaySeconds,'up')}))
  });
  const transferNames:Readonly<Record<string,string>> = {'leg:metro>leg:intercity':'Metro to intercity bus',
    'leg:intercity>leg:onward':'Intercity bus to local bus'};
  const transfers = sims.ok && sims.tool === 'simulateDelays' ? sims.data.map((t,i) => freeze({
    key:'transfer_'+String.fromCharCode(97+i), label:transferNames[t.transferId] ?? 'Transfer',
    original:gauge(t.original), adjusted:gauge(t.adjusted)})) : [];

  const sources = explained.ok && explained.tool === 'explain' ? explained.data.sources : null;
  const gap = sources?.facts.disagreement;
  const discrepancy = gap && sources ? freeze({listing:clock(gap.earlier.value,startDay).clock,
    timetable:clock(gap.later.value,startDay).clock,difference:duration(gap.difference.value),text:sources.text}) : null;
  const feasibility = feas.ok && feas.tool === 'checkFeasibility' ? freeze({score:feas.data.score,verdict:feas.data.verdict,
    ...feas.data.counts,checks:feas.data.checks.map(ch => freeze({constraint:ch.constraint,status:ch.status,severity:ch.severity,
      reason:ch.reason,legs:ch.legIds.map(id => journey.legs.find(l => l.id === id)?.mode.replaceAll('_',' ') ?? 'leg')}))}) : null;
  const alternatives = alts.ok && alts.tool === 'listAlternatives' ? alts.data.alternatives.slice(0,5).map(a => freeze({
    route:a.route,departure:clock(a.departure,startDay).clock,gate:clock(a.gateArrival,startDay,true).clock})) : [];
  const total = d.fare && d.fare.indicativeTotalPaise !== null ? parseAmount({kind:'exact',paise:d.fare.indicativeTotalPaise}) : null;
  const row = view.rows[whatIf ? 1 : 0];
  return freeze({
    banner:view.label, unknowns:view.unknown, status:d.status, whatIf, saved:saved(c) !== null,
    revision:itin.ok && itin.tool === 'readItinerary' ? itin.data.revision : 0,
    arrival:planning && row ? freeze({planning:row.arrival,basis:row.arrivalBasis,source:row.arrivalSource}) : null,
    legs, transfers,
    plan:freeze({ready:row?.ready ?? null,departure:row?.departure ?? null,service:row?.recommendedService ?? null,
      gate:row?.estimatedGateArrival ?? null,
      backup:row && row.backupService && row.backupDeparture ? freeze({service:row.backupService,departure:row.backupDeparture}) : null}),
    discrepancy, connectionText:explained.ok && explained.tool === 'explain' ? explained.data.connection.text : '',
    comparison:whatIf ? view.comparison : null, journeyText:view.journey, feasibility,
    fare:freeze({total:total && total.ok ? formatAmount(total.value) : null,status:d.fare?.status ?? 'nothing_priced',
      quality:d.fare?.evidenceQuality ?? 'indicative_only',unpriced:d.fare?.unpricedCount ?? 0}),
    alternatives, conditions:(options.conditions ?? []).map(x => String(x.kind)), reportedDelaySeconds:reported,
    recovered, active:saved(c)?.plan === 'active'
  });
}

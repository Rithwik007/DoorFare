import { z } from 'zod';
import { explainPlan, plan } from '@doorfare/core';
import type { Candidate } from '@doorfare/core';
import { fareLedger, listContinuations, simulateDelays } from '@doorfare/reality-checker';
import {
  proposalId, remember, retainDraft, revision, saved
} from './context.ts';
import type { ToolContext } from './context.ts';
import { freeze, inputSchemas, isTool, pending, planHandle, sets } from './inputs.ts';
import type { ToolName } from './inputs.ts';
import { outputSchemas } from './outputs.ts';
import { locked, previewDraft, screen, wire } from './preview.ts';

export { createContext, discardDraft, withSession } from './context.ts';
export type { ToolContext } from './context.ts';
export { coreSets } from './core-sets.ts';
export { catalogue, inputSchemas, pending, sets } from './inputs.ts';
export type { Args, ToolName } from './inputs.ts';
export { outputSchemas } from './outputs.ts';

export const failureCodes = Object.freeze([
  'invalid_input','unknown_handle','malformed_handle','wrong_owner','unsupported_request',
  'scenario_not_committable','stale_revision','not_available_yet','host_only','internal_invariant'
] as const);
// Keep the schema and the name together so TypeScript narrows every handler's arguments.
function tagged<N extends ToolName>(name:N) {
  return z.strictObject({name:z.literal(name),args:inputSchemas[name]});
}
const request = z.discriminatedUnion('name',[
  tagged('planJourney'),tagged('checkFeasibility'),tagged('explain'),tagged('readItinerary'),
  tagged('simulateDelays'),tagged('listAlternatives'),tagged('createJourney'),tagged('lockLeg')
]);
const failure = z.strictObject({
  ok:z.literal(false),tool:z.union([z.enum(inputSchemasToNames()),z.enum(pending),z.literal('unknown')]),
  code:z.enum(failureCodes),field:z.string().regex(/^[a-zA-Z_]+$/)
});
function inputSchemasToNames() {
  return Object.keys(inputSchemas).filter(isTool);
}
type Failure = z.output<typeof failure>;
const reasons = z.array(z.union([
  sets.explanation,sets.reason,sets.verdict,sets.kind,sets.continuation,
  z.enum(['draft_ready','itinerary_present','itinerary_absent'])
])).min(1);
export type ToolResult<N extends ToolName> = Failure | { [K in N]: Readonly<{
  ok:true;tool:K;data:z.output<(typeof outputSchemas)[K]>;reasonCodes:z.output<typeof reasons>;
}> }[N];

function option(item:Candidate|null) {
  return item && {route:item.route,departure:item.departure,gate:item.gate};
}
function unavailable(input:unknown) {
  return typeof input === 'object' && input !== null && Object.keys(input).some(key =>
    /^(corridor|origin|destination|date|day|mode|coordinates?|lat|lng|lon|latitude|longitude|seats?|seatAvailability|seat_availability|bookings?|book|liveFare|availability|provider|facts?|from|to|destinationDate|travelDate|seatCount|seatsAvailable|transportMode)$/i.test(key));
}

// The host retains the new context locally. Only result is a tool response.
export function callTool<N extends ToolName>(ctx:ToolContext, name:N, input:unknown):
  Readonly<{context:ToolContext;result:ToolResult<N>}>;
export function callTool(ctx:ToolContext, name:unknown, input:unknown):
  Readonly<{context:ToolContext;result:ToolResult<ToolName>}>;
export function callTool(ctx:ToolContext, name:unknown, input:unknown): Readonly<{
  context:ToolContext;result:Failure|Readonly<{ok:true;tool:ToolName;
    data:z.output<(typeof outputSchemas)[ToolName]>;reasonCodes:z.output<typeof reasons>}>
}> {
  const tool = isTool(name) ? name : pending.find(n => n === name) ?? 'unknown';
  function fail(code:Failure['code'],field:string) {
    return Object.freeze({context:ctx,result:freeze(failure.parse({ok:false,tool,code,field}))});
  }
  if (!isTool(tool)) return fail(tool === 'unknown' ? 'unsupported_request' : 'host_only','tool');
  const active = tool;
  function success(data:unknown, codes:readonly string[], context = ctx) {
    const schema = z.strictObject({ok:z.literal(true),tool:z.literal(active),data:outputSchemas[active],reasonCodes:reasons});
    const parsed = schema.safeParse({ok:true,tool:active,data:wire(data),reasonCodes:[...new Set(codes)]});
    if (!parsed.success) return fail('internal_invariant','output');
    return Object.freeze({context,result:freeze(parsed.data)});
  }
  try {
    if (unavailable(input)) return fail('unsupported_request','request');
    if (active !== 'planJourney' && input && typeof input === 'object' && 'planHandle' in input
        && !planHandle.safeParse(input.planHandle).success) return fail('malformed_handle','planHandle');
    const parsed = request.safeParse({name:active,args:input});
    if (!parsed.success) return fail('invalid_input','input');
    const { name:op, args } = parsed.data;
    const current = saved(ctx);
    const journey = current ?? ctx.recording.journey;
    if (op === 'planJourney') {
      const planned = plan(ctx.sample,args.arrival);
      if (!planned.ok) return fail('invalid_input','arrival');
      const view = planned.value;
      const {context,planHandle:handle} = remember(ctx,args.arrival,view);
      const ledger = fareLedger(ctx.recording.journey,ctx.recording.fares);
      if (!ledger.ok) return fail('internal_invariant','fare');
      const explanation = explainPlan(ctx.sample,view);
      return success({planHandle:handle,status:view.status,leaveBy:view.first.leaveBy,arrival:view.arrival,ready:view.ready,
        earliest:option(view.earliest),primary:option(view.primary),backup:option(view.backup),
        fare:view.primary ? ledger.value : null},[explanation.sources.code,explanation.connection.code],context);
    }

    if (!args.planHandle.startsWith('p_'+ctx.ownerTag+'_')) return fail('wrong_owner','planHandle');
    const entry = ctx.plans.find(p => p.handle === args.planHandle);
    if (!entry) return fail('unknown_handle','planHandle');
    if (entry.revision !== revision(ctx)) return fail('stale_revision','planHandle');
    const {arrival,view} = entry;
    switch (op) {
      case 'explain': {
        const data = explainPlan(ctx.sample,view,arrival === null ? undefined : ctx.baseline);
        return success(data,Object.values(data).flatMap(e => e ? [e.code] : []));
      }
      case 'checkFeasibility': {
        const result = screen(ctx,journey,view,arrival,args);
        return result ? success(result,[result.verdict,...result.checks.map(c => c.reason)])
          : fail('invalid_input','constraints');
      }
      case 'simulateDelays': {
        const result = simulateDelays(journey,ctx.sample,{edit:arrival,
          fragilityThresholdSeconds:args.fragilityThresholdSeconds,
          ...(args.conditions ? {conditions:args.conditions} : {}),...(args.offsets ? {offsets:args.offsets} : {})});
        if (!result.ok) return fail('invalid_input','simulation');
        const codes = result.value.flatMap(t => [t.original,t.adjusted].flatMap(s =>
          s?.results.flatMap(r => [r.kind,r.code]) ?? []));
        return success(result.value,codes);
      }
      case 'listAlternatives': {
        const result = listContinuations(journey,ctx.sample,{edit:arrival,
          ...(args.conditions ? {conditions:args.conditions} : {})});
        return result.ok ? success(result.value,[result.value.code]) : fail('invalid_input','conditions');
      }
      case 'readItinerary': {
        const ledger = current && fareLedger(current,ctx.recording.fares);
        if (ledger && !ledger.ok) return fail('internal_invariant','fare');
        return success({revision:revision(ctx),journey:current,lockedLegIds:locked(current),fare:ledger?.value ?? null},
          [current ? 'itinerary_present' : 'itinerary_absent']);
      }
      case 'createJourney':
      case 'lockLeg': {
        if (arrival !== null) return fail('scenario_not_committable','planHandle');
        if (args.expectedRevision !== entry.revision || (active === 'createJourney') !== (current === null))
          return fail('stale_revision','expectedRevision');
        const proposed = previewDraft(ctx,args);
        if (!proposed.ok) return fail('invalid_input',proposed.field);
        const {command,preview} = proposed;
        const checked = outputSchemas[op].safeParse({
          draftHandle:proposalId(ctx,command),baseRevision:entry.revision,command,preview
        });
        if (!checked.success) return fail('internal_invariant','draft');
        return success(checked.data,['draft_ready',preview.screening.verdict],retainDraft(ctx,freeze(checked.data)));
      }
      default: return fail('internal_invariant','tool');
    }
  } catch {
    return fail('internal_invariant','tool');
  }
}

import { register, original } from './ledger.ts';
import type { Ledger } from './ledger.ts';
export { registry, makeAlias, resolveAlias } from './ledger.ts';
export type { Fact, Ledger } from './ledger.ts';
export { renderReply, replyCodes } from './reply.ts';
export { buildPayload, disclosureCodes } from './disclosure.ts';

// One local call. A plan always gets its own checked explanation before the
// ledger advances. Failed calls cannot partially update the previous ledger.
export function recordTool(last:Ledger|null,ctx:ToolContext,turn:number,name:ToolName,args:unknown) {
  const reject=(code:string)=>Object.freeze({ok:false as const,code});
  try {
    if (!Number.isSafeInteger(turn) || turn<1 || (last && (original(last)!==last || last.turn>turn ||
      last.scope!==ctx.scope))) return reject('invalid_scope');
    const ref=args && typeof args==='object' && 'planHandle' in args ? args.planHandle : null;
    if (name!=='planJourney' && (!last || last.planHandle!==ref || last.revision!==revision(ctx)))
      return reject('stale_revision');
    const {context,result}=callTool(ctx,name,args);
    if (!result.ok) return reject(result.code);
    const adjusted=!!(args && typeof args==='object' && 'conditions' in args &&
      Array.isArray(args.conditions) && args.conditions.length);
    if (result.tool==='planJourney') {
      const planHandle=result.data.planHandle;
      const why=callTool(context,'explain',{planHandle}).result;
      if (!why.ok) return reject(why.code);
      const ledger=register(last,context,turn,planHandle,result,false,why);
      return Object.freeze({ok:true as const,context,ledger});
    }
    if (!last) return reject('invalid_scope');
    const ledger=register(last,context,turn,last.planHandle,result,adjusted);
    return Object.freeze({ok:true as const,context,ledger});
  } catch {
    return reject('internal_invariant');
  }
}

export { start, say, confirm, decline, resume, stopPrefixes } from './conversation.ts';
export { acceptRecovery, activateTrip, checkProgress, previewRecovery, reportsFromClock } from './recovery.ts';
export type { ProgressView, RecoveryOption, RecoveryView } from './recovery.ts';
export { memoryRepository, openSqliteRepository, StoreFailure, validStream } from '@doorfare/storage';
export type { Entry, Repository } from '@doorfare/storage';
export type { Conversation, Pending, TurnResult, TurnRecord, Outcome } from './conversation.ts';
export { scriptedProvider, proposalSchema } from './provider.ts';
export type { Payload, Provider, Proposal, ScriptStep } from './provider.ts';
export { localRules } from './rules.ts';
export { canvasView } from './canvas.ts';
export type { CanvasView, CanvasLeg, CanvasTransfer, CanvasOptions, Gauge, DelayRow, Stamp } from './canvas.ts';
export { replyVocabulary } from './reply.ts';
// Hosts load the pinned sample through the orchestrator so apps never import core.
export { parseSample } from '@doorfare/core';
export { planTrip, tripStopChoices, tripStops, walkScales } from './trip.ts';
export type { WalkPace } from './trip.ts';
export { createMemory, emptyMemoryPort, localMemoryPort, localRegistry, preferenceValues, readRecall, validOwner, validPreference } from './memory.ts';
export type { Memory, MemoryError, MemoryItem, MemoryPort, MemoryState, OwnerRecord, OwnerRegistry, PreferenceKey, Preferences } from './memory.ts';
export type { TripError, TripLeg, TripOption, TripTime, TripView } from './trip.ts';
export type { LatLon, PlaceChoice, Timetable } from '@doorfare/timetable';
export { decodeTimetable, encodeGeometry, findPlaces, geometryHead, readGeometryIndex } from '@doorfare/timetable';
export { autoPaise, panelFor, planGo, ridePanel, trackedNetworks } from './go.ts';
export { feedLimit, liveView, networkOf, signalLimit } from './live.ts';
export { mapView } from './map.ts';
export type { MapLeg, MapSource, MapView } from './map.ts';
export { serviceMidnight } from './service-day.ts';
export type { Feed as LiveFeedView, LiveLeg, LiveState, LiveView } from './live.ts';
export type { GoError, GoKind, GoLeg, GoLink, GoOption, GoPanel, GoPlace, GoTime, GoView, LiveRef, RidePanel } from './go.ts';
export { compile as compileTimetable, compileFeeds as compileTimetables } from '@doorfare/timetable';
export { planDoorToDoor } from './door.ts';
export type { DoorError, DoorInput, DoorView } from './door.ts';
export type { TripFare } from './trip.ts';
export { answerDoor, doorIntentGuide, doorIntentSchema, readDoorIntent, safeToSend } from './door-ask.ts';
export type { DoorIntent } from './door-ask.ts';

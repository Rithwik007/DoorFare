import { createHash } from 'node:crypto';
import { assembleSample, newSession, parseJourneyId, plan } from '@doorfare/core';
import type { JourneyId, PlanResult, Sample, Session } from '@doorfare/core';
import type { z } from 'zod';
import type { outputSchemas } from './outputs.ts';

type Host = Readonly<{ owner:string; sessionId:string; journeyId:string; session?:Session }>;
type Draft = z.output<typeof outputSchemas.createJourney | typeof outputSchemas.lockLeg>;
type Entry = Readonly<{
  handle:string; revision:number; arrival:string | null; view:PlanResult;
}>;
type Recording = Extract<ReturnType<typeof assembleSample>,{ok:true}>['value'];
export type ToolContext = Readonly<{
  sample:Sample; recording:Recording; baseline:PlanResult; session:Session; journeyId:JourneyId;
  ownerTag:string; scope:string; containsHostKey:(text:string)=>boolean; counter:number; plans:readonly Entry[]; draft:Draft | null;
}>;

function hash(value:unknown) {
  // Zod may reorder fields. Sort objects recursively, preserving leg and array order.
  const encoded = JSON.stringify(value, (_key, item:unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) : item);
  return createHash('sha256').update(encoded).digest('hex');
}

// The trusted host supplies a distinct key for each logical session, including fresh empty sessions.
export function createContext(sample:Sample, host:Host): ToolContext {
  const id = parseJourneyId(host.journeyId);
  if (!id.ok || !host.owner || !host.sessionId) throw new TypeError('invalid_host');
  // Assemble the recorded template once in core's isolated session, never in the host session.
  const recording = assembleSample(sample,id.value,'request:template');
  const baseline = plan(sample);
  if (!recording.ok || !baseline.ok) throw new TypeError('invalid_sample');
  const ownerTag = hash(host.owner).slice(0,32);
  const keys=[host.owner,host.sessionId].map(s=>s.normalize('NFKC').toLowerCase());
  const containsHostKey=Object.freeze((text:string)=>keys.some(key=>text.includes(key)));
  return Object.freeze({
    sample,recording:recording.value,baseline:baseline.value,session:host.session ?? newSession(),
    journeyId:id.value,ownerTag,containsHostKey,scope:hash([ownerTag,host.sessionId,id.value,sample]),
    plans:Object.freeze([]),draft:null,counter:0
  });
}

// Host operations only. A revision change makes old references stale without silently replacing a draft.
export function withSession(ctx:ToolContext, session:Session): ToolContext {
  return Object.freeze({...ctx,session});
}
export function discardDraft(ctx:ToolContext): ToolContext {
  return Object.freeze({...ctx,draft:null});
}
export function saved(ctx:ToolContext) {
  return ctx.session.journeys.find(j => j.id === ctx.journeyId) ?? null;
}
export function revision(ctx:ToolContext) {
  return saved(ctx)?.revision ?? 0;
}
function handle(ctx:ToolContext, kind:'p'|'d', content:unknown) {
  const value = hash([ctx.scope,kind,ctx.counter+1,revision(ctx),content]);
  return kind + '_' + ctx.ownerTag + '_' + value;
}

export function remember(ctx:ToolContext, arrival:string|null, view:PlanResult) {
  const existing = ctx.plans.find(p => p.arrival === arrival && p.revision === revision(ctx));
  if (existing) return {context:ctx,planHandle:existing.handle};
  const planHandle = handle(ctx,'p',arrival);
  const entry = Object.freeze({handle:planHandle,revision:revision(ctx),arrival,view});
  const plans = Object.freeze([...ctx.plans,entry]);
  return {context:Object.freeze({...ctx,counter:ctx.counter+1,plans}), planHandle};
}
export function proposalId(ctx:ToolContext, command:unknown) {
  return ctx.draft && hash(ctx.draft.command) === hash(command) ? ctx.draft.draftHandle : handle(ctx,'d',command);
}
export function retainDraft(ctx:ToolContext, draft:Draft): ToolContext {
  if (draft.draftHandle === ctx.draft?.draftHandle) return ctx;
  return Object.freeze({...ctx,counter:ctx.counter+1,draft});
}

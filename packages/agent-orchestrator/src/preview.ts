import { parseJourney, parseService } from '@doorfare/core';
import type { Journey, PlanResult, ServiceInstant } from '@doorfare/core';
import { screenCandidates, transferRecords } from '@doorfare/reality-checker';
import { saved } from './context.ts';
import type { ToolContext } from './context.ts';
import type { Args } from './inputs.ts';

export function wire(value:unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

export function locked(journey:Journey|null) {
  return journey?.legs.filter(l => l.lock).map(l => l.id) ?? [];
}

type Checks = Omit<Args<'checkFeasibility'>,'planHandle'>;
export function screen(ctx:ToolContext, journey:Journey, view:PlanResult, arrival:string|null, args:Checks = {}) {
  const options = args.constraints ?? {};
  const {deadline,terminalCutoff,...limits} = options;
  const cutoff = terminalCutoff && parseService(terminalCutoff);
  const end = deadline && parseService(deadline);
  if ((cutoff && !cutoff.ok) || (end && !end.ok)) return null;
  const acks = args.acknowledgements ?? [];
  if (acks.some(a => a.journeyId !== journey.id)) return null;
  const checks = transferRecords(journey,ctx.sample,arrival);
  if (!checks.ok) return null;
  const input = {id:'current',journey,view,transfers:checks.value,fares:ctx.recording.fares,
    acknowledgements:acks.map(a => ({journeyId:journey.id,checkId:a.checkId}))};
  const policy: {deadline?:ServiceInstant; terminalCutoff?:ServiceInstant; maxChanges?:number;
    budgetCapPaise?:number; maxSingleWalkSeconds?:number} = {};
  if (end) policy.deadline = end.value;
  if (cutoff) policy.terminalCutoff = cutoff.value;
  if (limits.budgetCapPaise !== undefined) policy.budgetCapPaise = limits.budgetCapPaise;
  if (limits.maxChanges !== undefined) policy.maxChanges = limits.maxChanges;
  if (limits.maxSingleWalkSeconds !== undefined) policy.maxSingleWalkSeconds = limits.maxSingleWalkSeconds;
  const screened = screenCandidates([input],{...policy,conditions:args.conditions ?? [],lockBaseline:journey});
  if (!screened.ok) return null;
  const result = screened.value[0];
  if (result?.checks.some(c => ['duplicate_condition','out_of_range','lowers_allowance','unsupported_condition']
    .includes(c.reason))) return null;
  return result;
}

type DraftArgs = Args<'createJourney'> | Args<'lockLeg'>;
function error(field:string) {
  return {ok:false,field} as const;
}

// Build detached wire records for core validation. A preview never issues a command or creates a receipt.
export function previewDraft(ctx:ToolContext, args:DraftArgs) {
  const {journeyId} = ctx;
  const {requestId,expectedRevision} = args;
  const current = saved(ctx);
  if (ctx.session.receipts.some(r => r.journeyId === journeyId && r.requestId === requestId))
    return error('requestId');
  const common = {journeyId,requestId,expectedRevision};
  const initial = ctx.recording.journey;
  const changes = [];
  let proposal = initial;
  let command;
  if ('legId' in args) {
    const {legId,reservation} = args;
    const leg = current?.legs.find(l => l.id === legId);
    if (!current || !leg) return error('leg_not_found');
    if (leg.lock) return error('already_locked');
    if (!leg.identity) return error('lock_transit');
    if (!leg.departure) return error('lock_departure');
    const identity = leg.identity.kind === 'incomplete' ? leg.identity.reference : leg.identity;
    const lock = {identity,departure:leg.departure.value,provider:leg.provider,from:leg.from,to:leg.to};
    const legs = current.legs.map(l => l === leg ? {...leg,reservation,lock} : l);
    const checked = parseJourney(wire({...current,revision:current.revision+1,legs}));
    if (!checked.ok) return error('reservation');
    proposal = checked.value;
    command = {...common,op:'lockLeg',legId,reservation};
    changes.push(legId);
  } else {
    command = {...common,op:'create',legs:initial.legs};
    changes.push(...initial.legs.map(l => l.id));
  }
  const screening = screen(ctx,proposal,ctx.baseline,null);
  if (!screening) return error('journey');
  const preview = {changedLegIds:changes,lockedBefore:locked(current),lockedAfter:locked(proposal),screening};
  return {ok:true,command:wire(command),preview} as const;
}

import { createHash } from 'node:crypto';
import { clockText, durationText, formatAmount, parseAmount, parseSeconds, parseService, previewReplacements } from '@doorfare/core';
import { progressStatus, proposeRecovery } from '@doorfare/reality-checker';
import type { ProgressReport, RecoveryProposal } from '@doorfare/reality-checker';
import { record } from '@doorfare/storage';
import { discardDraft, revision, saved, withSession } from './context.ts';
import { refreshLedger } from './conversation.ts';
import type { Conversation, Outcome } from './conversation.ts';
import { freeze } from './inputs.ts';

// Disruption recovery and activation (Tasks 19, 20, 20a and 20b; decision 0014).
//
// The traveller reports a late bus in whole minutes. The checker proposes up to three ranked
// replacement sets for the unlocked legs after the booked bus; core previews each with zero
// writes. Nothing changes until the traveller confirms one option; that confirmation is bound to
// the base revision and the exact proposal content, used once, and replayed if retried. Every
// time, duration and fare shown here is formatted by core from checker values.

export type RecoveryOption = Readonly<{
  rank:number; approval:string; route:string; departure:string; gate:string; later:string; fare:string;
}>;
export type RecoveryView = Readonly<{
  code:'no_change_needed'|'proposals'|'no_continuation'|'locked_at_risk'|'nothing_saved';
  delay:string; readyAt:string|null; slack:string|null; options:readonly RecoveryOption[]; text:string;
}>;
type Held = Readonly<{approval:string; baseRevision:number; content:string; delayMinutes:number; command:unknown}>;
export type RecoveryPending = Readonly<{held:readonly Held[]; view:RecoveryView}>;

const hash = (v:unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const words = (s:string) => { const p = parseSeconds(s.replace(/^-/,'')); return p.ok ? durationText(p.value) : 'unknown'; };

function view(conv:Conversation, code:RecoveryView['code'], delayMinutes:number, extra:Partial<RecoveryView> = {}):RecoveryView {
  return freeze({code,delay:words(String(delayMinutes*60)),readyAt:null,slack:null,options:[],text:'',...extra});
}

export function previewRecovery(conv:Conversation, delayMinutes:number):
  Readonly<{ok:true;conversation:Conversation;view:RecoveryView}|{ok:false;code:'invalid_delay'|'journey_mismatch'|'invalid_sample'}> {
  if (!Number.isSafeInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > 360) return {ok:false,code:'invalid_delay'};
  const journey = saved(conv.ctx);
  const clear = freeze({...conv,recovery:null});
  if (!journey) return {ok:true,conversation:clear,view:view(conv,'nothing_saved',delayMinutes,
    {text:'Save the journey first. A replan only ever changes a saved plan, and only after you confirm.'})};
  const r = proposeRecovery(journey,conv.ctx.sample,{delaySeconds:delayMinutes*60});
  if (!r.ok) return {ok:false,code:r.error};
  const day = conv.ctx.sample.dropDay;
  const at = (w:{day:string;seconds:string}) => { const t = parseService(w); return t.ok ? clockText(t.value,day) : 'unknown'; };
  const v = r.value;
  if (v.code === 'no_change_needed') return {ok:true,conversation:clear,view:view(conv,v.code,delayMinutes,{readyAt:at(v.arrival),
    slack:words(v.slackSeconds),text:'The bus can be '+words(String(delayMinutes*60))+' late and you still make your local bus, with '+
      words(v.slackSeconds)+' to spare. No change needed.'})};
  if (v.code === 'locked_at_risk') return {ok:true,conversation:clear,view:view(conv,v.code,delayMinutes,{readyAt:at(v.arrival),
    text:'You marked the next leg as booked, so DoorFare will not move it. At this delay it is at risk: check with the operator.'})};
  if (v.code === 'no_continuation') return {ok:true,conversation:clear,view:view(conv,v.code,delayMinutes,{readyAt:at(v.arrival),
    text:'No local bus in the recorded timetable after you arrive. Nothing was changed.'})};

  const base = revision(conv.ctx);
  const held:Held[] = [];
  const options:RecoveryOption[] = [];
  for (const p of v.proposals) {
    const content = hash([conv.ctx.scope,base,delayMinutes,p.replacements]);
    const command = freeze({op:'replaceLegs',journeyId:conv.ctx.journeyId,requestId:'request:recover_'+content.slice(0,24),
      expectedRevision:base,replacements:p.replacements});
    // Core previews the exact set with zero writes; anything it would refuse is not offered.
    const checked = previewReplacements(conv.ctx.session,{journeyId:conv.ctx.journeyId,replacements:p.replacements});
    if (!checked.ok) continue;
    const approval = hash(['recovery',content,conv.turn]);
    const fare = parseAmount({kind:'exact',paise:p.farePaise});
    held.push(freeze({approval,baseRevision:base,content,delayMinutes,command}));
    options.push(freeze({rank:p.rank,approval,route:p.route,departure:at(p.departure),gate:at(p.gate),
      later:words(p.gateDelaySeconds),fare:fare.ok ? formatAmount(fare.value) : 'Unknown'}));
  }
  const first = options[0];
  const shown = view(conv,'proposals',delayMinutes,{readyAt:at(v.arrival),
    options,text:first ? 'Your local bus will have gone. Best option: '+first.route+' at '+first.departure+', at the gate by '+first.gate+
      ' ('+first.later+' later). Your booked bus stays exactly as it is. Nothing changes until you confirm.' : 'No option passed the checks. Nothing was changed.'});
  return {ok:true,conversation:freeze({...conv,recovery:freeze({held,view:shown})}),view:shown};
}

function done(conv:Conversation, outcome:Outcome, patch:Partial<Conversation>) {
  return freeze({conversation:freeze({...conv,...patch}),outcome:freeze(outcome)});
}

// Only a traveller control calls this. The proposal is recomputed and must match byte for byte.
export function acceptRecovery(conv:Conversation, approval:string) {
  const used = conv.used.find(u => u.approval === approval);
  if (used) {
    const again = record(conv.ctx.session,used.command,approval,conv.history.length+1);
    const same = again.ok && again.response.replay;
    return done(conv,{status:same ? 'replayed' : 'rejected',code:same ? 'replayed' : 'internal_invariant'},
      again.ok ? {history:[...conv.history,again.entry]} : {});
  }
  const held = conv.recovery?.held.find(h => h.approval === approval);
  if (!held) return done(conv,{status:'rejected',code:'no_pending_approval'},{});
  const journey = saved(conv.ctx);
  const fresh = journey && revision(conv.ctx) === held.baseRevision
    ? proposeRecovery(journey,conv.ctx.sample,{delaySeconds:held.delayMinutes*60}) : null;
  const again = fresh?.ok && fresh.value.code === 'proposals'
    ? fresh.value.proposals.find((p:RecoveryProposal) => hash([conv.ctx.scope,held.baseRevision,held.delayMinutes,p.replacements]) === held.content) : undefined;
  if (!again) return done(conv,{status:'rejected',code:'stale_confirmation'},{recovery:null});
  const sent = record(conv.ctx.session,held.command,approval,conv.history.length+1);
  if (!sent.ok) return done(conv,{status:'rejected',code:'internal_invariant'},{recovery:null});
  const ctx = discardDraft(withSession(conv.ctx,sent.session));
  const patch = {ctx,recovery:null,used:[...conv.used,freeze({approval,command:held.command})],history:[...conv.history,sent.entry]};
  if (sent.response.outcome === 'rejected') return done(conv,{status:'rejected',code:sent.response.reason},patch);
  const refreshed = refreshLedger(ctx,conv.ledger,conv.turn,conv.arrival);
  return refreshed.ok
    ? done(conv,{status:'applied',code:'applied'},{...patch,ctx:refreshed.context,ledger:refreshed.ledger})
    : done(conv,{status:'applied',code:'ledger_refresh_failed'},patch);
}

// "Start trip": an explicit traveller control. The request id is fixed per journey, so a repeated
// tap replays the receipt instead of failing.
export function activateTrip(conv:Conversation) {
  const journey = saved(conv.ctx);
  if (!journey) return done(conv,{status:'rejected',code:'nothing_saved'},{});
  const command = {op:'activate',journeyId:conv.ctx.journeyId,requestId:'request:activate',expectedRevision:journey.revision};
  const prior = conv.history.find(e => (e.command as {op?:unknown}).op === 'activate' && e.outcome === 'applied');
  const sent = record(conv.ctx.session,prior ? prior.command : command,null,conv.history.length+1);
  if (!sent.ok) return done(conv,{status:'rejected',code:'internal_invariant'},{});
  const ctx = withSession(conv.ctx,sent.session);
  const outcome:Outcome = sent.response.replay ? {status:'replayed',code:'replayed'}
    : sent.response.outcome === 'applied' ? {status:'applied',code:'applied'} : {status:'rejected',code:sent.response.reason};
  const refreshed = refreshLedger(ctx,conv.ledger,conv.turn,conv.arrival);
  return done(conv,outcome,{ctx:refreshed.ok ? refreshed.context : ctx,...(refreshed.ok ? {ledger:refreshed.ledger} : {}),
    history:[...conv.history,sent.entry]});
}

// Progress (Milestone 5, P5; decision 0030). The traveller's own "I'm here" reports are checked
// against the saved plan. When they show the overnight bus arrived late, a recovery preview is
// prepared automatically: preview only, nothing changes until the traveller picks an option.
// Before the overnight bus, running behind past its departure is reported as a risk to the
// booked bus, never "fixed" by moving it.
export type ProgressView = Readonly<{
  status:'not_started'|'on_plan'|'behind'|'ahead'; leg:string|null; behind:string|null; text:string;
  pace:string; bookedBusAtRisk:boolean; recovery:RecoveryView|null;
}>;
const legWords:Readonly<Record<string,string>> = freeze({'leg:walk_start':'the walk to the metro','leg:metro':'the metro',
  'leg:walk_metro':'the walk to the bus station','leg:intercity':'the overnight bus','leg:walk_transfer':'the walk to the city bus',
  'leg:onward':'the city bus','leg:walk_end':'the final walk'});

export function checkProgress(conv:Conversation, reports:unknown):
  Readonly<{ok:true;conversation:Conversation;view:ProgressView}|{ok:false;code:string}> {
  const journey = saved(conv.ctx);
  if (!journey) return {ok:false,code:'nothing_saved'};
  const p = progressStatus(journey,reports as readonly ProgressReport[]);
  if (!p.ok) return {ok:false,code:p.error};
  const v = p.value;
  const m = v.pace.multiplier;
  const pace = m ? 'walks are taking '+(m[1] === 1 ? String(m[0]) : m[0]+'/'+m[1])+'× the planned time ('+v.pace.samples+' walks)'
    : 'walking pace not measured yet';
  const behindWords = v.secondsBehind === null ? null : words(v.secondsBehind);
  const leg = v.currentLegId ? legWords[v.currentLegId] ?? 'this leg' : null;
  // Before boarding: compare how far behind we are with the planned spare time before the booked bus.
  const busIndex = journey.legs.findIndex(l => l.id === 'leg:intercity');
  const current = journey.legs.findIndex(l => l.id === v.currentLegId);
  const bus = journey.legs[busIndex], beforeBus = journey.legs[busIndex-1];
  let atRisk = false;
  if (current >= 0 && current < busIndex && v.secondsBehind && !v.secondsBehind.startsWith('-') && bus?.departure && beforeBus?.arrival) {
    const spare = Number(bus.departure.value.seconds.toJSON()) - Number(beforeBus.arrival.value.seconds.toJSON());
    atRisk = Number(v.secondsBehind) > spare;
  }
  let recovery:RecoveryView|null = null, next = conv;
  const late = v.intercityArrivalDelaySeconds;
  if (late && !late.startsWith('-') && Number(late) > 0) {
    const r = previewRecovery(conv,Math.min(360,Math.ceil(Number(late)/60)));
    if (r.ok) { recovery = r.view; next = r.conversation; }
  }
  const text = v.status === 'not_started' ? 'No progress reported yet.'
    : atRisk ? 'You are '+behindWords+' behind on '+leg+': at this rate you reach the bus station after your booked bus leaves. Call the operator; DoorFare will not move a booked bus.'
    : v.status === 'behind' ? 'You are '+behindWords+' behind plan on '+leg+'.'
    : v.status === 'ahead' ? 'You are '+behindWords+' ahead of plan on '+leg+'.'
    : 'On plan on '+leg+'.';
  return {ok:true,conversation:next,view:freeze({status:v.status,leg,behind:behindWords,text,pace,bookedBusAtRisk:atRisk,recovery})};
}

// The page sends a leg letter (as the canvas labels legs: a, b, c, ...) and a wall clock "HH:MM".
// The host turns that into a service instant: the clock on the journey's start day, moved one day
// on when that lands more than 12 hours before the leg's planned time (an overnight leg).
export function reportsFromClock(conv:Conversation, items:unknown):readonly ProgressReport[]|null {
  const journey = saved(conv.ctx);
  if (!journey || !Array.isArray(items) || items.length > 64) return null;
  const out:ProgressReport[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const {leg,event,time} = item as Record<string,unknown>;
    if (typeof leg !== 'string' || !/^[a-z]$/.test(leg) || (event !== 'started' && event !== 'finished') || typeof time !== 'string') return null;
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    const l = journey.legs[leg.charCodeAt(0)-97];
    const planned = event === 'started' ? l?.departure?.value : l?.arrival?.value;
    const first = journey.legs[0]?.departure?.value;
    if (!m || !l || !planned || !first) return null;
    let s = Number(m[1])*3600 + Number(m[2])*60;
    const day = String(first.day);
    const plannedOnStartDay = Number(planned.seconds.toJSON()) + (String(planned.day) === day ? 0 : 86_400);
    if (plannedOnStartDay - s > 43_200) s += 86_400;
    out.push(freeze({legId:l.id,event,at:freeze({day,seconds:String(s)})}));
  }
  return out;
}

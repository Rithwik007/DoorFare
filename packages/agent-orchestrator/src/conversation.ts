import { createHash } from 'node:crypto';
import { record, restore } from '@doorfare/storage';
import type { Entry } from '@doorfare/storage';
import { previewRecovery } from './recovery.ts';
import type { RecoveryPending, RecoveryView } from './recovery.ts';
import { validPreference } from './memory.ts';
import type { PreferenceKey, Preferences } from './memory.ts';
import type { Sample } from '@doorfare/core';
import { createContext, discardDraft, revision, saved, withSession } from './context.ts';
import type { ToolContext } from './context.ts';
import { buildPayload } from './disclosure.ts';
import { freeze } from './inputs.ts';
import type { ToolName } from './inputs.ts';
import { recordTool } from './index.ts';
import { resolveAlias } from './ledger.ts';
import type { Ledger } from './ledger.ts';
import { previewDraft } from './preview.ts';
import { proposalSchema } from './provider.ts';
import type { Payload, Provider } from './provider.ts';
import { renderReply } from './reply.ts';

// A turn stops for one reason from a closed family. A stop other than `replied`
// or `confirmation_needed` shows core's checked explanation instead of any model text.
export const stopPrefixes = Object.freeze(['replied','confirmation_needed','reply_rejected','tool_error',
  'disclosure_denied','provider_timeout','provider_error','invalid_proposal','arrival_not_in_message',
  'unknown_leg_alias','repeated_call','iteration_limit','internal_invariant'] as const);

type Call = Readonly<{tool:string;code:string|null}>;
export type Pending = Readonly<{
  approval:string; operation:'create'|'lockLeg'; baseRevision:number; draftHandle:string; requestId:string;
  evidence:string; content:string; args:Readonly<Record<string,unknown>>; command:unknown;
  score:number; verdict:string; lockedBefore:number; lockedAfter:number;
}>;
export type TurnResult = Readonly<{
  turn:number; stop:string; text:string; label:'recorded'|'what-if'; iterations:number;
  calls:readonly Call[]; pending:Pending|null;
  // Host tools: re-plan options to confirm, or one preference the traveller may choose to remember.
  recovery:RecoveryView|null; preference:Readonly<{key:PreferenceKey;value:string}>|null;
}>;
// Codes only. No message text, prompt, handle or provider payload is retained.
export type TurnRecord = Readonly<{turn:number;kind:'say'|'confirm'|'decline';stop:string;iterations:number;calls:readonly Call[]}>;
type Used = Readonly<{approval:string;command:unknown}>;
export type Conversation = Readonly<{
  ctx:ToolContext; ledger:Ledger; turn:number; arrival:string|null; pending:Pending|null;
  used:readonly Used[]; requests:number; records:readonly TurnRecord[];
  // Every command that reached core, in order, with core's outcome (Tasks 17 and 18).
  history:readonly Entry[];
  // Recovery options on offer after a reported delay; each is confirmed separately (decision 0014).
  recovery:RecoveryPending|null;
}>;
export type Outcome = Readonly<{status:'applied'|'replayed'|'rejected'|'declined';code:string}>;

function hash(value:unknown) {
  // Sort object keys: Zod output order differs from a freshly built preview.
  const text = JSON.stringify(value,(_k,v:unknown) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) : v);
  return createHash('sha256').update(text).digest('hex');
}

// The host re-reads current facts. A new session revision retires every earlier plan.
export function refreshLedger(ctx:ToolContext, last:Ledger, turn:number, arrival:string|null) {
  const plan = recordTool(last,ctx,turn,'planJourney',{arrival});
  if (!plan.ok) return plan;
  if (!saved(plan.context)) return plan;
  return recordTool(plan.ledger,plan.context,turn,'readItinerary',{planHandle:plan.ledger.planHandle});
}

export function start(sample:Sample, host:Parameters<typeof createContext>[1]): Conversation {
  const ctx = createContext(sample,host);
  const first = recordTool(null,ctx,1,'planJourney',{arrival:null});
  if (!first.ok) throw new TypeError('invalid_sample');
  return freeze({ctx:first.context,ledger:first.ledger,turn:1,arrival:null,pending:null,used:[],requests:0,records:[],history:[],recovery:null});
}

// Restart: replay the stored commands into a fresh core session, then re-read the facts.
// A history that does not replay exactly is refused; nothing is guessed or repaired.
export function resume(sample:Sample, host:Parameters<typeof createContext>[1], history:readonly Entry[]):
  Readonly<{ok:true;value:Conversation}|{ok:false;code:'corrupted_history'|'invalid_sample'}> {
  const back = restore(history);
  if (!back.ok) return {ok:false,code:'corrupted_history'};
  const ctx = createContext(sample,{...host,session:back.session});
  const first = recordTool(null,ctx,1,'planJourney',{arrival:null});
  if (!first.ok) return {ok:false,code:'invalid_sample'};
  const view = saved(first.context) ? recordTool(first.ledger,first.context,1,'readItinerary',{planHandle:first.ledger.planHandle}) : first;
  if (!view.ok) return {ok:false,code:'invalid_sample'};
  return {ok:true,value:freeze({ctx:view.context,ledger:view.ledger,turn:1,arrival:null,pending:null,
    used:back.approvals.map(a => freeze({...a})),requests:0,records:[],history:[...history],recovery:null})};
}

type Asked = Readonly<{ok:true;value:unknown}|{ok:false;code:'provider_timeout'|'provider_error'}>;
function ask(provider:Provider, payload:Payload, ms:number) {
  return new Promise<Asked>(resolve => {
    const timer = setTimeout(() => resolve({ok:false,code:'provider_timeout'}),ms);
    (async () => provider.propose(payload))().then(
      value => { clearTimeout(timer); resolve({ok:true,value}); },
      () => { clearTimeout(timer); resolve({ok:false,code:'provider_error'}); });
  });
}

// Normalised clock strings the traveller actually typed, such as 4:30 or 04:30:01.
function typedTimes(message:string) {
  const found = new Set<string>();
  for (const m of message.matchAll(/(?<![\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])/g))
    found.add((m[1] ?? '').padStart(2,'0')+':'+m[2]+(m[3] ? ':'+m[3] : ''));
  return found;
}

function factText(l:Ledger, field:string) {
  const f = l.facts.find(x => !x.stale && x.field === field);
  if (!f) throw new Error('fact');
  return f.rendered;
}

// "What if I miss it?" has one checked answer, used when a model's reply to that question is refused.
function missedAnswer(l:Ledger, message:string):string|undefined {
  if (!/\bmiss(ed)?\b/i.test(message)) return undefined;
  const id = (field:string) => l.facts.find(x => !x.stale && x.field === field)?.id;
  const main = id('primary.route'), backup = id('backup.route'), at = id('backup.departure.value');
  if (!main || !backup || !at) return undefined;
  const r = renderReply(l,'If you miss {{'+main+'}}, the backup is {{'+backup+'}} at {{'+at+'}}.');
  return r.ok ? r.text : undefined;
}

type Options = Readonly<{timeoutMs?:number;maxIterations?:number;
  // What memory holds for this traveller, read by the host before the turn (decision 0028).
  memory?:Readonly<{used:boolean;preferences:Preferences}>|null}>;
const preferenceWords:Readonly<Record<string,string>> = freeze({'transfer_buffer standard':'the standard buffers',
  'transfer_buffer extra':'extra time at both ends','walking_speed standard':'a standard walking pace','walking_speed slower':'a slower walking pace'});
// A preference the model proposes must be one the traveller actually stated in this message.
const statedIn:Readonly<Record<string,RegExp>> = freeze({'transfer_buffer standard':/\b(standard|normal|usual)\b/,
  'transfer_buffer extra':/\b(extra|more time|buffer|early|earlier)\b/,'walking_speed standard':/\b(standard|normal|usual)\b/,
  'walking_speed slower':/\b(slow|slower|slowly)\b/});
const request = (message:string,provider:Provider,called:readonly string[] = []) => ({message,policy:'slots_v1' as const,provider:provider.id,
  enabled:true as const,providerApproved:true as const,fieldsApproved:true as const,permission:true as const,called:[...called]});

export async function say(conv:Conversation, message:string, provider:Provider, options:Options = {}):
  Promise<Readonly<{conversation:Conversation;turn:TurnResult}>> {
  const limit = options.maxIterations ?? 8, timeoutMs = options.timeoutMs ?? 30000;
  const turn = conv.turn+1;
  let ctx = discardDraft(conv.ctx), ledger = conv.ledger, arrival = conv.arrival, pending:Pending|null = null;
  let requests = conv.requests;
  let recovery:RecoveryView|null = null, preference:TurnResult['preference'] = null, held = conv.recovery;
  const calls:Call[] = [];
  const seen = new Set<string>();
  const typed = typedTimes(message);

  function done(stop:string, iterations:number, text?:string):
    Readonly<{conversation:Conversation;turn:TurnResult}> {
    const result:TurnResult = freeze({turn,stop,text:text ?? ledger.fallback,label:ledger.fallbackLabel,
      iterations,calls:[...calls],pending,recovery,preference});
    const record:TurnRecord = freeze({turn,kind:'say' as const,stop,iterations,calls:[...calls]});
    const conversation:Conversation = freeze({...conv,ctx,ledger,turn,arrival,pending,requests,recovery:held,
      records:[...conv.records,record]});
    return freeze({conversation,turn:result});
  }

  if (ledger.revision !== revision(ctx)) {
    const again = refreshLedger(ctx,ledger,turn,arrival);
    if (!again.ok) return done('internal_invariant',0);
    ctx = again.context; ledger = again.ledger;
  }
  for (let i = 1; i <= limit; i++) {
    const built = buildPayload(ledger,request(message,provider,calls.map(c => c.tool)));
    if (!built.ok) return done('disclosure_denied:'+built.code,i-1);
    const answer = await ask(provider,built.payload,timeoutMs);
    if (!answer.ok) return done(answer.code,i);
    const parsed = proposalSchema.safeParse(answer.value);
    if (!parsed.success) return done('invalid_proposal',i);
    const proposal = parsed.data;
    if (proposal.kind === 'reply') {
      const rendered = renderReply(ledger,proposal.template);
      return rendered.ok ? done('replied',i,rendered.text) : done('reply_rejected:'+rendered.code,i,missedAnswer(ledger,message));
    }
    const signature = JSON.stringify(proposal);
    if (seen.has(signature)) return done('repeated_call',i);
    seen.add(signature);
    // Host tools. Their replies are fixed sentences filled by core and checker values.
    if (proposal.tool === 'replanUnlocked') {
      calls.push(freeze({tool:'replanUnlocked',code:null}));
      if (!new RegExp('(?<!\\d)'+proposal.delayMinutes+'(?!\\d)').test(message)) return done('delay_not_in_message',i);
      const r = previewRecovery(freeze({...conv,ctx,ledger,turn}),proposal.delayMinutes);
      if (!r.ok) return done('tool_error:'+r.code,i);
      held = r.conversation.recovery; recovery = r.view;
      const options = r.view.options.map((o,n) => 'Option '+(n+1)+': '+o.route+' at '+o.departure+', at the gate by '+o.gate+'.').join(' ');
      return r.view.options.length ? done('confirmation_needed',i,r.view.text+' '+options) : done('replied',i,r.view.text);
    }
    if (proposal.tool === 'acceptReplan') {
      calls.push(freeze({tool:'acceptReplan',code:null}));
      const chosen = held?.held[proposal.option-1];
      if (!held || !chosen) return done('tool_error:no_recovery_on_offer',i);
      const option = held.view.options.find(o => o.approval === chosen.approval);
      recovery = option ? freeze({...held.view,options:[option]}) : null;
      return done('confirmation_needed',i,'Option '+proposal.option+' is ready. Tap “Switch to this bus” to confirm; nothing changes until you do.');
    }
    if (proposal.tool === 'readPreferences') {
      calls.push(freeze({tool:'readPreferences',code:null}));
      const m = options.memory;
      if (!m || !m.used) return done('replied',i,'No memory used. Nothing is remembered for you.');
      const parts = Object.entries(m.preferences).map(([k,v]) => preferenceWords[k+' '+v]).filter(Boolean);
      return done('replied',i,parts.length ? 'From memory: you prefer '+parts.join(' and ')+'.' : 'No memory used. Nothing is remembered for you.');
    }
    if (proposal.tool === 'writePreference') {
      calls.push(freeze({tool:'writePreference',code:null}));
      const k = proposal.key+' '+proposal.value;
      if (!validPreference(proposal.key,proposal.value) || !statedIn[k]?.test(message.toLowerCase())) return done('preference_not_stated',i);
      preference = freeze({key:proposal.key,value:proposal.value});
      return done('confirmation_needed',i,'Remember that you prefer '+preferenceWords[k]+'? Only this label is stored, and only if memory is on. You can forget it any time.');
    }
    const tool:ToolName = proposal.tool;
    // Only the host binds handles, request IDs, revisions and thresholds.
    const args:Record<string,unknown> = tool === 'planJourney' ? {} : {planHandle:ledger.planHandle};
    if (proposal.tool === 'planJourney') {
      if (proposal.arrival !== null && !typed.has(proposal.arrival)) return done('arrival_not_in_message',i);
      args.arrival = proposal.arrival;
    }
    if ('conditions' in proposal && proposal.conditions) args.conditions = proposal.conditions;
    if (tool === 'simulateDelays') args.fragilityThresholdSeconds = 300;
    const draft = tool === 'createJourney' || tool === 'lockLeg';
    if (draft) {
      requests += 1;
      args.requestId = 'request:t'+turn+'_'+requests;
      args.expectedRevision = revision(ctx);
    }
    let legId:string|null = null;
    if (proposal.tool === 'lockLeg') {
      legId = resolveAlias(ledger,proposal.leg) ?? null;
      if (!legId) return done('unknown_leg_alias',i);
      args.legId = legId;
      args.reservation = {state:'user_says_booked',source:'policy:traveller_declared',observedAt:null};
    }
    const step = recordTool(ledger,ctx,turn,tool,args);
    calls.push(freeze({tool,code:step.ok ? null : step.code}));
    if (!step.ok) return done('tool_error:'+step.code,i);
    ctx = step.context; ledger = step.ledger;
    if (tool === 'planJourney') arrival = proposal.kind === 'call' && 'arrival' in proposal ? proposal.arrival : arrival;
    if (draft) {
      const held = ctx.draft;
      if (!held) return done('internal_invariant',i);
      const content = hash([held.command,held.preview]);
      const evidence = hash([ctx.scope,ledger.planHandle,revision(ctx)]);
      const shown = held.preview.screening;
      const operation = held.command.op === 'lockLeg' ? 'lockLeg' as const : 'create' as const;
      pending = freeze({approval:hash([ctx.ownerTag,held.draftHandle,content,evidence,operation,held.baseRevision,requests]),
        operation,baseRevision:held.baseRevision,draftHandle:held.draftHandle,requestId:String(args.requestId),
        evidence,content,args:freeze({...args}),command:held.command,score:shown.score,verdict:shown.verdict,
        lockedBefore:held.preview.lockedBefore.length,lockedAfter:held.preview.lockedAfter.length});
      let text:string;
      try {
        const check = 'Draft check: score '+factText(ledger,'preview.screening.score')+' ('+shown.verdict+'). ';
        if (operation === 'create') text = 'Save the recorded journey as your itinerary? '+check+
          'Nothing is booked and boarding stays unverified. Confirm or decline.';
        else {
          const mode = saved(ctx)?.legs.find(l => l.id === legId)?.mode.replaceAll('_',' ') ?? 'selected';
          text = 'Record that you have already booked the '+mode+' leg? This freezes that service and departure. '+
            'No booking is made or checked. '+check+'Confirm or decline.';
        }
      } catch {
        pending = null;
        return done('internal_invariant',i);
      }
      return done('confirmation_needed',i,text);
    }
  }
  return done('iteration_limit',limit);
}

function finish(conv:Conversation, kind:'confirm'|'decline', outcome:Outcome, patch:Partial<Conversation> = {}) {
  const record:TurnRecord = freeze({turn:conv.turn,kind,stop:outcome.code,iterations:0,calls:[]});
  const conversation:Conversation = freeze({...conv,...patch,records:[...conv.records,record]});
  return freeze({conversation,outcome:freeze(outcome)});
}

// Only a traveller control may call this. Nothing a model returns reaches it.
export function confirm(conv:Conversation, approval:string) {
  // D12 first: a genuine retry replays its stored receipt before any fresh-action check.
  const used = conv.used.find(u => u.approval === approval);
  if (used) {
    const again = record(conv.ctx.session,used.command,approval,conv.history.length+1);
    const same = again.ok && again.response.replay;
    return finish(conv,'confirm',{status:same ? 'replayed' : 'rejected',code:same ? 'replayed' : 'internal_invariant'},
      again.ok ? {history:[...conv.history,again.entry]} : {});
  }
  const held = conv.pending;
  if (!held || held.approval !== approval) return finish(conv,'confirm',{status:'rejected',code:'no_pending_approval'});
  const cleared = {pending:null,ctx:discardDraft(conv.ctx)};
  const ctx = conv.ctx;
  const evidence = hash([ctx.scope,conv.ledger.planHandle,revision(ctx)]);
  if (revision(ctx) !== held.baseRevision || evidence !== held.evidence || conv.ledger.revision !== revision(ctx))
    return finish(conv,'confirm',{status:'rejected',code:'stale_confirmation'},cleared);
  // Recheck inside the write boundary. The same command must still screen as admissible to write.
  const fresh = previewDraft(ctx,held.args as Parameters<typeof previewDraft>[1]);
  if (!fresh.ok || hash([fresh.command,fresh.preview]) !== held.content)
    return finish(conv,'confirm',{status:'rejected',code:'stale_confirmation'},cleared);
  if (fresh.preview.screening.verdict === 'blocked')
    return finish(conv,'confirm',{status:'rejected',code:'confirmation_blocked'},cleared);
  const sent = record(ctx.session,held.command,approval,conv.history.length+1);
  if (!sent.ok) return finish(conv,'confirm',{status:'rejected',code:'internal_invariant'},cleared);
  const next = discardDraft(withSession(ctx,sent.session));
  const response = sent.response;
  const used2 = [...conv.used,freeze({approval,command:held.command})];
  const history = [...conv.history,sent.entry];
  if (response.outcome === 'rejected')
    return finish(conv,'confirm',{status:'rejected',code:response.reason},{ctx:next,pending:null,used:used2,history});
  const view = refreshLedger(next,conv.ledger,conv.turn,conv.arrival);
  if (!view.ok) return finish(conv,'confirm',{status:'applied',code:'ledger_refresh_failed'},{ctx:next,pending:null,used:used2,history});
  return finish(conv,'confirm',{status:'applied',code:'applied'},
    {ctx:view.context,ledger:view.ledger,pending:null,used:used2,history});
}

export function decline(conv:Conversation, approval:string) {
  const held = conv.pending;
  if (!held || held.approval !== approval) return finish(conv,'decline',{status:'rejected',code:'no_pending_approval'});
  return finish(conv,'decline',{status:'declined',code:'declined'},{pending:null,ctx:discardDraft(conv.ctx)});
}

import { randomUUID } from 'node:crypto';
import { canvasView, confirm, decline, localRules, say, start } from '@doorfare/agent-orchestrator';
import type { CanvasView, Conversation, Provider } from '@doorfare/agent-orchestrator';

// The API boundary (Task 23): owner-isolated, in-memory sessions over the checked
// conversation and canvas. It is transport-free so tests call it in process; server.mts
// binds it to loopback HTTP. Responses carry rendered text and codes only, never
// handles, commands, receipts or the provider payload.

type Sample = Parameters<typeof start>[0];
type Condition = Readonly<Record<string,unknown>>;
type Entry = {conv:Conversation; conditions:readonly Condition[]; delayMinutes:number|null};
export type Reply = Readonly<{status:number; body:unknown}>;
export type AppOptions = Readonly<{sample:Sample; provider:()=>Provider; providerLabel:string; maxSessions?:number;
  newId?:()=>string; timeoutMs?:number}>;

const allowedConditions = (raw:unknown):readonly Condition[]|null => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 4) return null;
  const out:Condition[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') return null;
    const k = (c as {kind?:unknown}).kind;
    const v = c as Record<string,unknown>;
    if (k === 'luggage' && (v.label === 'carried' || v.label === 'none')) out.push({kind:k,label:v.label});
    else if (k === 'weather' && (v.label === 'dry' || v.label === 'rain' || v.label === 'heat')) out.push({kind:k,label:v.label});
    else if (k === 'late_night' && typeof v.enabled === 'boolean') out.push({kind:k,enabled:v.enabled});
    else return null;
  }
  return new Set(out.map(c => c.kind)).size === out.length ? out : null;
};

export function createApp(options:AppOptions) {
  const sessions = new Map<string,Entry>();
  const limit = options.maxSessions ?? 32;
  const newId = options.newId ?? (() => randomUUID().replaceAll('-',''));
  const view = (e:Entry):CanvasView => canvasView(e.conv.ctx,{arrival:e.conv.arrival,conditions:e.conditions,reportedDelayMinutes:e.delayMinutes});
  const fail = (status:number,code:string):Reply => ({status,body:{error:code}});
  const field = (body:unknown,key:string) => body && typeof body === 'object' ? (body as Record<string,unknown>)[key] : undefined;

  function open():Reply {
    const id = newId();
    if (!/^[a-z0-9]{16,64}$/.test(id)) return fail(500,'internal_invariant');
    if (sessions.size >= limit) {
      const oldest = sessions.keys().next().value;
      if (oldest !== undefined) sessions.delete(oldest);
    }
    const entry:Entry = {conv:start(options.sample,{owner:'owner_'+id,sessionId:'session_'+id,journeyId:'journey:recorded'}),conditions:[],delayMinutes:null};
    sessions.set(id,entry);
    return {status:200,body:{id,provider:options.providerLabel,view:view(entry)}};
  }

  async function handle(method:string, path:string, body:unknown):Promise<Reply> {
    if (method !== 'POST') return fail(405,'method_not_allowed');
    if (path === '/api/session') return open();
    const id = field(body,'id');
    const entry = typeof id === 'string' ? sessions.get(id) : undefined;
    if (!entry) return fail(404,'unknown_session');
    try {
      switch (path) {
        case '/api/view': return {status:200,body:{view:view(entry)}};
        case '/api/lab': {
          const conditions = allowedConditions(field(body,'conditions'));
          if (!conditions) return fail(400,'invalid_conditions');
          const delay = field(body,'delayMinutes') ?? null;
          if (delay !== null && !(typeof delay === 'number' && Number.isSafeInteger(delay) && delay >= 1 && delay <= 240))
            return fail(400,'invalid_delay');
          entry.conditions = conditions;
          entry.delayMinutes = delay;
          return {status:200,body:{view:view(entry)}};
        }
        case '/api/say': {
          const message = field(body,'message');
          if (typeof message !== 'string' || !message.trim() || message.length > 2000) return fail(400,'invalid_message');
          const r = await say(entry.conv,message,options.provider(),options.timeoutMs ? {timeoutMs:options.timeoutMs} : {});
          entry.conv = r.conversation;
          const t = r.turn, p = t.pending;
          return {status:200,body:{turn:{stop:t.stop,text:t.text,label:t.label,iterations:t.iterations,
            tools:t.calls.map(c => c.tool),
            pending:p && {approval:p.approval,operation:p.operation,score:p.score,verdict:p.verdict,
              lockedBefore:p.lockedBefore,lockedAfter:p.lockedAfter}},view:view(entry)}};
        }
        case '/api/arrival': {
          // A control, not chat: always the deterministic interpreter through the same checked loop.
          const time = field(body,'time') ?? null;
          if (time !== null && (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return fail(400,'invalid_time');
          const r = await say(entry.conv,time === null ? 'Back to the recorded plan' : 'What if I arrive at '+time,localRules());
          entry.conv = r.conversation;
          return {status:200,body:{turn:{stop:r.turn.stop,text:r.turn.text,label:r.turn.label},view:view(entry)}};
        }
        case '/api/book': {
          // "I've booked this": deterministic request for a save or lock draft; the traveller still confirms.
          const mode = field(body,'mode');
          const words:Record<string,string> = {metro:'metro',intercity_bus:'intercity bus',local_bus:'local bus'};
          if (typeof mode !== 'string' || !Object.hasOwn(words,mode)) return fail(400,'invalid_mode');
          const r = await say(entry.conv,'I booked the '+words[mode]+', lock it',localRules());
          entry.conv = r.conversation;
          const p = r.turn.pending;
          return {status:200,body:{turn:{stop:r.turn.stop,text:r.turn.text,label:r.turn.label,iterations:r.turn.iterations,tools:[],
            pending:p && {approval:p.approval,operation:p.operation,score:p.score,verdict:p.verdict,
              lockedBefore:p.lockedBefore,lockedAfter:p.lockedAfter}},view:view(entry)}};
        }
        case '/api/confirm':
        case '/api/decline': {
          const approval = field(body,'approval');
          if (typeof approval !== 'string') return fail(400,'invalid_approval');
          const r = path === '/api/confirm' ? confirm(entry.conv,approval) : decline(entry.conv,approval);
          entry.conv = r.conversation;
          return {status:200,body:{outcome:r.outcome,view:view(entry)}};
        }
        default: return fail(404,'unknown_route');
      }
    } catch {
      return fail(500,'internal_invariant');
    }
  }
  return Object.freeze({handle,sessions:() => sessions.size});
}

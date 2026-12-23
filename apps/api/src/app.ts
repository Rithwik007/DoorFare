import { randomBytes, randomUUID } from 'node:crypto';
import { findPlaces, liveView, mapView, networkOf, panelFor, planGo, ridePanel, acceptRecovery, activateTrip, answerDoor, checkProgress, reportsFromClock, canvasView, confirm, decline, previewRecovery, resume, doorIntentSchema, localRules, planDoorToDoor, planTrip, readDoorIntent, safeToSend, say, start,
  tripStopChoices, validOwner } from '@doorfare/agent-orchestrator';
import type { LiveRef, MapSource } from '@doorfare/agent-orchestrator';
import type { LiveSource, Source, VehicleFeed } from './gtfsrt.ts';
import type { CanvasView, Conversation, Memory, Provider, Repository, Timetable } from '@doorfare/agent-orchestrator';

// The API boundary (Task 23): owner-isolated, in-memory sessions over the checked
// conversation and canvas. It is transport-free so tests call it in process; server.mts
// binds it to loopback HTTP. Responses carry rendered text and codes only, never
// handles, commands, receipts or the provider payload.

type Sample = Parameters<typeof start>[0];
type Condition = Readonly<Record<string,unknown>>;
type Entry = {conv:Conversation; conditions:readonly Condition[]; delayMinutes:number|null};
export type Reply = Readonly<{status:number; body:unknown}>;
export type AppOptions = Readonly<{sample:Sample; provider:()=>Provider; providerLabel:string; maxSessions?:number;
  newId?:()=>string; timeoutMs?:number; now?:()=>Readonly<{date:string;time:string}>;
  // Compiled public timetables by city key (decision 0024). Optional: trip planning is off without them.
  timetables?:Readonly<Record<string,Timetable>>;
  // The any-town network (decision 0037). Optional: without it the Travel page says so.
  region?:Timetable;
  // Live trip updates by network (decision 0039). Optional: without it every leg says so.
  live?:LiveSource;
  // Vehicle positions for the map and the map geometry (decision 0040). Optional.
  vehicles?:Source<VehicleFeed>; map?:MapSource;
  clock?:()=>number;
  // Optional model that turns a door-to-door question into an intent object (decision 0027).
  intent?:(question:string)=>Promise<unknown>;
  // Experiential memory behind its port (decision 0028). Off without it: "No memory used".
  memory?:Memory; memoryLabel?:string; newOwner?:()=>string;
  // Durable command history (Tasks 17 and 18). Without it sessions end with the process.
  repository?:Repository;
  // Local stop-location file per city key, for on-device GPS matching (decision 0032). Never tracked.
  stopFile?:(city:string)=>Readonly<{stops:Readonly<Record<string,Readonly<{name:string;points:readonly (readonly [number,number])[]}>>>}>|null}>;
const stopKey = (s:string) => s.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twd|towards)\s+.*$/i,'').trim()
  .toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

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

// Current date and minute in India, for form defaults.
function istNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p => [p.type,p.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}`};
}

export function createApp(options:AppOptions) {
  const sessions = new Map<string,Entry>();
  const limit = options.maxSessions ?? 32;
  const newId = options.newId ?? (() => randomUUID().replaceAll('-',''));
  const view = (e:Entry):CanvasView => canvasView(e.conv.ctx,{arrival:e.conv.arrival,conditions:e.conditions,reportedDelayMinutes:e.delayMinutes});
  const fail = (status:number,code:string):Reply => ({status,body:{error:code}});
  const field = (body:unknown,key:string) => body && typeof body === 'object' ? (body as Record<string,unknown>)[key] : undefined;

  const refOf = (l:unknown):LiveRef|null => {
    const trip = field(l,'trip'), date = field(l,'date'), board = field(l,'board'), alight = field(l,'alight');
    const whole = (v:unknown):v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    return whole(trip) && whole(board) && whole(alight) && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? {trip,date,board,alight} : null;
  };
  const hostOf = (id:string) => ({owner:'owner_'+id,sessionId:'session_'+id,journeyId:'journey:recorded'});
  const keep = (id:string, entry:Entry) => {
    if (!sessions.has(id) && sessions.size >= limit) {
      const oldest = sessions.keys().next().value;
      if (oldest !== undefined) sessions.delete(oldest);
    }
    sessions.set(id,entry);
  };
  // A random session id is the capability to reopen that session. With a repository, an id that
  // is no longer in memory (after a restart) is rebuilt by replaying its stored commands.
  function open(body:unknown):Reply {
    const wanted = field(body,'resume');
    if (typeof wanted === 'string' && /^[a-z0-9]{16,64}$/.test(wanted)) {
      const live = sessions.get(wanted);
      if (live) return {status:200,body:{id:wanted,provider:options.providerLabel,resumed:true,view:view(live)}};
      if (options.repository) {
        let history;
        try { history = options.repository.load('session:'+wanted); } catch { return fail(503,'store_unavailable'); }
        if (history.length) {
          const back = resume(options.sample,hostOf(wanted),history);
          if (!back.ok) return fail(409,back.code);
          const entry:Entry = {conv:back.value,conditions:[],delayMinutes:null};
          keep(wanted,entry);
          return {status:200,body:{id:wanted,provider:options.providerLabel,resumed:true,view:view(entry)}};
        }
      }
    }
    const id = newId();
    if (!/^[a-z0-9]{16,64}$/.test(id)) return fail(500,'internal_invariant');
    const entry:Entry = {conv:start(options.sample,hostOf(id)),conditions:[],delayMinutes:null};
    keep(id,entry);
    return {status:200,body:{id,provider:options.providerLabel,resumed:false,view:view(entry)}};
  }

  async function handle(method:string, path:string, body:unknown):Promise<Reply> {
    if (method !== 'POST') return fail(405,'method_not_allowed');
    if (path === '/api/session') return open(body);
    if (path === '/api/cities') return {status:200,body:{now:(options.now ?? istNow)(),memory:options.memory ? options.memoryLabel ?? 'local' : 'off',cities:Object.entries(options.timetables ?? {}).map(([key,tt]) => ({key,
      name:tt.feed.name,attribution:tt.feed.attribution,licence:tt.feed.licence,validFrom:tt.feed.validFrom,validTo:tt.feed.validTo}))}};
    if (path.startsWith('/api/memory')) {
      // Memory: an opaque owner id the browser keeps; the bank alias behind it stays on the host.
      const memory = options.memory;
      const source = options.memoryLabel ?? 'off';
      if (path === '/api/memory/owner') {
        const id = (options.newOwner ?? (() => 'm_'+randomBytes(18).toString('base64url')))();
        return validOwner(id) ? {status:200,body:{owner:id}} : fail(500,'internal_invariant');
      }
      const owner = field(body,'owner');
      if (!validOwner(owner)) return fail(400,'invalid_owner');
      const state = async () => ({status:200,body:{source,...(memory ? await memory.read(owner)
        : {consent:false,used:false,note:'No memory used',preferences:{}})}});
      if (path === '/api/memory') return state();
      if (!memory) return fail(503,'memory_off');
      if (path === '/api/memory/consent') {
        const on = field(body,'on');
        if (typeof on !== 'boolean') return fail(400,'invalid_consent');
        const r = memory.setConsent(owner,on);
        return r.ok ? state() : fail(409,r.error);
      }
      if (path === '/api/memory/set') {
        const r = await memory.write(owner,field(body,'key'),field(body,'value'));
        return r.ok ? state() : fail(r.error === 'invalid_preference' ? 400 : 409,r.error);
      }
      if (path === '/api/memory/forget') {
        const r = await memory.forget(owner);
        return r.ok ? {status:200,body:{source,deleted:true}} : fail(409,r.error);
      }
      return fail(404,'not_found');
    }
    if (path === '/api/stopfile') {
      // Only the named stops of the traveller's own plan, for matching on the device. Off without a local file.
      const city = field(body,'city'), names = field(body,'names');
      if (typeof city !== 'string' || !Object.hasOwn(options.timetables ?? {},city)) return fail(404,'unknown_city');
      if (!Array.isArray(names) || names.length < 1 || names.length > 40 || !names.every(n => typeof n === 'string' && n.length <= 120))
        return fail(400,'invalid_names');
      const file = options.stopFile?.(city) ?? null;
      if (!file) return fail(404,'no_stop_file');
      const stops = [...new Set(names.map(stopKey))].flatMap(k => Object.hasOwn(file.stops,k) && file.stops[k] ? [file.stops[k]] : []);
      return {status:200,body:{stops}};
    }
    if (path === '/api/door' || path === '/api/door/ask' || path === '/api/door/progress') {
      // Door to door around a booked bus. Rupees to paise happens here, on the host.
      const all = options.timetables ?? {};
      const [originCity,destinationCity] = ['originCity','destinationCity'].map(k => field(body,k));
      const origin = typeof originCity === 'string' && Object.hasOwn(all,originCity) ? all[originCity] : undefined;
      const destination = typeof destinationCity === 'string' && Object.hasOwn(all,destinationCity) ? all[destinationCity] : undefined;
      if (!origin || !destination) return fail(404,'unknown_city');
      const text = (k:string) => { const v = field(body,k); return typeof v === 'string' && v.length <= 120 ? v : null; };
      const int = (k:string) => { const v = field(body,k); return typeof v === 'number' && Number.isSafeInteger(v) ? v : null; };
      const fare = field(body,'busFareRupees');
      const busFarePaise = fare === null || fare === undefined || fare === '' ? null
        : typeof fare === 'number' && Number.isSafeInteger(fare) && fare >= 0 && fare <= 100_000 ? fare*100 : -1;
      const input = {home:text('home'),board:text('board'),date:text('date'),departTime:text('departTime'),reportMinutes:int('reportMinutes'),
        drop:text('drop'),arriveTime:text('arriveTime'),arriveNextDay:field(body,'arriveNextDay'),destination:text('destination'),
        alightMinutes:int('alightMinutes'),busLabel:text('busLabel') ?? ''};
      const walk = field(body,'walk') ?? 'standard';
      if (walk !== 'standard' && walk !== 'slower') return fail(400,'invalid_door');
      if (Object.values(input).some(v => v === null) || typeof input.arriveNextDay !== 'boolean' || busFarePaise === -1)
        return fail(400,'invalid_door');
      // A question: the intent comes from the model when one is set and the text is safe to send,
      // otherwise from the rule reader; any model failure falls back to the rules.
      let intent = null as ReturnType<typeof readDoorIntent>|null, intentSource = 'rules';
      if (path === '/api/door/ask') {
        const question = field(body,'question');
        if (typeof question !== 'string' || !question.trim() || question.length > 500) return fail(400,'invalid_question');
        intent = readDoorIntent(question);
        if (options.intent && safeToSend(question)) {
          try {
            const proposed = doorIntentSchema.safeParse(await options.intent(question));
            if (proposed.success) { intent = proposed.data; intentSource = 'model'; }
          } catch { /* rules already chosen */ }
        }
      }
      // "Bus running late": whole minutes added to the entered arrival, on the host.
      const late = intent?.intent === 'late' ? intent.minutes : field(body,'lateMinutes') ?? 0;
      if (!(typeof late === 'number' && Number.isSafeInteger(late) && late >= 0 && late <= 600)) return fail(400,'invalid_door');
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(input.arriveTime));
      if (m && late) {
        let total = Number(m[1])*60+Number(m[2])+late;
        if (total >= 1440) { if (input.arriveNextDay) return {status:422,body:{error:'no_last_mile'}}; total -= 1440; input.arriveNextDay = true; }
        input.arriveTime = String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
      }
      try {
        const r = planDoorToDoor(origin,destination,{...input,busFarePaise,walk} as Parameters<typeof planDoorToDoor>[2]);
        const now = (options.now ?? istNow)();
        if (!r.ok) return {status:422,body:{error:r.code}};
        if (path === '/api/door/progress') {
          // A stop name the device matched (never a position). Compare with the plan on the host clock.
          const at = field(body,'atStop');
          if (typeof at !== 'string' || at.length > 120) return fail(400,'invalid_stop');
          const v = r.value, key = stopKey(at);
          type Visit = {name:string;time:string;side:'origin'|'destination'};
          const visits:Visit[] = [];
          for (const l of v.first.legs) visits.push({name:l.from,time:l.depart.display,side:'origin'},{name:l.to,time:l.arrive.display,side:'origin'});
          visits.push({name:v.bus.from,time:v.reportBy,side:'origin'},{name:v.bus.to,time:v.bus.arrive,side:'destination'});
          for (const l of v.last.legs) visits.push({name:l.from,time:l.depart.display,side:'destination'},{name:l.to,time:l.arrive.display,side:'destination'});
          const hit = visits.find(x => stopKey(x.name) === key);
          if (!hit) return {status:422,body:{error:'stop_not_in_plan'}};
          const minutes = (t:string) => { const m = /^(\d{2}):(\d{2})/.exec(t); return m ? Number(m[1])*60+Number(m[2]) : null; };
          const planned = minutes(hit.time), clock = minutes((options.now ?? istNow)().time);
          if (planned === null || clock === null) return fail(500,'internal_invariant');
          // Signed difference on a 24-hour clock, taken within twelve hours either way.
          const behind = ((clock - planned + 720) % 1440 + 1440) % 1440 - 720;
          const text = 'At '+hit.name+' · '+(Math.abs(behind) <= 1 ? 'on plan.' : Math.abs(behind)+' min '+(behind > 0 ? 'behind plan.' : 'ahead of plan.'));
          return {status:200,body:{progress:{stop:hit.name,side:hit.side,behindMinutes:behind,text,
            suggestLateMinutes:hit.side === 'destination' && behind > 1 ? Math.min(600,behind) : null}}};
        }
        const answer = intent ? {text:answerDoor(r.value,intent),intent:intent.intent,source:intentSource,lateMinutes:late} : null;
        return {status:200,body:{door:r.value,plannedAt:now.date+' '+now.time,answer}};
      } catch { return fail(500,'internal_invariant'); }
    }
    if (path.startsWith('/api/go')) {
      const get = (k:string) => field(body,k), text = (k:string,max = 40) => { const v = get(k); return typeof v === 'string' && v.length <= max ? v : null; };
      const num = (k:string) => { const v = get(k); return typeof v === 'number' && Number.isSafeInteger(v) ? v : -1; };
      try {
        if (path === '/api/go/ride') {
          const r = ridePanel({metres:num('metres'),people:num('people'),at:text('at') ?? '',stop:num('stop')},options.region);
          return r.ok ? {status:200,body:{ride:r.value}} : fail(400,r.code);
        }
        const tt = options.region;
        if (path === '/api/go/info') return {status:200,body:{now:(options.now ?? istNow)(),region:tt ? {name:tt.feed.name,attribution:tt.feed.attribution,licence:tt.feed.licence} : null}};
        if (!tt) return fail(503,'no_region');
        if (path === '/api/go/places') {
          const q = text('q',80);
          return q === null ? fail(400,'invalid_query') : {status:200,body:{places:findPlaces(tt,q,8)}};
        }
        if (path === '/api/go/leg') {
          const given = refOf(get('ref')), ref = given ?? undefined;
          const r = panelFor(tt,{fromStop:num('fromStop'),toStop:num('toStop'),mode:text('mode') ?? '',date:text('date') ?? '',after:text('after') ?? '',number:text('number',80) ?? '',agency:text('agency') ?? '',
            ...(ref ? {ref} : {})});
          return r.ok ? {status:200,body:{panel:r.value}} : fail(400,r.code);
        }
        if (path === '/api/go/map') {
          const legs = get('legs');
          if (!Array.isArray(legs) || legs.length < 1 || legs.length > 8) return fail(400,'invalid_legs');
          const refs = legs.flatMap(l => { const r = refOf(l); return r ? [r] : []; });
          if (!options.map) return fail(503,'no_map');
          const view = refs.length === legs.length ? mapView(tt,options.map,refs) : null;
          return view ? {status:200,body:{map:view}} : fail(400,'invalid_legs');
        }
        if (path === '/api/go/live') {
          const legs = get('legs');
          if (!Array.isArray(legs) || legs.length < 1 || legs.length > 8) return fail(400,'invalid_legs');
          const refs = legs.flatMap(l => { const r = refOf(l); return r ? [r] : []; });
          if (refs.length !== legs.length) return fail(400,'invalid_legs');
          const wanted = [...new Set(refs.flatMap(r => { const n = networkOf(tt,r.trip); return n ? [n] : []; }))];
          const feeds = Object.fromEntries(await Promise.all(wanted.map(async n => [n,options.live ? await options.live(n) : null] as const)));
          // Positions are fetched only when a map is open.
          const seen = get('map') === true && options.vehicles ? Object.fromEntries(await Promise.all(wanted.map(async n => [n,await options.vehicles?.(n) ?? null] as const))) : {};
          const view = liveView(tt,refs,feeds,Math.floor((options.clock ?? Date.now)()/1000),seen);
          return view ? {status:200,body:{live:view}} : fail(400,'invalid_legs');
        }
        if (path === '/api/go') {
          const kind = get('kind') ?? 'any';
          if (kind !== 'any' && kind !== 'bus' && kind !== 'train') return fail(400,'invalid_kind');
          const r = planGo(tt,{from:num('from'),to:num('to'),date:text('date') ?? '',time:text('time') ?? '',kind});
          return r.ok ? {status:200,body:{go:r.value}} : {status:422,body:{error:r.code}};
        }
        return fail(404,'not_found');
      } catch { return fail(500,'internal_invariant'); }
    }
    if (path === '/api/trip/stops' || path === '/api/trip') {
      const city = field(body,'city');
      const tt = typeof city === 'string' && Object.hasOwn(options.timetables ?? {},city) ? options.timetables?.[city] : undefined;
      if (!tt) return fail(404,'unknown_city');
      if (path === '/api/trip/stops') {
        const q = field(body,'q');
        if (typeof q !== 'string' || q.length > 80) return fail(400,'invalid_query');
        return {status:200,body:{stops:tripStopChoices(tt,q)}};
      }
      const [from,to,date,time] = ['from','to','date','time'].map(k => field(body,k));
      if (![from,to,date,time].every(v => typeof v === 'string' && v.length <= 120)) return fail(400,'invalid_trip');
      // "Leaving later": whole minutes added on the host, never in the browser.
      const later = field(body,'laterMinutes') ?? 0;
      if (!(typeof later === 'number' && Number.isSafeInteger(later) && later >= 0 && later <= 180)) return fail(400,'invalid_delay');
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time));
      if (!m) return {status:422,body:{error:'invalid_time'}};
      const total = Math.min(Number(m[1])*60+Number(m[2])+later,23*60+59);
      const shifted = String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
      try {
        const r = planTrip(tt,{from:String(from),to:String(to),date:String(date),time:shifted});
        return r.ok ? {status:200,body:{trip:r.value}} : {status:422,body:{error:r.code}};
      } catch { return fail(500,'internal_invariant'); }
    }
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
          // Memory labels for the readPreferences tool, only for an owner who switched memory on.
          const owner = field(body,'owner');
          const remembered = options.memory && validOwner(owner) ? await options.memory.read(owner) : null;
          const r = await say(entry.conv,message,options.provider(),{...(options.timeoutMs ? {timeoutMs:options.timeoutMs} : {}),
            memory:remembered ? {used:remembered.used,preferences:remembered.preferences} : null});
          entry.conv = r.conversation;
          const t = r.turn, p = t.pending;
          return {status:200,body:{turn:{stop:t.stop,text:t.text,label:t.label,iterations:t.iterations,
            tools:t.calls.map(c => c.tool),recovery:t.recovery,preference:t.preference,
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
        case '/api/decline':
        case '/api/recover/confirm':
        case '/api/activate': {
          const approval = field(body,'approval');
          if (path !== '/api/activate' && typeof approval !== 'string') return fail(400,'invalid_approval');
          const a = String(approval);
          const r = path === '/api/confirm' ? confirm(entry.conv,a) : path === '/api/decline' ? decline(entry.conv,a)
            : path === '/api/recover/confirm' ? acceptRecovery(entry.conv,a) : activateTrip(entry.conv);
          // Commit before acknowledging: new history entries reach the store first. If the store
          // refuses (another writer, or it is gone), the session stays as it was.
          if (options.repository && typeof id === 'string') {
            try { for (const e of r.conversation.history.slice(entry.conv.history.length)) options.repository.append('session:'+id,e); }
            catch { return fail(409,'store_conflict'); }
          }
          entry.conv = r.conversation;
          return {status:200,body:{outcome:r.outcome,view:view(entry)}};
        }
        case '/api/progress': {
          // The traveller's own "I'm here" reports. No location is accepted: legs and times only.
          const clocks = field(body,'clocks');
          const reports = clocks === undefined ? field(body,'reports') : reportsFromClock(entry.conv,clocks);
          if (!Array.isArray(reports) || reports.length > 64) return fail(400,'invalid_reports');
          const r = checkProgress(entry.conv,reports);
          if (!r.ok) return fail(422,r.code);
          entry.conv = r.conversation;
          return {status:200,body:{progress:r.view,view:view(entry)}};
        }
        case '/api/recover': {
          // "My bus is running late": whole minutes, preview only. Nothing is written here.
          const minutes = field(body,'delayMinutes');
          if (!(typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 360)) return fail(400,'invalid_delay');
          const r = previewRecovery(entry.conv,minutes);
          if (!r.ok) return fail(422,r.code);
          entry.conv = r.conversation;
          return {status:200,body:{recovery:r.view,view:view(entry)}};
        }
        default: return fail(404,'unknown_route');
      }
    } catch {
      return fail(500,'internal_invariant');
    }
  }
  return Object.freeze({handle,sessions:() => sessions.size});
}

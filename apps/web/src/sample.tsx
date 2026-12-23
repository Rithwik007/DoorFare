import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { loadOwner, loadSession, storeOwner, storeSession } from './saved.ts';
import type { CanvasLeg, CanvasView, Condition, Pending } from './api.ts';
import { ChatCard, ConfirmSheet } from './ask.tsx';
import { Skeleton } from './ui.tsx';
import type { Message } from './ask.tsx';
import { Hero, Ribbon } from './journey.tsx';
import { ArrivalWhatIf, RunningLate } from './late.tsx';
import { Replan } from './replan.tsx';
import type { ClockReport, ProgressView, RecoveryView } from './api.ts';
import { Checks, Fare } from './trust.tsx';

type Mode = 'metro'|'intercity_bus'|'local_bus';
const conditionValues:Readonly<Record<string,Condition>> = {luggage:{kind:'luggage',label:'carried'},weather:{kind:'weather',label:'rain'}};

// The original recorded replay (Sample night): the grounded conversation over the pinned sample.
export function SampleNight() {
  const [session,setSession] = useState<string|null>(null);
  const [provider,setProvider] = useState('');
  const [view,setView] = useState<CanvasView|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [pending,setPending] = useState<{p:Pending;text:string;mode?:Mode}|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const [conditions,setConditions] = useState<string[]>([]);
  const [delay,setDelay] = useState<number|null>(null);
  const [recovery,setRecovery] = useState<RecoveryView|null>(null);
  const [progress,setProgress] = useState<ProgressView|null>(null);
  const [preference,setPreference] = useState<Readonly<{key:'transfer_buffer'|'walking_speed';value:string}>|null>(null);
  async function rememberPreference() {
    const p = preference;
    if (!p) return;
    setPreference(null);
    const ok = await run(async () => {
      let owner = loadOwner();
      if (!owner) { owner = (await api.memoryOwner()).owner; storeOwner(owner); }
      await api.memoryConsent(owner,true);
      return api.memorySet(owner,p.key,p.value);
    });
    push({role:'event',text:ok ? 'Remembered on this server. Forget it any time under More options.' : 'Memory is off on this server, so nothing was stored.'});
  }
  const next = useRef(1);
  const push = useCallback((m:Omit<Message,'id'>) => setMessages(ms => [...ms,{...m,id:next.current++}]),[]);

  useEffect(() => {
    api.open(loadSession()).then(r => {
      setSession(r.id); setProvider(r.provider); setView(r.view); storeSession(r.id);
      if (r.resumed) push({role:'event',text:'Reopened your saved session: saved plans and locks are as you left them.'});
      push({role:'doorfare',text:'Ask me anything about tonight: when to leave, what if the bus is early or late, what if you miss a connection. I only quote checked times and fares.',stop:'replied'});
    }).catch(() => setError('The DoorFare server is not running. Start it with npm.cmd run workspace.'));
  },[push]);

  async function run<T>(f:() => Promise<T>) {
    setBusy(true); setError(null);
    try { return await f(); } catch (e) { setError(e instanceof Error ? e.message.replaceAll('_',' ') : 'Something went wrong'); return null; }
    finally { setBusy(false); }
  }
  const values = (ids:readonly string[]) => ids.flatMap(id => conditionValues[id] ? [conditionValues[id]] : []);

  async function send(text:string) {
    if (!session) return;
    push({role:'you',text});
    const r = await run(() => api.say(session,text,loadOwner()));
    if (!r) return;
    setView(r.view);
    push({role:'doorfare',text:r.turn.text,label:r.turn.label,stop:r.turn.stop});
    if (r.turn.pending) setPending({p:r.turn.pending,text:r.turn.text});
    // Host tools: re-plan options appear in the re-plan panel; a preference waits for a tap.
    if (r.turn.recovery) { setRecovery(r.turn.recovery); document.getElementById('replan')?.scrollIntoView({behavior:'smooth',block:'start'}); }
    setPreference(r.turn.preference ?? null);
  }
  async function book(leg:CanvasLeg) {
    if (!session || leg.mode === 'walk' || leg.mode === 'personal_lift') return;
    const mode = leg.mode;
    const r = await run(() => api.book(session,mode));
    if (!r) return;
    setView(r.view);
    if (r.turn.pending) setPending({p:r.turn.pending,text:r.turn.text,mode});
    else push({role:'event',text:'That leg could not be marked booked right now'});
  }
  async function decide(yes:boolean) {
    if (!session || !pending) return;
    const held = pending; setPending(null);
    const r = await run(() => (yes ? api.confirm : api.decline)(session,held.p.approval));
    if (!r) return;
    setView(r.view);
    // Saving was a step towards marking a booking: continue to the lock the traveller asked for.
    if (yes && r.outcome.status === 'applied' && held.p.operation === 'create' && held.mode) {
      const again = await run(() => api.book(session,held.mode as Mode));
      if (again) { setView(again.view); if (again.turn.pending) setPending({p:again.turn.pending,text:again.turn.text,mode:held.mode}); }
    }
  }
  async function arrival(t:string|null) {
    if (!session) return;
    const r = await run(() => api.arrival(session,t));
    if (r) setView(r.view);
  }
  async function lab(ids:readonly string[], minutes:number|null) {
    if (!session) return;
    const r = await run(() => api.lab(session,values(ids),minutes));
    if (r) { setView(r.view); setConditions([...ids]); setDelay(minutes); }
  }
  async function replan(minutes:number) {
    if (!session) return;
    const r = await run(() => api.recover(session,minutes));
    if (r) { setView(r.view); setRecovery(r.recovery); }
  }
  async function pick(approval:string) {
    if (!session) return;
    const r = await run(() => api.recoverConfirm(session,approval));
    if (!r) return;
    setView(r.view); setRecovery(null);
    push({role:'event',text:r.outcome.status === 'applied' ? 'Plan updated. Your booked bus is unchanged.' : 'Nothing changed: '+r.outcome.code.replaceAll('_',' ')});
  }
  async function reportProgress(reports:readonly ClockReport[]) {
    if (!session) return;
    const r = await run(() => api.progress(session,reports));
    if (r) { setView(r.view); setProgress(r.progress); if (r.progress.recovery) setRecovery(r.progress.recovery); }
  }
  async function startTrip() {
    if (!session) return;
    const r = await run(() => api.activate(session));
    if (r) { setView(r.view); push({role:'event',text:r.outcome.status === 'rejected' ? 'Could not start: '+r.outcome.code.replaceAll('_',' ') : 'Trip started.'}); }
  }
  const jump = (id:string) => document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});

  return (
    <div className="space-y-6">
      <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:.35}} className="card flex flex-wrap items-center gap-4 overflow-hidden p-0">
        <img src="./images/mgbs-hyderabad.jpg" alt="" className="h-24 w-40 object-cover sm:w-56"/>
        <div className="min-w-0 flex-1 py-3 pr-4">
          <p className="text-[16px] font-semibold tracking-tight">One recorded night, replayed</p>
          <p className="text-[13px] text-mute">A real Panjagutta → CHRIST Central Campus journey from the research data. Save it, lock the bus, report a delay, re-plan, or ask the copilot.</p>
        </div>
        <div className="hidden gap-2 pr-5 md:flex">
          <button type="button" className="chip" onClick={() => jump('replan')}>Re-plan a delay</button>
          <button type="button" className="chip" onClick={() => jump('arrival')}>Early or late?</button>
          <button type="button" className="chip" onClick={() => document.getElementById('ask-lab')?.focus()}>Ask</button>
        </div>
      </motion.div>
      {error ? <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad ring-1 ring-bad/20">{error}</p> : null}
      {view ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-6">
            <Hero view={view} onReset={() => void arrival(null)} actions={null}/>
            <Ribbon view={view} onBook={l => void book(l)}/>
            <Replan view={view} busy={busy} result={recovery} onAsk={m => void replan(m)} onPick={a => void pick(a)} onStart={() => void startTrip()}
              progress={progress} onProgress={x => void reportProgress(x)}/>
            <RunningLate view={view} busy={busy} conditions={conditions}
              onReport={m => void lab(conditions,m)}
              onCondition={id => void lab(conditions.includes(id) ? conditions.filter(c => c !== id) : [...conditions,id],delay)}/>
            <ArrivalWhatIf view={view} busy={busy} onArrival={t => void arrival(t)}/>
            <p className="px-1 text-[12px] text-faint">{view.banner}. No live tracking, bookings or seat availability.</p>
          </div>
          <div className="space-y-6 xl:sticky xl:top-24 xl:self-start">
            {preference ? (
              <motion.div initial={{opacity:0,scale:.97}} animate={{opacity:1,scale:1}} className="card p-4" role="dialog" aria-label="Remember a preference">
                <p className="text-[13.5px] font-medium">Remember this preference on this server?</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn btn-primary flex-1 !py-2" onClick={() => void rememberPreference()}>Remember</button>
                  <button type="button" className="btn btn-secondary flex-1 !py-2" onClick={() => setPreference(null)}>Not now</button>
                </div>
              </motion.div>
            ) : null}
            <ChatCard id="ask-lab" messages={messages} busy={busy} provider={provider} onSend={m => void send(m)}/>
            <Checks view={view}/>
            <Fare view={view}/>
          </div>
        </div>
      ) : !error ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">{[0,1,2].map(i => <Skeleton key={i} className="h-48 w-full !rounded-2xl"/>)}</div>
          <Skeleton className="h-96 w-full !rounded-2xl"/>
        </div>
      ) : null}
      <ConfirmSheet pending={pending} onConfirm={() => void decide(true)} onDecline={() => void decide(false)}/>
    </div>
  );
}

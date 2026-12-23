import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { loadOwner, loadSession, storeOwner, storeSession } from './saved.ts';
import type { CanvasLeg, CanvasView, Condition, Pending } from './api.ts';
import { AskDock, ConfirmSheet } from './ask.tsx';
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
    <div className="mx-auto w-full max-w-[44rem] pb-40">
      <div className="mb-6 text-center">
        <p className="text-xs tracking-[.2em] text-faint uppercase">Sample night</p>
        <h1 className="serif mt-2 text-4xl">The recorded trip, replayed</h1>
        <p className="mt-2 text-sm text-mute">One real overnight journey from the research data. Try what-ifs, delays and the grounded copilot.</p>
      </div>
      {error ? <p role="alert" className="glass mb-4 px-5 py-3 text-sm text-bad">{error}</p> : null}
      {view ? (
        <motion.main className="space-y-5" initial="hidden" animate="show" variants={{hidden:{},show:{transition:{staggerChildren:.08}}}}>
          {[
            <Hero key="hero" view={view} onReset={() => void arrival(null)} actions={<>
              <button type="button" className="chip" onClick={() => jump('late')}>Running late?</button>
              <button type="button" className="chip" onClick={() => jump('arrival')}>Bus early or late?</button>
              <button type="button" className="chip" onClick={() => document.getElementById('ask')?.focus()}>Ask a question</button>
            </>}/>,
            <Ribbon key="ribbon" view={view} onBook={l => void book(l)}/>,
            <RunningLate key="late" view={view} busy={busy} conditions={conditions}
              onReport={m => void lab(conditions,m)}
              onCondition={id => void lab(conditions.includes(id) ? conditions.filter(c => c !== id) : [...conditions,id],delay)}/>,
 <Replan key="replan" view={view} busy={busy} result={recovery} onAsk={m => void replan(m)} onPick={a => void pick(a)} onStart={() => void startTrip()}
              progress={progress} onProgress={x => void reportProgress(x)}/>,
            <ArrivalWhatIf key="arrival" view={view} busy={busy} onArrival={t => void arrival(t)}/>,
            <div key="pair" className="grid gap-5 md:grid-cols-[1.25fr_1fr]"><Checks view={view}/><Fare view={view}/></div>
          ].map(node => (
            <motion.div key={node.key} variants={{hidden:{opacity:0,y:18},show:{opacity:1,y:0,transition:{duration:.6,ease:[0.22,1,0.36,1]}}}}>{node}</motion.div>
          ))}
          <p className="pt-2 text-center text-[11px] text-faint">{view.banner}. No live tracking, bookings or seat availability.</p>
        </motion.main>
      ) : !error ? <div className="grid h-[50vh] place-items-center"><span className="serif animate-pulse text-3xl text-mute">Loading the sample…</span></div> : null}
      {preference ? (
        <div className="glass fixed inset-x-4 bottom-28 z-40 mx-auto flex max-w-[44rem] flex-wrap items-center gap-3 px-5 py-3 text-sm" role="dialog" aria-label="Remember a preference">
          <span className="flex-1">Remember this preference on this server?</span>
          <button type="button" className="rounded-full bg-ember px-4 py-1.5 font-semibold text-[#1b0f0a]" onClick={() => void rememberPreference()}>Remember</button>
          <button type="button" className="chip" onClick={() => setPreference(null)}>Not now</button>
        </div>
      ) : null}
      <AskDock messages={messages} busy={busy} provider={provider} onSend={m => void send(m)}/>
      <ConfirmSheet pending={pending} onConfirm={() => void decide(true)} onDecline={() => void decide(false)}/>
    </div>
  );
}

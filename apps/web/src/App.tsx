import { MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import type { CanvasLeg, CanvasView, Condition, Pending } from './api.ts';
import { AskDock, ConfirmSheet } from './ask.tsx';
import type { Message } from './ask.tsx';
import { Shield } from './icons.tsx';
import { Hero, Ribbon } from './journey.tsx';
import { ArrivalWhatIf, RunningLate } from './late.tsx';
import { DoorToDoor } from './door.tsx';
import { PlanTrip } from './plan.tsx';
import { Checks, Fare } from './trust.tsx';

type Mode = 'metro'|'intercity_bus'|'local_bus';
const conditionValues:Readonly<Record<string,Condition>> = {luggage:{kind:'luggage',label:'carried'},weather:{kind:'weather',label:'rain'}};

export function App() {
  const [session,setSession] = useState<string|null>(null);
  const [provider,setProvider] = useState('');
  const [view,setView] = useState<CanvasView|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [pending,setPending] = useState<{p:Pending;text:string;mode?:Mode}|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const [conditions,setConditions] = useState<string[]>([]);
  const [delay,setDelay] = useState<number|null>(null);
  const [page,setPage] = useState<'door'|'plan'|'tonight'>('door');
  const next = useRef(1);
  const push = useCallback((m:Omit<Message,'id'>) => setMessages(ms => [...ms,{...m,id:next.current++}]),[]);

  useEffect(() => {
    api.open().then(r => {
      setSession(r.id); setProvider(r.provider); setView(r.view);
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
    const r = await run(() => api.say(session,text));
    if (!r) return;
    setView(r.view);
    push({role:'doorfare',text:r.turn.text,label:r.turn.label,stop:r.turn.stop});
    if (r.turn.pending) setPending({p:r.turn.pending,text:r.turn.text});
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
  const jump = (id:string) => document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});

  return (
    <MotionConfig reducedMotion="user">
      <div className="sky"><i/></div>
      <div className="grain"/>
      <div className="mx-auto w-full max-w-[44rem] px-4 pb-40 sm:px-6">
        <header className="flex items-center justify-between py-5">
          <a href="./" className="flex items-baseline gap-2" aria-label="DoorFare home">
            <span className="serif text-[1.9rem] leading-none italic">DoorFare</span>
            <span className="hidden text-[11px] text-faint sm:inline">door to door, overnight</span>
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[11px] text-mute" title="Planned from a recorded timetable. Boarding and seats are not checked.">
            <Shield className="text-ok"/><span className="hidden sm:inline">{view?.banner ?? 'Private schedule replay · boarding unverified'}</span>
            <span className="sm:hidden">Schedule replay · unverified</span>
          </span>
        </header>
        <nav aria-label="Mode" className="glass relative mx-auto mb-5 flex w-fit gap-1 !rounded-full p-1">
          {([['door','Door to door'],['plan','City trips'],['tonight','Sample night']] as const).map(([key,label]) => (
            <button key={key} type="button" onClick={() => setPage(key)} aria-pressed={page === key}
              className={'relative rounded-full px-4 py-2 text-sm transition sm:px-5 '+(page === key ? 'text-[#1b0f0a]' : 'text-mute hover:text-ink')}>
              {page === key ? <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-full bg-ember" transition={{type:'spring',stiffness:420,damping:34}}/> : null}
              <span className="relative">{label}</span>
            </button>
          ))}
        </nav>
        {page === 'door' ? <DoorToDoor/> : page === 'plan' ? <PlanTrip/> : <>
        {error ? <p role="alert" className="glass mb-4 px-5 py-3 text-sm text-bad">{error}</p> : null}
        {view ? (
          <motion.main className="space-y-5" initial="hidden" animate="show"
            variants={{hidden:{},show:{transition:{staggerChildren:.08}}}}>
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
              <ArrivalWhatIf key="arrival" view={view} busy={busy} onArrival={t => void arrival(t)}/>,
              <div key="pair" className="grid gap-5 md:grid-cols-[1.25fr_1fr]"><Checks view={view}/><Fare view={view}/></div>
            ].map(node => (
              <motion.div key={node.key} variants={{hidden:{opacity:0,y:18},show:{opacity:1,y:0,transition:{duration:.6,ease:[0.22,1,0.36,1]}}}}>{node}</motion.div>
            ))}
            <p className="pt-2 text-center text-[11px] text-faint">One recorded trip on the Hyderabad–Bengaluru corridor. No live tracking, bookings or seat availability.</p>
          </motion.main>
        ) : !error ? (
          <div className="grid h-[60vh] place-items-center"><span className="serif animate-pulse text-3xl text-mute">Planning your night…</span></div>
        ) : null}
        </>}
      </div>
      {page === 'tonight' ? <AskDock messages={messages} busy={busy} provider={provider} onSend={m => void send(m)}/> : null}
      <ConfirmSheet pending={pending} onConfirm={() => void decide(true)} onDecline={() => void decide(false)}/>
    </MotionConfig>
  );
}

import { MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import type { CanvasLeg, CanvasView, Condition, Pending } from './api.ts';
import { DelayLab, Discrepancy, FareLedger, LegList, PlanSummary, RouteStrip, ScoreGauge, Unknowns } from './canvas.tsx';
import { ConfirmSheet, Copilot } from './copilot.tsx';
import type { Message } from './copilot.tsx';
import { Moon, Shield, Sun, modeName } from './icons.tsx';

const conditionChoices:readonly {id:string;label:string;value:Condition}[] = [
  {id:'luggage',label:'Carrying luggage',value:{kind:'luggage',label:'carried'}},
  {id:'weather',label:'Rain',value:{kind:'weather',label:'rain'}},
  {id:'late_night',label:'Late night',value:{kind:'late_night',enabled:true}}
];

export function App() {
  const [session,setSession] = useState<string|null>(null);
  const [provider,setProvider] = useState('');
  const [view,setView] = useState<CanvasView|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [pending,setPending] = useState<{p:Pending;text:string}|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const [delay,setDelay] = useState<number|null>(null);
  const [conditions,setConditions] = useState<string[]>([]);
  const [reported,setReported] = useState('');
  const [dark,setDark] = useState(true);
  const [tab,setTab] = useState<'journey'|'copilot'>('journey');
  const next = useRef(1);
  const push = useCallback((m:Omit<Message,'id'>) => setMessages(ms => [...ms,{...m,id:next.current++}]),[]);

  useEffect(() => { document.documentElement.classList.toggle('dark',dark); },[dark]);
  useEffect(() => {
    api.open().then(r => {
      setSession(r.id); setProvider(r.provider); setView(r.view);
      push({role:'doorfare',text:'Hi. I plan with your recorded journey from Punjagutta to the CHRIST gate. Ask what-ifs, delays or feasibility; every number I quote comes from a checked tool result.',stop:'replied'});
    }).catch(() => setError('The local workspace server is not reachable. Start it with npm.cmd run workspace.'));
  },[push]);

  async function run<T>(f:() => Promise<T>) {
    setBusy(true); setError(null);
    try { return await f(); } catch (e) { setError(e instanceof Error ? e.message.replaceAll('_',' ') : 'request failed'); return null; }
    finally { setBusy(false); }
  }
  async function send(text:string) {
    if (!session) return;
    push({role:'you',text});
    const r = await run(() => api.say(session,text));
    if (!r) return;
    setView(r.view);
    push({role:'doorfare',text:r.turn.text,label:r.turn.label,stop:r.turn.stop,tools:r.turn.tools});
    if (r.turn.pending) setPending({p:r.turn.pending,text:r.turn.text});
  }
  async function decide(yes:boolean) {
    if (!session || !pending) return;
    const held = pending; setPending(null);
    const r = await run(() => (yes ? api.confirm : api.decline)(session,held.p.approval));
    if (!r) return;
    setView(r.view);
    const verb = r.outcome.status === 'applied' ? (held.p.operation === 'create' ? 'Itinerary saved' : 'Leg locked')
      : r.outcome.status === 'declined' ? 'Declined · nothing changed' : 'Not applied · '+r.outcome.code.replaceAll('_',' ');
    push({role:'event',text:verb+' · revision '+r.view.revision});
  }
  async function toggle(id:string) {
    if (!session) return;
    const on = conditions.includes(id) ? conditions.filter(c => c !== id) : [...conditions,id];
    const r = await run(() => api.lab(session,conditionChoices.filter(c => on.includes(c.id)).map(c => c.value),view?.reportedDelaySeconds != null ? Number(reported) : null));
    if (r) { setConditions(on); setView(r.view); }
  }
  // Preview only: the server simulates the reported delay; nothing is written to the itinerary.
  async function report(clear:boolean) {
    if (!session) return;
    const minutes = clear ? null : Number(reported);
    if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 240)) { setError('Enter whole minutes from 1 to 240'); return; }
    const r = await run(() => api.lab(session,conditionChoices.filter(c => conditions.includes(c.id)).map(c => c.value),minutes));
    if (!r) return;
    setView(r.view);
    if (clear) { setReported(''); setDelay(null); } else setDelay(r.view.reportedDelaySeconds);
  }
  function lock(leg:CanvasLeg) {
    void send(view?.saved ? 'I booked the '+modeName[leg.mode].toLowerCase()+', lock it' : 'Save this journey');
    setTab('copilot');
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-panel/80 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden><rect width="32" height="32" rx="9" fill="var(--ink)"/>
              <motion.path d="M7 22 L13 12 L19 18 L25 9" stroke="var(--accent)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round"
                initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1}}/></svg>
            <div><h1 className="text-[15px] leading-4 font-bold tracking-tight">DoorFare</h1>
              <p className="text-[11px] text-muted">Hyderabad → Bengaluru · door to door</p></div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-warn/40 bg-warn/10 px-3 py-1 text-[11px] font-medium text-warn sm:inline-flex">
              <Shield/>{view?.banner ?? 'Private schedule replay · boarding unverified'}</span>
            {view ? <span className="num hidden rounded-full bg-panel-2 px-2.5 py-1 text-[11px] text-ink-2 md:inline">revision {view.revision}</span> : null}
            <button type="button" onClick={() => setDark(d => !d)} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-2">{dark ? <Sun/> : <Moon/>}</button>
          </div>
        </header>
        <p className="border-b border-warn/30 bg-warn/10 px-4 py-1 text-center text-[11px] text-warn sm:hidden">{view?.banner ?? 'Private schedule replay · boarding unverified'}</p>
        <nav className="flex border-b border-line lg:hidden" aria-label="View">
          {(['journey','copilot'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
              className={'flex-1 py-2 text-sm capitalize ' + (tab === t ? 'border-b-2 border-accent font-semibold' : 'text-muted')}>{t}</button>
          ))}
        </nav>
        {error ? <p role="alert" className="bg-bad/15 px-4 py-2 text-sm text-bad">{error}</p> : null}
        <main className="grid min-h-0 flex-1 lg:grid-cols-[minmax(340px,38%)_1fr]">
          <aside className={'min-h-0 border-r border-line bg-panel ' + (tab === 'copilot' ? 'flex' : 'hidden') + ' flex-col lg:flex'}>
            <Copilot messages={messages} busy={busy} provider={provider} onSend={m => void send(m)}/>
          </aside>
          <div className={'scroll-thin min-h-0 overflow-y-auto ' + (tab === 'journey' ? 'block' : 'hidden') + ' lg:block'}>
            {view ? (
              <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
                <PlanSummary view={view}/>
                <RouteStrip view={view}/>
                <Unknowns items={view.unknowns}/>
                <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
                  <div className="space-y-4">
                    <div className="card space-y-3 p-4">
                      <DelayLab view={view} delay={delay} setDelay={setDelay} adjusted={conditions.length > 0}/>
                      <form className="flex flex-wrap items-center gap-2 border-t border-line pt-3" onSubmit={e => { e.preventDefault(); void report(false); }}>
                        <label htmlFor="reported" className="text-xs font-semibold">Running late? Report a delay</label>
                        <input id="reported" inputMode="numeric" value={reported} onChange={e => setReported(e.target.value.replace(/[^0-9]/g,''))}
                          maxLength={3} placeholder="min" aria-describedby="reported-note"
                          className="num w-16 rounded-lg border border-line bg-panel-2 px-2 py-1 text-sm focus:border-accent focus:outline-none"/>
                        <button type="submit" disabled={busy || !reported} className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-[#04201d] disabled:opacity-40">Preview</button>
                        {view.reportedDelaySeconds !== null ? <button type="button" onClick={() => void report(true)} className="rounded-lg border border-line px-3 py-1 text-xs">Clear</button> : null}
                        <span id="reported-note" className="text-[10px] text-muted">simulated by the checker · preview only, nothing changes</span>
                      </form>
                      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <span className="text-xs font-semibold">Conditions</span>
                        {conditionChoices.map(c => (
                          <button key={c.id} type="button" aria-pressed={conditions.includes(c.id)} onClick={() => void toggle(c.id)} disabled={busy}
                            className={'rounded-full border px-2.5 py-1 text-xs ' + (conditions.includes(c.id) ? 'border-warn bg-warn/15 text-warn' : 'border-line text-ink-2')}>{c.label}</button>
                        ))}
                        <span className="text-[10px] text-muted">assumed rules (decision 0017), shown beside the original</span>
                      </div>
                    </div>
                    <LegList legs={view.legs} onLock={lock}/>
                  </div>
                  <div className="space-y-4">
                    {view.feasibility ? <ScoreGauge f={view.feasibility}/> : null}
                    {view.discrepancy ? <Discrepancy d={view.discrepancy}/> : null}
                    <FareLedger view={view}/>
                    {view.alternatives.length ? (
                      <div className="card p-4">
                        <h3 className="mb-2 text-sm font-semibold">Later departures</h3>
                        <ul className="space-y-1 text-xs">{view.alternatives.map((a,i) => (
                          <li key={i} className="flex justify-between"><span className="num">{a.route}</span>
                            <span className="num text-ink-2">{a.departure} → gate {a.gate}</span></li>))}</ul>
                      </div>
                    ) : null}
                  </div>
                </div>
                <details className="card p-4 text-xs text-ink-2">
                  <summary className="cursor-pointer text-sm font-semibold text-ink">Checked explanation (core replay text)</summary>
                  <ul className="mt-2 space-y-1">{view.journeyText.filter(Boolean).map((l,i) => <li key={i}>{l}</li>)}</ul>
                </details>
                <p className="pb-4 text-center text-[11px] text-muted">Schedule replay on one corridor. No live data, bookings or seat availability.</p>
              </div>
            ) : <div className="grid h-full place-items-center text-sm text-muted">{error ? '' : 'Loading the recorded journey…'}</div>}
          </div>
        </main>
        <ConfirmSheet pending={pending?.p ?? null} text={pending?.text ?? ''} onConfirm={() => void decide(true)} onDecline={() => void decide(false)}/>
      </div>
    </MotionConfig>
  );
}

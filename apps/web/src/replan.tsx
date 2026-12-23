import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { CanvasView, ClockReport, ProgressView, RecoveryView } from './api.ts';
import { Alert, Check, Lock } from './icons.tsx';

const ease = [0.22, 1, 0.36, 1] as const;

// "Re-plan for a late bus" (decision 0014). The server proposes; the traveller picks one option and
// that is the only thing that changes the saved plan. The booked bus is never moved. Every time,
// duration and fare here is a server string.
export function Replan({view,busy,result,progress,onAsk,onPick,onStart,onProgress}:{view:CanvasView;busy:boolean;result:RecoveryView|null;
  progress:ProgressView|null;onAsk:(minutes:number)=>void;onPick:(approval:string)=>void;onStart:()=>void;onProgress:(reports:readonly ClockReport[])=>void}) {
  const [custom,setCustom] = useState('');
  const [reports,setReports] = useState<ClockReport[]>([]);
  const [leg,setLeg] = useState('a'), [event,setEvent] = useState<'started'|'finished'>('started'), [time,setTime] = useState('');
  const legName = (key:string) => { const l = view.legs.find(x => x.key === key); return l ? (l.mode === 'walk' ? 'Walk to '+l.to : (l.service ?? l.mode.replaceAll('_',' '))+' to '+l.to) : key; };
  const report = () => { if (!/^\d{2}:\d{2}$/.test(time)) return; const next = [...reports,{leg,event,time}]; setReports(next); onProgress(next); };
  if (!view.saved) return (
    <section className="glass p-6 sm:p-8" aria-labelledby="replan-title">
      <h2 id="replan-title" className="serif text-3xl">Re-plan around a delay</h2>
      <p className="mt-2 text-sm text-mute">Save the journey first (or mark a leg as booked). A re-plan only ever changes a saved plan, and only after you confirm.</p>
    </section>
  );
  return (
    <section id="replan" className="glass p-6 sm:p-8" aria-labelledby="replan-title">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="replan-title" className="serif text-3xl">Re-plan around a delay</h2>
        {view.active
          ? <span className="rounded-full border border-ok/40 px-3 py-1 text-xs text-ok">Trip started</span>
          : <button type="button" className="chip" disabled={busy} onClick={onStart}>Start trip</button>}
      </div>
      {view.recovered ? (
        <p className="mt-3 flex items-start gap-2 text-[15px]"><Check className="mt-1 shrink-0 text-ok"/>
          <span>Re-planned: take <b className="text-dawn">{view.recovered.service}</b> at {view.recovered.departure}, at the gate by <b>{view.recovered.gate}</b>.</span></p>
      ) : null}
      <p className="mt-2 text-sm text-mute">How late is the overnight bus? We find the next city buses that still work. <Lock className="inline text-ember"/> Your booked bus stays exactly as it is.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Minutes the overnight bus is late">
        {[5,10,20,40].map(m => <button key={m} type="button" className="chip" disabled={busy} onClick={() => onAsk(m)}>{m} min late</button>)}
        <form className="flex items-center gap-1.5" onSubmit={e => { e.preventDefault(); const n = Number(custom); if (n >= 1 && n <= 360) onAsk(n); }}>
          <label htmlFor="replan-min" className="sr-only">Other minutes late</label>
          <input id="replan-min" inputMode="numeric" maxLength={3} value={custom} placeholder="other"
            onChange={e => setCustom(e.target.value.replace(/[^0-9]/g,''))}
            className="w-20 rounded-full border border-line bg-transparent px-3 py-1.5 text-sm placeholder:text-faint focus:border-ember focus:outline-none"/>
          {custom ? <button type="submit" className="chip">re-plan</button> : null}
        </form>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <p className="text-sm text-mute">On the way? Tell us where you are. No location is used: just the leg and the time.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="p-event" className="sr-only">Started or finished</label>
          <select id="p-event" value={event} onChange={e => setEvent(e.target.value as 'started'|'finished')} className="rounded-full border border-line bg-transparent px-3 py-1.5 [color-scheme:dark]">
            <option value="started">I started</option><option value="finished">I finished</option></select>
          <label htmlFor="p-leg" className="sr-only">Leg</label>
          <select id="p-leg" value={leg} onChange={e => setLeg(e.target.value)} className="max-w-[16rem] rounded-full border border-line bg-transparent px-3 py-1.5 [color-scheme:dark]">
            {view.legs.map(l => <option key={l.key} value={l.key}>{legName(l.key)}</option>)}</select>
          <label htmlFor="p-time" className="sr-only">At</label>
          <input id="p-time" type="time" value={time} onChange={e => setTime(e.target.value)} className="rounded-full border border-line bg-transparent px-3 py-1.5 [color-scheme:dark]"/>
          <button type="button" className="chip" disabled={busy || !time} onClick={report}>I'm here</button>
          {reports.length ? <button type="button" className="text-xs text-faint hover:text-ink" onClick={() => { setReports([]); }}>clear ({reports.length})</button> : null}
        </div>
        {progress ? (
          <p className={'mt-3 flex items-start gap-2 text-[15px] '+(progress.bookedBusAtRisk ? 'text-bad' : '')} aria-live="polite">
            {progress.status === 'behind' || progress.bookedBusAtRisk ? <Alert className="mt-1 shrink-0 text-warn"/> : <Check className="mt-1 shrink-0 text-ok"/>}
            <span>{progress.text} <span className="text-faint">· {progress.pace}</span></span></p>
        ) : null}
      </div>
      <AnimatePresence mode="wait">
        {result ? (
          <motion.div key={result.delay+result.code} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}}
            transition={{duration:.35,ease}} className="mt-5" aria-live="polite">
            <p className="flex items-start gap-2 text-[15px]">
              {result.code === 'no_change_needed' ? <Check className="mt-1 shrink-0 text-ok"/> : <Alert className="mt-1 shrink-0 text-warn"/>}
              <span>{result.text}</span></p>
            {result.options.length ? (
              <ol className="mt-4 space-y-2">
                {result.options.map(o => (
                  <li key={o.approval} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-white/[.03] px-4 py-3">
                    <span className="serif text-2xl leading-none">{o.departure}</span>
                    <span className="text-sm"><b className="text-dawn">{o.route}</b> · gate by {o.gate} · {o.later} later · {o.fare}</span>
                    <button type="button" className="ml-auto rounded-full bg-ember px-4 py-1.5 text-sm font-semibold text-[#1b0f0a] disabled:opacity-50"
                      disabled={busy} onClick={() => onPick(o.approval)}>Switch to this bus</button>
                  </li>
                ))}
              </ol>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

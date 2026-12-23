import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { CanvasView } from './api.ts';
import { Alert, Check, Clock } from './icons.tsx';

const ease = [0.22, 1, 0.36, 1] as const;

// "Running late?" — the checker simulates the reported delay; we only phrase its result.
export function RunningLate({view,busy,onReport,conditions,onCondition}:{view:CanvasView;busy:boolean;
  onReport:(minutes:number|null)=>void;conditions:readonly string[];onCondition:(id:string)=>void}) {
  const [which,setWhich] = useState(1);
  const [custom,setCustom] = useState('');
  const reported = view.reportedDelaySeconds;
  const transfer = view.transfers[which] ?? view.transfers[0];
  const gauge = (conditions.length ? transfer?.adjusted : null) ?? transfer?.original;
  const row = reported === null ? null : gauge?.rows.find(r => r.delaySeconds === reported) ?? null;
  const base = Math.max(gauge?.slackSeconds ?? 1,1);
  const left = row ? Math.max(row.slackSeconds,0) : gauge?.slackSeconds ?? 0;
  const broken = row?.kind === 'breaks';
  const send = (m:number|null) => { if (!busy) onReport(m); };
  return (
    <section id="late" className="glass p-6 sm:p-8" aria-labelledby="late-title">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="late-title" className="text-[17px] font-semibold tracking-tight">Running late?</h2>
        <div role="radiogroup" aria-label="Where the delay happens" className="flex gap-1 rounded-full border border-line p-1 text-xs">
          {view.transfers.map((t,i) => (
            <button key={t.key} type="button" role="radio" aria-checked={i === which} onClick={() => setWhich(i)}
              className={'rounded-full px-3 py-1 transition ' + (i === which ? 'bg-ink text-white' : 'text-mute hover:text-ink')}>
              {i === 0 ? 'Before the overnight bus' : 'Overnight bus is late'}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-mute">Tell us how late. We check the connection against the timetable.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Minutes late">
        {[5,10,15,30].map(m => (
          <button key={m} type="button" className="chip" aria-pressed={reported === m*60} disabled={busy} onClick={() => send(m)}>{m} min</button>
        ))}
        <form className="flex items-center gap-1.5" onSubmit={e => { e.preventDefault(); const n = Number(custom); if (n >= 1 && n <= 240) send(n); }}>
          <label htmlFor="custom-late" className="sr-only">Other minutes late</label>
          <input id="custom-late" inputMode="numeric" maxLength={3} value={custom} placeholder="other"
            onChange={e => setCustom(e.target.value.replace(/[^0-9]/g,''))}
            className="w-20 rounded-full border border-line bg-transparent px-3 py-1.5 text-sm placeholder:text-faint focus:border-ember focus:outline-none"/>
          {custom ? <button type="submit" className="chip">check</button> : null}
        </form>
        {reported !== null ? <button type="button" className="ml-auto text-xs text-faint hover:text-ink" onClick={() => { setCustom(''); send(null); }}>clear</button> : null}
      </div>

      <div className="mt-5" aria-live="polite">
        <div className="relative h-2 overflow-hidden rounded-full bg-sunk" role="img"
          aria-label={broken ? 'Connection missed' : 'Spare time: '+(row ? row.slackShort : gauge?.slackShort ?? 'unknown')}>
          <motion.div className="h-full rounded-full" style={{originX:0,background:broken ? 'var(--bad)' : gauge?.fragile ? 'linear-gradient(90deg,var(--ember),var(--warn))' : 'var(--ok)'}}
            initial={false} animate={{scaleX:broken ? 1 : Math.max(left/base,.015),opacity:broken ? .35 : 1}}
            transition={broken ? {type:'spring',stiffness:600,damping:14} : {duration:.6,ease}}/>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={(row?.delaySeconds ?? 'none')+String(which)+conditions.join()} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            exit={{opacity:0,y:-6}} transition={{duration:.35,ease}} className="mt-4">
            {!row ? (
              <p className="flex items-start gap-2 text-[15px]"><Clock className="mt-1 text-mute"/>
                <span>On time you have <b>{gauge?.slackShort}</b> to spare here. A delay longer than that misses the connection.</span></p>
            ) : broken ? (
              row.continuation ? (
                <div className="flex items-start gap-2">
                  <Alert className="mt-1.5 shrink-0 text-bad"/>
                  <div>
                    <p className="text-[17px] font-semibold leading-snug">You'd miss it. Take <span className="text-dawn">{row.continuation.route}</span> at {row.continuation.departure}.</p>
                    <p className="mt-1 text-sm text-mute">At the gate about <b className="text-ink">{row.gateShort}</b>{row.gateDelayShort ? <>, roughly {row.gateDelayShort} later than planned</> : null}.</p>
                  </div>
                </div>
              ) : <p className="flex items-start gap-2"><Alert className="mt-1 text-bad"/>You'd miss it, and no later bus is in our timetable.</p>
            ) : (
              <div className="flex items-start gap-2">
                <Check className="mt-1.5 shrink-0 text-ok"/>
                <div><p className="text-[17px] font-semibold leading-snug">You'll still make it.</p>
                  <p className="mt-1 text-sm text-mute">About <b className="text-ink">{row.slackShort}</b> to spare. Gate time unchanged{row.gateShort ? <> at {row.gateShort}</> : null}.</p></div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="text-xs text-faint">Walking slower?</span>
        {[['luggage','Carrying luggage'],['weather','Raining']].map(([id,label]) => (
          <button key={id} type="button" className="chip" aria-pressed={conditions.includes(id ?? '')} disabled={busy} onClick={() => onCondition(id ?? '')}>{label}</button>
        ))}
        <span className="text-[11px] text-faint">rough estimate, not measured</span>
      </div>
    </section>
  );
}

// "Bus arriving early or late?" — replans the onward connection for the arrival the traveller sees.
export function ArrivalWhatIf({view,busy,onArrival}:{view:CanvasView;busy:boolean;onArrival:(t:string|null)=>void}) {
  const [time,setTime] = useState('');
  return (
    <section id="arrival" className="glass p-6 sm:p-8" aria-labelledby="arr-title">
      <h2 id="arr-title" className="text-[17px] font-semibold tracking-tight">Bus arriving early or late?</h2>
      <p className="mt-1 text-sm text-mute">Enter when the overnight bus actually reaches Kempegowda. We pick the best city bus for it.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {['04:15','04:30','04:45','05:00'].map(t => (
          <button key={t} type="button" className="chip" aria-pressed={view.whatIf && view.arrival?.planning === t} disabled={busy} onClick={() => onArrival(t)}>{t}</button>
        ))}
        <form className="flex items-center gap-1.5" onSubmit={e => { e.preventDefault(); if (/^\d{2}:\d{2}$/.test(time)) onArrival(time); }}>
          <label htmlFor="arr-time" className="sr-only">Arrival time</label>
          <input id="arr-time" type="time" value={time} onChange={e => setTime(e.target.value)}
            className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm focus:border-ember focus:outline-none"/>
          <button type="submit" className="chip" disabled={busy || !time}>check</button>
        </form>
        {view.whatIf ? <button type="button" className="ml-auto text-xs text-faint hover:text-ink" onClick={() => onArrival(null)}>back to timetable</button> : null}
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={view.arrival?.planning ?? 'none'} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:.35,ease}}
          className="mt-4 text-[15px] leading-relaxed">
          {view.status !== 'recommended' ? 'No city bus in our timetable works for that arrival.' :
            view.whatIf ? <>Arriving <b>{view.arrival?.planning}</b>: take <b>{view.plan.service}</b> at <b>{view.plan.departure}</b>, gate <b className="text-warn">{view.plan.gate}</b>.</>
              : <>Timetabled arrival <b>{view.arrival?.planning}</b>: take <b>{view.plan.service}</b> at <b>{view.plan.departure}</b>, gate <b>{view.plan.gate}</b>.</>}
        </motion.p>
      </AnimatePresence>
      {view.comparison ? <p className="mt-2 text-xs text-faint">{view.comparison.replace(/\s*\[.*\]\s*$/,'')}</p> : null}
    </section>
  );
}

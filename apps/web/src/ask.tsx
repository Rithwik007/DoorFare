import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Pending } from './api.ts';
import { Chat, Lock, Send, Shield, Spark } from './icons.tsx';
import { Badge, ease } from './ui.tsx';

// The copilot as an inline card, and the confirmation dialog for saving or locking.
// Replies are rendered by the server from checked values; this file only lays them out.

export type Message = Readonly<{id:number;role:'you'|'doorfare'|'event';text:string;label?:'recorded'|'what-if';stop?:string}>;
const ideas = ['When should I leave?','What if my bus reaches at 04:30?','My bus is running 10 min late','What if I miss the city bus?','How much will it cost?'];

// Scenario values carry the renderer's per-value marker. Show one label per message instead.
function marked(text:string) {
  const adjusted = text.includes('what-if adjusted · ');
  const scenario = adjusted || text.includes('what-if · ');
  const clean = text.replaceAll('what-if adjusted · ','').replaceAll('what-if · ','');
  return <>{scenario ? <span className="mb-1 block w-fit"><Badge tone="warn">{adjusted ? 'estimate with your conditions' : 'what-if'}</Badge></span> : null}{clean}</>;
}

export function ChatCard({messages,busy,provider,onSend,suggestions = ideas,id = 'ask'}:{messages:readonly Message[];busy:boolean;provider:string;
  onSend:(m:string)=>void;suggestions?:readonly string[];id?:string}) {
  const [draft,setDraft] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current; if (b) b.scrollTo({top:b.scrollHeight,behavior:'smooth'}); },[messages.length,busy]);
  const send = (m:string) => { if (!m.trim() || busy) return; onSend(m.trim()); setDraft(''); };
  return (
    <motion.section initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.45,delay:.3,ease}} className="card flex flex-col overflow-hidden" aria-label="Ask DoorFare">
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-ember-soft text-dawn"><Spark/></span>
        <div className="min-w-0 flex-1"><h2 className="text-[15px] font-semibold">Ask DoorFare</h2><p className="truncate text-[12.5px] text-mute">{provider}</p></div>
      </header>
      <div ref={box} className="max-h-[22rem] min-h-[9rem] space-y-3 overflow-y-auto bg-sunk/60 px-4 py-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center py-4 text-center text-[12.5px] text-mute"><Chat className="mb-2 text-[20px] text-faint"/>Ask in your own words. Answers use only checked times and fares.</div>
        ) : null}
        {messages.map(m => (
          <motion.div key={m.id} initial={{opacity:0,y:8,scale:.98}} animate={{opacity:1,y:0,scale:1}} transition={{duration:.25,ease}}
            className={m.role === 'you' ? 'flex justify-end' : m.role === 'event' ? 'flex justify-center' : 'flex'}>
            {m.role === 'event' ? <span className="rounded-full bg-surface px-3 py-1 text-[11.5px] text-mute ring-1 ring-line">{m.text}</span> : (
              <div className={'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed '+
                (m.role === 'you' ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-surface ring-1 ring-line')}>
                <p>{marked(m.text)}</p>
                {m.stop && m.stop !== 'replied' && m.stop !== 'confirmation_needed' ? (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-faint"><Shield/>checked explanation</p>) : null}
                {m.stop === 'confirmation_needed' ? <p className="mt-1 flex items-center gap-1 text-[11px] text-warn"><Lock/>waiting for your confirmation</p> : null}
              </div>
            )}
          </motion.div>
        ))}
        {busy ? <div className="flex gap-1 px-1" aria-label="Thinking">{[0,1,2].map(i => (
          <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-mute" animate={{opacity:[.25,1,.25]}} transition={{repeat:Infinity,duration:1,delay:i*.15}}/>))}</div> : null}
      </div>
      <div className="flex gap-1.5 overflow-x-auto border-t border-line px-3 py-2.5 scrollbar-none">
        {suggestions.map(p => <button key={p} type="button" onClick={() => send(p)} disabled={busy} className="chip shrink-0 !text-[12px]">{p}</button>)}
      </div>
      <form onSubmit={e => { e.preventDefault(); send(draft); }} className="flex items-center gap-2 border-t border-line p-2.5">
        <label htmlFor={id} className="sr-only">Ask DoorFare</label>
        <input id={id} value={draft} onChange={e => setDraft(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ask about tonight's trip…"
          className="field !border-transparent !shadow-none focus:!border-transparent focus:!shadow-none"/>
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Send" className="btn btn-primary !h-10 !w-10 !p-0"><Send/></button>
      </form>
    </motion.section>
  );
}

export function ConfirmSheet({pending,onConfirm,onDecline}:{pending:{p:Pending;text:string;mode?:string}|null;onConfirm:()=>void;onDecline:()=>void}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (pending) first.current?.focus(); },[pending]);
  const create = pending?.p.operation === 'create';
  return (
    <AnimatePresence>
      {pending ? (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f1222]/45 backdrop-blur-[2px] sm:items-center sm:p-6"
          initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onKeyDown={e => { if (e.key === 'Escape') onDecline(); }}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="sheet-title" className="w-full max-w-md rounded-t-2xl bg-surface p-6 shadow-2xl sm:rounded-2xl"
            initial={{y:60,opacity:0,scale:.98}} animate={{y:0,opacity:1,scale:1}} exit={{y:60,opacity:0}} transition={{type:'spring',stiffness:380,damping:32}}>
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-ember-soft text-[18px] text-dawn"><Lock/></span>
            <h2 id="sheet-title" className="mt-4 text-[18px] font-semibold tracking-tight">{create ? 'Save this trip first?' : 'Keep this leg fixed?'}</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-mute">
              {create ? 'To mark a booking, DoorFare first saves this trip as yours. Nothing is booked or paid.'
                : 'DoorFare will treat this service and departure as booked, and future re-plans will never move it. Nothing is booked or checked with the operator.'}
            </p>
            <div className="mt-6 flex gap-3">
              <button ref={first} type="button" onClick={onDecline} className="btn btn-secondary flex-1">Not now</button>
              <button type="button" onClick={onConfirm} className="btn btn-primary flex-1">{create ? 'Save trip' : 'Yes, keep it fixed'}</button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

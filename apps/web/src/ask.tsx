import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Pending } from './api.ts';
import { Lock, Send, Shield, Spark } from './icons.tsx';

export type Message = Readonly<{id:number;role:'you'|'doorfare'|'event';text:string;label?:'recorded'|'what-if';stop?:string}>;
const ease = [0.22, 1, 0.36, 1] as const;
const ideas = ['When should I leave?','What if my bus reaches at 04:30?','What if I miss the city bus?','How much will it cost?','Why is the transfer tight?'];

// Scenario values carry the renderer's per-value marker. Show one label per message instead.
function marked(text:string) {
  const adjusted = text.includes('what-if adjusted · ');
  const scenario = adjusted || text.includes('what-if · ');
  const clean = text.replaceAll('what-if adjusted · ','').replaceAll('what-if · ','');
  return <>{scenario ? <span className="mb-1 block w-fit rounded-full bg-warn/15 px-2 text-[10px] text-warn">{adjusted ? 'estimate with your conditions' : 'what-if'}</span> : null}{clean}</>;
}

export function AskDock({messages,busy,provider,onSend,suggestions = ideas}:{messages:readonly Message[];busy:boolean;provider:string;
  onSend:(m:string)=>void;suggestions?:readonly string[]}) {
  const [open,setOpen] = useState(false);
  const [draft,setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) end.current?.scrollIntoView({behavior:'smooth',block:'end'}); },[messages.length,busy,open]);
  const send = (m:string) => { if (!m.trim() || busy) return; setOpen(true); onSend(m.trim()); setDraft(''); };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-3 sm:pb-5">
      <div className="pointer-events-auto w-full max-w-[44rem]">
        <AnimatePresence>
          {open ? (
            <motion.section aria-label="Conversation with DoorFare" initial={{opacity:0,y:20,scale:.98}} animate={{opacity:1,y:0,scale:1}}
              exit={{opacity:0,y:20,scale:.98}} transition={{duration:.35,ease}} className="glass mb-2 flex max-h-[min(60vh,32rem)] flex-col overflow-hidden !bg-[#17132e]/85">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <p className="flex items-center gap-2 text-sm"><Spark className="text-ember"/>Ask DoorFare <span className="text-xs text-faint">{provider}</span></p>
                <button type="button" onClick={() => setOpen(false)} className="text-xs text-faint hover:text-ink" aria-label="Close conversation">close</button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
                {messages.map(m => (
                  <motion.div key={m.id} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.25}}
                    className={m.role === 'you' ? 'flex justify-end' : m.role === 'event' ? 'flex justify-center' : 'flex'}>
                    {m.role === 'event' ? <span className="rounded-full bg-white/[.06] px-3 py-1 text-[11px] text-mute">{m.text}</span> : (
                      <div className={'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed ' +
                        (m.role === 'you' ? 'rounded-br-md bg-ember text-[#1b0f0a]' : 'rounded-bl-md bg-white/[.06]')}>
                        <p>{marked(m.text)}</p>
                        {m.stop && m.stop !== 'replied' && m.stop !== 'confirmation_needed' ? (
                          <p className="mt-1 flex items-center gap-1 text-[10px] text-faint"><Shield/>checked explanation</p>) : null}
                        {m.stop === 'confirmation_needed' ? <p className="mt-1 flex items-center gap-1 text-[10px] text-warn"><Lock/>waiting for your confirmation</p> : null}
                      </div>
                    )}
                  </motion.div>
                ))}
                {busy ? <div className="flex gap-1 px-1" aria-label="Thinking">{[0,1,2].map(i => (
                  <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-mute" animate={{opacity:[.25,1,.25]}} transition={{repeat:Infinity,duration:1,delay:i*.15}}/>))}</div> : null}
                <div ref={end}/>
              </div>
              <div className="flex gap-1.5 overflow-x-auto px-3 pb-2">
                {suggestions.map(p => <button key={p} type="button" onClick={() => send(p)} disabled={busy} className="chip shrink-0 text-xs">{p}</button>)}
              </div>
            </motion.section>
          ) : null}
        </AnimatePresence>
        <form onSubmit={e => { e.preventDefault(); send(draft); }} className="glass flex items-center gap-2 !rounded-full p-1.5 pl-5 focus-within:border-ember/60">
          <Spark className="shrink-0 text-ember"/>
          <label htmlFor="ask" className="sr-only">Ask DoorFare</label>
          <input id="ask" ref={input} value={draft} onChange={e => setDraft(e.target.value)} onFocus={() => messages.length > 1 && setOpen(true)}
            maxLength={500} autoComplete="off" placeholder="Ask about tonight's trip…"
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] placeholder:text-faint focus:outline-none focus-visible:outline-none"/>
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Send"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ember text-[#1b0f0a] transition hover:scale-105 disabled:opacity-40"><Send/></button>
        </form>
      </div>
    </div>
  );
}

export function ConfirmSheet({pending,onConfirm,onDecline}:{pending:{p:Pending;text:string;mode?:string}|null;onConfirm:()=>void;onDecline:()=>void}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (pending) first.current?.focus(); },[pending]);
  const create = pending?.p.operation === 'create';
  return (
    <AnimatePresence>
      {pending ? (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onKeyDown={e => { if (e.key === 'Escape') onDecline(); }}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="sheet-title" className="glass w-full max-w-md !rounded-b-none !bg-[#1b1636]/95 p-6 sm:!rounded-b-[24px]"
            initial={{y:80,opacity:0}} animate={{y:0,opacity:1}} exit={{y:80,opacity:0}} transition={{type:'spring',stiffness:340,damping:30}}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-ember/15 text-ember"><Lock/></span>
            <h2 id="sheet-title" className="serif mt-3 text-3xl">{create ? 'Save this trip first?' : 'Keep this leg fixed?'}</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">
              {create ? 'To mark a booking, DoorFare first saves this trip as yours. Nothing is booked or paid.'
                : 'DoorFare will treat this service and departure as booked, and future replans will never move it. Nothing is booked or checked with the operator.'}
            </p>
            <div className="mt-6 flex gap-2">
              <button ref={first} type="button" onClick={onDecline} className="flex-1 rounded-full border border-line px-4 py-3 text-sm hover:bg-white/[.05]">Not now</button>
              <button type="button" onClick={onConfirm} className="flex-1 rounded-full bg-ember px-4 py-3 text-sm font-semibold text-[#1b0f0a] hover:brightness-110">
                {create ? 'Save trip' : 'Yes, keep it fixed'}</button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

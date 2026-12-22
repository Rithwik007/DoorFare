import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Pending } from './api.ts';
import { Check, Lock, Send, Shield, Spark } from './icons.tsx';

export type Message = Readonly<{id:number;role:'you'|'doorfare'|'event';text:string;label?:'recorded'|'what-if';
  stop?:string;tools?:readonly string[]}>;

const prompts = ['When do I leave?','What if I arrive at 04:30?','And at 04:30:01?','Back to the recorded plan',
  'What if the bus is delayed?','What if I miss it?','Is it feasible?','Save this journey','I booked the intercity bus, lock it'];

// The renderer prefixes scenario values with a what-if marker. Show the marker as a pill.
function marked(text:string) {
  return text.split(/(what-if adjusted · |what-if · )/).map((part,i) => part.startsWith('what-if')
    ? <span key={i} className="mr-0.5 rounded bg-warn/15 px-1 text-[10px] font-medium text-warn align-middle">{part.includes('adjusted') ? 'adjusted' : 'what-if'}</span>
    : <span key={i}>{part}</span>);
}

function Badge({stop}:{stop:string}) {
  if (stop === 'replied') return <span className="inline-flex items-center gap-1 text-[10px] text-accent"><Check/>grounded in tool facts</span>;
  if (stop === 'confirmation_needed') return <span className="inline-flex items-center gap-1 text-[10px] text-warn"><Lock/>needs your confirmation</span>;
  return <span className="inline-flex items-center gap-1 text-[10px] text-muted" title={stop}><Shield/>checked explanation · {stop.split(':')[0]?.replaceAll('_',' ')}</span>;
}

export function Copilot({messages,busy,provider,onSend}:{messages:readonly Message[];busy:boolean;provider:string;onSend:(m:string)=>void}) {
  const [draft,setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({behavior:'smooth',block:'end'}); },[messages.length,busy]);
  const send = (m:string) => { if (!m.trim() || busy) return; onSend(m.trim()); setDraft(''); };
  return (
    <section className="flex h-full min-h-0 flex-col" aria-label="Copilot conversation">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent-soft text-accent"><Spark/></span>
          <div><p className="text-sm font-semibold leading-4">Copilot</p><p className="text-[11px] text-muted">{provider}</p></div>
        </div>
        <span className="text-[10px] text-muted">replies quote tool facts only</span>
      </div>
      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        <AnimatePresence initial={false}>
          {messages.map(m => (
            <motion.div key={m.id} layout initial={{opacity:0,y:8,scale:.98}} animate={{opacity:1,y:0,scale:1}} transition={{duration:.22}}
              className={m.role === 'you' ? 'flex justify-end' : m.role === 'event' ? 'flex justify-center' : 'flex justify-start'}>
              {m.role === 'event' ? (
                <span className="rounded-full bg-panel-2 px-3 py-1 text-[11px] text-ink-2">{m.text}</span>
              ) : (
                <div className={'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ' +
                  (m.role === 'you' ? 'rounded-br-md bg-accent text-[#04201d]' : 'card rounded-bl-md')}>
                  {m.label === 'what-if' && m.role === 'doorfare' ? <span className="mb-1 inline-block rounded-full bg-warn/15 px-1.5 text-[10px] font-medium text-warn">what-if</span> : null}
                  <p>{marked(m.text)}</p>
                  {m.stop ? <div className="mt-1.5 flex flex-wrap items-center gap-2"><Badge stop={m.stop}/>
                    {m.tools?.length ? <span className="text-[10px] text-muted">tools: {m.tools.join(', ')}</span> : null}</div> : null}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {busy ? (
          <div className="flex gap-1 px-1" aria-label="Thinking">
            {[0,1,2].map(i => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-muted" animate={{opacity:[.3,1,.3]}}
              transition={{repeat:Infinity,duration:1,delay:i*.15}}/>)}
          </div>
        ) : null}
        <div ref={end}/>
      </div>
      <div className="border-t border-line p-3">
        <div className="scroll-thin mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {prompts.map(p => (
            <button key={p} type="button" onClick={() => send(p)} disabled={busy}
              className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-ink-2 transition hover:border-accent hover:text-accent disabled:opacity-50">{p}</button>
          ))}
        </div>
        <form onSubmit={e => { e.preventDefault(); send(draft); }} className="flex items-center gap-2">
          <label htmlFor="ask" className="sr-only">Ask about your journey</label>
          <input id="ask" value={draft} onChange={e => setDraft(e.target.value)} maxLength={500} autoComplete="off"
            placeholder="Ask: what if I reach Kempegowda at 04:30?"
            className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm placeholder:text-muted focus:border-accent focus:outline-none"/>
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Send"
            className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-[#04201d] transition disabled:opacity-40"><Send/></button>
        </form>
      </div>
    </section>
  );
}

export function ConfirmSheet({pending,text,onConfirm,onDecline}:{pending:Pending|null;text:string;onConfirm:()=>void;onDecline:()=>void}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (pending) first.current?.focus(); },[pending]);
  return (
    <AnimatePresence>
      {pending ? (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onKeyDown={e => { if (e.key === 'Escape') onDecline(); }}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="sheet-title"
            className="card w-full max-w-md rounded-b-none p-5 sm:rounded-b-[14px]"
            initial={{y:60,opacity:0}} animate={{y:0,opacity:1}} exit={{y:60,opacity:0}} transition={{type:'spring',stiffness:380,damping:30}}>
            <div className="mb-3 flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-warn/15 text-warn"><Lock/></span>
              <h2 id="sheet-title" className="text-base font-semibold">{pending.operation === 'create' ? 'Save this itinerary?' : 'Lock this leg?'}</h2>
            </div>
            <p className="text-sm text-ink-2">{text}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-panel-2 p-3 text-xs">
              <div><dt className="text-muted">Draft score</dt><dd className="num text-base font-semibold">{pending.score}</dd></div>
              <div><dt className="text-muted">Verdict</dt><dd className="font-medium">{pending.verdict.replaceAll('_',' ')}</dd></div>
              <div><dt className="text-muted">Locks</dt><dd className="num text-base font-semibold">{pending.lockedBefore} → {pending.lockedAfter}</dd></div>
            </dl>
            <p className="mt-3 text-[11px] text-muted">Nothing is booked, paid or checked with an operator. Declining leaves the itinerary revision unchanged.</p>
            <div className="mt-4 flex gap-2">
              <button ref={first} type="button" onClick={onDecline} className="flex-1 rounded-xl border border-line px-4 py-2.5 text-sm font-medium">Decline</button>
              <button type="button" onClick={onConfirm} className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#04201d]">Confirm</button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

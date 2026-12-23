import { AnimatePresence, motion } from 'motion/react';
import type { CanvasLeg, CanvasView } from './api.ts';
import { Lock, Moon, modeIcon } from './icons.tsx';

// Every time and amount below is a string from the server's canvas view (core formatted).
// `display` is the conservative minute-level reading; exact clocks are in the title tooltip.

const ease = [0.22, 1, 0.36, 1] as const;
const modeWords = {walk:'Walk', metro:'Metro', intercity_bus:'Overnight bus', local_bus:'City bus', personal_lift:'Lift'} as const;
const modeVar = {walk:'var(--walk)', metro:'var(--metro)', intercity_bus:'var(--intercity)', local_bus:'var(--local)', personal_lift:'var(--walk)'} as const;

export function Hero({view,onReset,actions}:{view:CanvasView;onReset:()=>void;actions:React.ReactNode}) {
  const leave = view.legs[0]?.depart;
  const gate = view.legs.at(-1)?.arrive;
  return (
    <section className="glass relative overflow-hidden px-6 pt-6 pb-5 sm:px-9 sm:pt-8" aria-labelledby="hero-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="hero-title" className="text-[13px] tracking-wide text-mute">Hyderabad <span className="text-faint">→</span> Bengaluru · door to door</p>
        <AnimatePresence>
          {view.whatIf ? (
            <motion.button type="button" onClick={onReset} initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.9}}
              className="rounded-full bg-warn/15 px-3 py-1 text-xs text-warn hover:bg-warn/25">
              What-if: bus at {view.arrival?.planning} · reset
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="mt-5 grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <div>
          <p className="text-xs text-faint uppercase tracking-[.18em]">Leave by</p>
          <p className="serif text-[clamp(2.9rem,13vw,5.6rem)] leading-[.9]" title={leave?.clock}>{leave?.display ?? '—'}</p>
          <p className="mt-1 truncate text-xs text-mute">{view.legs[0]?.from}</p>
        </div>
        <svg viewBox="0 0 120 60" className="mb-8 hidden w-28 sm:block" aria-hidden="true">
          <motion.path d="M4 50 Q60 -12 116 50" fill="none" stroke="url(#arc)" strokeWidth="1.5" strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:.9}} transition={{duration:1.6,ease}}/>
          <circle cx="4" cy="50" r="2.5" fill="var(--dusk)"/><circle cx="116" cy="50" r="2.5" fill="var(--dawn)"/>
          <defs><linearGradient id="arc"><stop offset="0" stopColor="var(--dusk)"/><stop offset=".5" stopColor="var(--violet)"/><stop offset="1" stopColor="var(--dawn)"/></linearGradient></defs>
          <g transform="translate(52 6)" color="var(--dawn)"><Moon width={16} height={16}/></g>
        </svg>
        <div className="text-right">
          <p className="text-xs text-faint uppercase tracking-[.18em]">At the gate</p>
          <AnimatePresence mode="popLayout">
            <motion.p key={gate?.display} initial={{opacity:0,y:14,filter:'blur(6px)'}} animate={{opacity:1,y:0,filter:'blur(0px)'}}
              exit={{opacity:0,y:-14,filter:'blur(6px)'}} transition={{duration:.5,ease}}
              className={'serif text-[clamp(2.9rem,13vw,5.6rem)] leading-[.9] ' + (view.whatIf ? 'text-warn' : 'text-dawn')} title={gate?.clock}>
              {gate?.display ?? '—'}
            </motion.p>
          </AnimatePresence>
          <p className="mt-1 truncate text-xs text-mute">{gate?.nextDay ? 'next morning · ' : ''}{view.legs.at(-1)?.to.replace('CHRIST ','')}</p>
        </div>
      </div>
      <div className="perforation my-5"/>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {view.recovered && !view.whatIf ? (
          <span>City bus <b className="font-semibold">{view.recovered.service}</b> at <b className="font-semibold">{view.recovered.departure}</b> <span className="text-warn">· re-planned for a late bus</span></span>
        ) : <>
          <span>City bus <b className="font-semibold">{view.plan.service}</b> at <b className="font-semibold">{view.plan.departure}</b></span>
          {view.plan.backup ? <span className="text-mute">backup {view.plan.backup.service} at {view.plan.backup.departure}</span> : null}
        </>}
        <span className="ml-auto text-mute">{view.fare.total ?? 'Fare unknown'} <span className="text-faint">indicative</span></span>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">{actions}</div>
    </section>
  );
}

function Stop({time,exact,name,caption,first,last,whatIf,nextDay}:{time:string;exact?:string|undefined;name:string;caption?:string|undefined;
  first?:boolean;last?:boolean;whatIf?:boolean|undefined;nextDay?:boolean|undefined}) {
  return (
    <motion.li className="grid grid-cols-[3.7rem_1.25rem_1fr] sm:grid-cols-[4.6rem_1.5rem_1fr] items-center gap-3" initial={{opacity:0,x:-8}} whileInView={{opacity:1,x:0}}
      viewport={{once:true,margin:'-40px'}} transition={{duration:.45,ease}}>
      <span className={'serif text-right text-[1.4rem] sm:text-[1.65rem] leading-none ' + (whatIf ? 'text-warn' : '')} title={exact}>
        {time}{nextDay && (first || last) ? null : null}
      </span>
      <span className="relative grid place-items-center">
        <span className={'h-3.5 w-3.5 rounded-full border-2 ' + (first || last ? 'border-dawn bg-dawn/30' : 'border-ink bg-sky')}/>
      </span>
      <span className="min-w-0 py-1">
        <span className="block truncate text-[15px] font-medium">{name}</span>
        {caption ? <span className="block text-xs text-faint">{caption}</span> : null}
      </span>
    </motion.li>
  );
}

function Segment({leg,onBook,children}:{leg:CanvasLeg;onBook:(l:CanvasLeg)=>void;children?:React.ReactNode}) {
  const Icon = modeIcon[leg.mode];
  const night = leg.mode === 'intercity_bus';
  const walk = leg.mode === 'walk';
  return (
    <li className="grid grid-cols-[3.7rem_1.25rem_1fr] sm:grid-cols-[4.6rem_1.5rem_1fr] gap-3">
      <span/>
      <span className="relative flex justify-center">
        <motion.span className={'w-[3px] rounded-full ' + (walk ? 'opacity-70' : '')} initial={{scaleY:0}} whileInView={{scaleY:1}}
          viewport={{once:true}} transition={{duration:.6,ease}} style={{originY:0,minHeight:night ? 190 : walk ? 40 : 76,
            background:night ? 'linear-gradient(var(--dusk), var(--violet) 35%, #1d1840 60%, var(--dawn))'
              : walk ? 'repeating-linear-gradient(var(--walk) 0 4px, transparent 4px 9px)' : modeVar[leg.mode]}}/>
      </span>
      <div className={'relative my-2 min-w-0 ' + (night ? 'py-3' : 'py-1')}>
        {night ? (
          <div className="pointer-events-none absolute inset-0 -left-8 overflow-hidden" aria-hidden>
            {[[12,18],[30,62],[58,30],[74,72],[88,40],[46,84]].map(([x,y],i) => (
              <span key={i} className="absolute h-[2px] w-[2px] rounded-full bg-ink/60" style={{left:`${x}%`,top:`${y}%`}}/>
            ))}
          </div>
        ) : null}
        <div className="relative flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-sm" style={{color:modeVar[leg.mode]}}>
            <Icon/>{modeWords[leg.mode]}{leg.service ? <b className="font-semibold text-ink">{leg.service}</b> : null}
          </span>
          {!walk && leg.depart ? <span className="text-sm text-ink">leaves <b className="font-semibold" title={leg.depart.clock}>{leg.depart.display}</b></span> : null}
          {leg.fare ? <span className="text-xs text-mute">{leg.fare.text}</span> : null}
          {!walk ? (
            <button type="button" onClick={() => onBook(leg)} disabled={leg.locked} aria-pressed={leg.locked}
              className={'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] transition ' +
                (leg.locked ? 'bg-ok/15 text-ok' : 'border border-line text-mute hover:border-ember hover:text-ember')}>
              <motion.span key={String(leg.locked)} initial={leg.locked ? {rotate:-30,scale:.5} : false} animate={{rotate:0,scale:1}}
                transition={{type:'spring',stiffness:500,damping:13}} className="inline-flex"><Lock/></motion.span>
              {leg.locked ? 'Booked · kept fixed' : "I've booked this"}
            </button>
          ) : null}
        </div>
        {night ? <p className="relative mt-1.5 flex items-center gap-1.5 text-xs text-mute"><Moon className="text-dawn"/>Overnight · crosses midnight</p> : null}
        {children}
      </div>
    </li>
  );
}

export function Ribbon({view,onBook}:{view:CanvasView;onBook:(l:CanvasLeg)=>void}) {
  const legs = view.legs;
  const onward = view.transfers[1]?.original;
  return (
    <section className="glass px-4 py-6 sm:px-8" aria-label="Your journey, stop by stop">
      <h2 className="serif mb-4 pl-1 text-3xl">Your night</h2>
      <ol>
        {legs.map((leg,i) => {
          const time = i === 0 ? leg.depart : legs[i-1]?.arrive ?? leg.depart;
          const isTransfer = leg.mode === 'walk' && legs[i-1]?.mode === 'intercity_bus';
          return [
            <Stop key={'s'+leg.key} time={time?.display ?? '—'} exact={time?.clock} name={leg.from} first={i === 0} whatIf={time?.whatIf}
              nextDay={time?.nextDay} caption={i === 0 ? 'Start' : time?.nextDay && legs[i-1]?.mode === 'intercity_bus' ? 'Next morning' : undefined}/>,
            <Segment key={'g'+leg.key} leg={leg} onBook={onBook}>
              {isTransfer && onward && !view.recovered ? (
                <motion.div initial={{opacity:0,y:6}} whileInView={{opacity:1,y:0}} viewport={{once:true}}
                  className={'mt-2 rounded-2xl border p-3 text-[13px] leading-relaxed ' + (onward.fragile ? 'border-warn/30 bg-warn/[.07]' : 'border-line')}>
                  <p><b className={onward.fragile ? 'text-warn' : 'text-ok'}>{onward.fragile ? 'Tight connection.' : 'Comfortable connection.'}</b>{' '}
                    About {onward.slackShort} to spare after allowing {onward.allowance} to change. Head straight to the city bus stand.</p>
                  {view.plan.backup ? <p className="mt-1 text-mute">Miss it? {view.plan.backup.service} leaves at {view.plan.backup.departure}.</p> : null}
                  {view.discrepancy ? <p className="mt-1 text-faint">Arrival is listed {view.discrepancy.listing} and timetabled {view.discrepancy.timetable}; we plan with the later time.</p> : null}
                </motion.div>
              ) : null}
            </Segment>
          ];
        })}
        {legs.at(-1) ? <Stop time={legs.at(-1)?.arrive?.display ?? '—'} exact={legs.at(-1)?.arrive?.clock} name={legs.at(-1)?.to ?? ''}
          last whatIf={legs.at(-1)?.arrive?.whatIf} caption="Destination"/> : null}
      </ol>
      <p className="mt-4 pl-1 text-[11px] text-faint">Times are rounded the safe way: leave-by times down, arrival times up. Hover a time for the exact clock.</p>
    </section>
  );
}

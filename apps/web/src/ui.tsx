import { AnimatePresence, motion } from 'motion/react';
import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Check, Info, X } from './icons.tsx';

// Shared dashboard pieces (docs/design/dashboard.md). Presentation only: every value they show
// arrives as a string from the server.

export const ease = [0.22, 1, 0.36, 1] as const;

// A card that rises in with its siblings. `index` staggers the entrance.
export function Card({title,subtitle,action,children,className = '',index = 0,id,icon}:{title?:ReactNode;subtitle?:ReactNode;action?:ReactNode;
  children:ReactNode;className?:string;index?:number;id?:string;icon?:ReactNode}) {
  return (
    <motion.section id={id} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.45,delay:index*.05,ease}}
      className={'card scroll-mt-24 '+className} aria-label={typeof title === 'string' ? title : undefined}>
      {title ? (
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          {icon ? <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sunk text-mute ring-1 ring-line">{icon}</span> : null}
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[13px] text-mute">{subtitle}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={title ? 'p-5' : ''}>{children}</div>
    </motion.section>
  );
}

// A KPI: label, a big value that blurs between changes, and a caption.
export function Stat({label,value,caption,tone,icon,index = 0}:{label:string;value:string;caption?:ReactNode;tone?:'brand'|'ok'|'warn';icon?:ReactNode;index?:number}) {
  const color = tone === 'brand' ? 'text-dawn' : tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : 'text-ink';
  return (
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.45,delay:index*.06,ease}} className="card card-hover p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-mute">{label}</p>
        {icon ? <span className="text-faint">{icon}</span> : null}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.p key={value} initial={{opacity:0,y:6,filter:'blur(4px)'}} animate={{opacity:1,y:0,filter:'blur(0px)'}} exit={{opacity:0,y:-6,filter:'blur(4px)'}}
          transition={{duration:.35,ease}} className={'num mt-2 text-[34px] leading-none '+color}>{value}</motion.p>
      </AnimatePresence>
      {caption ? <p className="mt-2 truncate text-[12.5px] text-mute">{caption}</p> : null}
    </motion.div>
  );
}

export function Badge({tone = 'neutral',children,dot}:{tone?:'neutral'|'ok'|'warn'|'bad'|'brand'|'info';children:ReactNode;dot?:boolean}) {
  const tones = {neutral:'bg-sunk text-mute ring-line',ok:'bg-ok-soft text-ok ring-ok/20',warn:'bg-warn-soft text-warn ring-warn/20',
    bad:'bg-bad-soft text-bad ring-bad/20',brand:'bg-ember-soft text-dawn ring-ember/20',info:'bg-info-soft text-info ring-info/20'};
  return (
    <span className={'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset '+tones[tone]}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current"/> : null}{children}
    </span>
  );
}

// Two to four exclusive options.
export function Segmented<T extends string>({label,value,options,onChange}:{label:string;value:T|null;options:readonly (readonly [T,string])[];onChange:(v:T)=>void}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-full rounded-[10px] bg-sunk p-1 ring-1 ring-line">
      {options.map(([v,text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={'relative flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors '+(value === v ? 'text-ink' : 'text-mute hover:text-ink')}>
          {value === v ? <motion.span layoutId={'seg-'+label} className="absolute inset-0 rounded-lg bg-surface shadow-sm ring-1 ring-line" transition={{type:'spring',stiffness:500,damping:38}}/> : null}
          <span className="relative">{text}</span>
        </button>
      ))}
    </div>
  );
}

export function Field({label,htmlFor,hint,children}:{label:string;htmlFor:string;hint?:string;children:ReactNode}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink">{label}</label>
      {children}
      {hint ? <p className="mt-1 text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({className = ''}:{className?:string}) {
  return <div className={'skeleton '+className} aria-hidden="true"/>;
}

export function Empty({icon,title,body,action}:{icon:ReactNode;title:string;body:ReactNode;action?:ReactNode}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-sunk text-xl text-mute ring-1 ring-line">{icon}</span>
      <p className="mt-4 text-[15px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-mute">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

// Toasts: short confirmations of what just happened. Auto-dismiss; announced politely.
type Toast = {id:number;text:string;tone:'ok'|'warn'|'info'};
let nextToast = 1;
const ToastContext = createContext<(text:string,tone?:Toast['tone'])=>void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({children}:{children:ReactNode}) {
  const [toasts,setToasts] = useState<Toast[]>([]);
  const push = useCallback((text:string,tone:Toast['tone'] = 'ok') => {
    const id = nextToast++;
    setToasts(t => [...t.slice(-2),{id,text,tone}]);
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)),4000);
  },[]);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-end gap-2 lg:bottom-6 lg:right-6 lg:left-auto" aria-live="polite">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div key={t.id} layout initial={{opacity:0,y:16,scale:.97}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,x:24}} transition={{duration:.3,ease}}
              className="pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl bg-ink px-4 py-3 text-[13px] text-white shadow-lg">
              <span className={'mt-0.5 '+(t.tone === 'ok' ? 'text-[#6ce9a6]' : t.tone === 'warn' ? 'text-[#fec84b]' : 'text-[#a4bcfd]')}>
                {t.tone === 'ok' ? <Check/> : t.tone === 'warn' ? <Alert/> : <Info/>}</span>
              <span className="flex-1">{t.text}</span>
              <button type="button" aria-label="Dismiss" className="text-white/60 hover:text-white" onClick={() => setToasts(x => x.filter(y => y.id !== t.id))}><X/></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

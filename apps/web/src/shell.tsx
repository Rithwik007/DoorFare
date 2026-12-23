import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { onSlow } from './api.ts';
import { Coach, Database, Flask, Gauge, Home, Route } from './icons.tsx';

// App shell (docs/design/dashboard.md): a dark navigation rail on desktop, a bottom tab bar on
// phones, and a top bar with the page title and live status.

export type Page = 'go'|'plan'|'tonight'|'cities'|'lab'|'data';
export const pages:readonly Readonly<{id:Page;name:string;short:string;icon:(p:{className?:string})=>ReactNode;blurb:string}>[] = [
  {id:'go',name:'Travel',short:'Travel',icon:Coach,blurb:'Any town to any town, by bus, train and metro.'},
  {id:'plan',name:'Plan your night',short:'Plan',icon:Home,blurb:'Your booked bus in, the whole night out.'},
  {id:'tonight',name:'Tonight',short:'Tonight',icon:Gauge,blurb:'Your plan, live: leave-home time, the door, late-bus re-plans.'},
  {id:'cities',name:'City trips',short:'Trips',icon:Route,blurb:'Any metro or city-bus trip, on the published timetables.'},
  {id:'lab',name:'Replay lab',short:'Lab',icon:Flask,blurb:'One recorded night with every checker and the copilot.'},
  {id:'data',name:'Data & privacy',short:'Data',icon:Database,blurb:'Where the numbers come from, and what stays on your device.'}
];

export type Status = Readonly<{online:boolean|null; feeds:number; memory:'local'|'hindsight'|'off'|null; hasPlan:boolean}>;

function Logo({compact}:{compact?:boolean}) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-ember text-white shadow-[0_6px_16px_-6px_rgba(242,100,58,.8)]">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 17c3-7 13-7 16 0"/><circle cx="4" cy="17" r="1.6" fill="currentColor"/><circle cx="20" cy="17" r="1.6" fill="currentColor"/>
        </svg>
      </span>
      {compact ? null : <span className="text-[17px] font-semibold tracking-tight">DoorFare</span>}
    </span>
  );
}

export function Sidebar({page,go,status}:{page:Page;go:(p:Page)=>void;status:Status}) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col bg-sidebar px-3 py-5 text-sidebar-ink lg:flex" aria-label="Main navigation">
      <button type="button" onClick={() => go('go')} className="px-3 text-left" aria-label="DoorFare home"><Logo/></button>
      <p className="mt-1 px-3 text-[12px] text-sidebar-mute">Door to door, any town</p>
      <nav className="mt-7 space-y-0.5">
        {pages.map(p => {
          const active = page === p.id, Icon = p.icon, locked = p.id === 'tonight' && !status.hasPlan;
          return (
            <button key={p.id} type="button" onClick={() => go(p.id)} aria-current={active ? 'page' : undefined}
              className={'relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] font-medium transition-colors '+
                (active ? 'text-white' : 'text-sidebar-mute hover:bg-white/[.04] hover:text-white')}>
              {active ? <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-white/[.08] ring-1 ring-white/[.06]" transition={{type:'spring',stiffness:500,damping:40}}/> : null}
              {active ? <motion.span layoutId="nav-bar" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-ember"/> : null}
              <Icon className="relative text-[18px]"/>
              <span className="relative flex-1">{p.name}</span>
              {locked ? <span className="relative text-[11px] text-sidebar-mute/70">no plan</span> : null}
            </button>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3 rounded-xl bg-white/[.04] p-3.5 ring-1 ring-white/[.06]">
        <p className="text-[11px] font-semibold tracking-[.08em] text-sidebar-mute uppercase">System</p>
        <StatusRow label="Server" value={status.online === null ? 'Checking…' : status.online ? 'Online' : 'Offline'} tone={status.online === false ? 'warn' : status.online ? 'ok' : 'idle'}/>
        <StatusRow label="Timetables" value={status.feeds ? status.feeds+' loaded' : '—'} tone={status.feeds ? 'ok' : 'idle'}/>
        <StatusRow label="Memory" value={status.memory === 'hindsight' ? 'Hindsight' : status.memory === 'local' ? 'On this server' : status.memory === 'off' ? 'Off' : '—'} tone={status.memory && status.memory !== 'off' ? 'ok' : 'idle'}/>
        <p className="border-t border-white/[.06] pt-3 text-[11px] leading-relaxed text-sidebar-mute">Scheduled unless marked Live · boarding unverified</p>
      </div>
    </aside>
  );
}

function StatusRow({label,value,tone}:{label:string;value:string;tone:'ok'|'warn'|'idle'}) {
  const dot = tone === 'ok' ? 'bg-[#47cd89] text-[#47cd89]' : tone === 'warn' ? 'bg-[#fdb022] text-[#fdb022]' : 'bg-sidebar-mute text-sidebar-mute';
  return (
    <div className="flex items-center justify-between text-[12.5px]">
      <span className="text-sidebar-mute">{label}</span>
      <span className="flex items-center gap-2 text-sidebar-ink"><span className={'h-1.5 w-1.5 rounded-full '+dot+(tone === 'ok' ? ' pulse-dot' : '')}/>{value}</span>
    </div>
  );
}

export function Topbar({page,actions}:{page:Page;actions?:ReactNode}) {
  const p = pages.find(x => x.id === page);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-sky/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <span className="lg:hidden"><Logo compact/></span>
        <AnimatePresence mode="wait">
          <motion.div key={page} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-4}} transition={{duration:.2}} className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-semibold tracking-tight">{p?.name}</h1>
            <p className="hidden truncate text-[12.5px] text-mute sm:block">{p?.blurb}</p>
          </motion.div>
        </AnimatePresence>
        {actions}
      </div>
      {/* The sidebar carries this on wide screens; phones get it here so every result page shows it. */}
      <p className="border-t border-line px-4 py-1 text-center text-[11px] text-mute lg:hidden">Scheduled unless marked Live · boarding unverified</p>
      <WakeNote/>
    </header>
  );
}

export function MobileTabs({page,go}:{page:Page;go:(p:Page)=>void}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" aria-label="Main navigation">
      {pages.map(p => {
        const active = page === p.id, Icon = p.icon;
        return (
          <button key={p.id} type="button" onClick={() => go(p.id)} aria-current={active ? 'page' : undefined}
            className={'relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium '+(active ? 'text-ember' : 'text-faint')}>
            {active ? <motion.span layoutId="tab-active" className="absolute top-0 h-[2px] w-8 rounded-full bg-ember"/> : null}
            <Icon className="text-[20px]"/>{p.short}
          </button>
        );
      })}
    </nav>
  );
}

// Shown while any API request has been open for more than 4 s: the free host is waking up.
function WakeNote() {
  const [n,setN] = useState(0);
  useEffect(() => onSlow(setN),[]);
  return (
    <AnimatePresence>
      {n > 0 ? <motion.p role="status" initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}}
        className="overflow-hidden border-t border-line bg-sunk px-4 py-1.5 text-center text-[12px] text-mute">
        Still working… Waking the server can take up to a minute if nobody has used it for a while.</motion.p> : null}
    </AnimatePresence>
  );
}

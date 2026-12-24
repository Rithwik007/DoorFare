import { AnimatePresence, motion } from 'motion/react';
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api.ts';
import type { GoKind, GoLeg, GoLink, GoOption, GoPanel, GoPlace, GoTime, GoView, LiveLeg, LiveView, RidePanel } from './api.ts';
import { Alert, ArrowRight, Bus, Check, Clock, Coach, Info, Metro, Pin, Route, Swap, Train, Walk, X } from './icons.tsx';
import { Badge, Card, Empty, Field, Segmented, Skeleton, ease } from './ui.tsx';

// Travel: any town to any town (decision 0037). The plan is in the middle; clicking a leg opens its
// own small panel beside it (a sheet on phones). Every time, fare and link comes from the server.

// Loaded only when someone opens a map.
const LiveMap = lazy(() => import('./map.tsx').then(m => ({default:m.LiveMap}))
  // The page was updated while this tab was open, or the network dropped: say so instead of failing.
  .catch(() => ({default:({close}:{close:()=>void}) => <p role="alert" className="rounded-xl bg-warn-soft px-3.5 py-3 text-[13px] text-warn">The map could not load. Check your connection, or reload the page to get the latest version. <button type="button" className="font-semibold underline" onClick={close}>Close</button></p>})));

const errors:Record<string,string> = {
  unknown_from:'Pick the starting place from the list.',unknown_to:'Pick the destination from the list.',same_place:'Start and destination are the same place.',
  no_route:'No route in the timetables we have for that day. Try another time, or buses and trains together.',outside_feed:'That date is outside the timetable we have.',
  invalid_date:'Enter a valid date.',invalid_time:'Enter a time like 08:30.',no_region:'The any-town timetable is not on this server yet.'
};
const kinds = [['any','All'],['bus','Bus'],['train','Train']] as const satisfies readonly (readonly [GoKind,string])[];
type Ride = Extract<GoLeg,{kind:'ride'}>;
type Open = Readonly<{kind:'leg';leg:Ride;key:string}|{kind:'cab';at:string;from:string;stop:number;key:string}>;
const icons = {bus:Bus,rail:Train,metro:Metro,other:Route} as const;
const colour = (m:Ride['mode']) => m === 'rail' ? 'var(--intercity)' : m === 'metro' ? 'var(--metro)' : 'var(--local)';
const modeWord:Record<string,string> = {bus:'bus',rail:'train',metro:'metro',other:'other'};
const title = (l:{operator:string;number:string;name:string}) => l.name ? l.number+' '+l.name : l.operator+(l.number ? ' '+l.number : '');

function Time({t,className = ''}:{t:GoTime;className?:string}) {
  return <span className={'num '+className} title={t.exactDate+' '+t.exact}>{t.display}{t.day ? <sup className="ml-0.5 text-[10px] font-medium text-faint">+{t.day}</sup> : null}</span>;
}

// The same name can be a whole town, its railway station and one bus stop: say which.
const kindWord:Record<string,string> = {town:'Whole town · all main stations',station:'Railway station',stop:'One stop'};
function PlaceField({label,value,onChange,onText}:{label:string;value:GoPlace|null;onChange:(p:GoPlace|null)=>void;onText:(t:string)=>void}) {
  const [text,setText] = useState(value?.name ?? '');
  const [items,setItems] = useState<GoPlace[]>([]);
  const [open,setOpen] = useState(false);
  const [active,setActive] = useState(0), [empty,setEmpty] = useState(false);
  const id = useId(), timer = useRef<number|undefined>(undefined), asked = useRef(0);
  useEffect(() => { if (value) { setText(value.name); setOpen(false); } },[value]);
  function type(v:string) {
    setText(v); onText(v); onChange(null); setOpen(true); setActive(0); setEmpty(false);
    window.clearTimeout(timer.current);
    const mine = ++asked.current;
    timer.current = window.setTimeout(() => {
      if (v.trim().length < 2) { setItems([]); return; }
      api.goPlaces(v).then(r => { if (mine === asked.current) { setItems(r.places); setEmpty(!r.places.length); } }).catch(() => setItems([]));
    },180);
  }
  const pick = (p:GoPlace) => { setText(p.name); onChange(p); setOpen(false); };
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">{label}</label>
      <input id={id} role="combobox" aria-expanded={open && items.length > 0} aria-controls={id+'-list'} aria-autocomplete="list" autoComplete="off"
        value={text} onChange={e => type(e.target.value)} onBlur={() => window.setTimeout(() => setOpen(false),120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a+1,items.length-1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a-1,0)); }
          const p = items[active];
          if (e.key === 'Enter' && open && p) { e.preventDefault(); pick(p); }
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="Town, station or village stop" maxLength={80} className={'field '+(value ? '!border-ok/40 bg-ok-soft/30' : '')}/>
      {open && empty ? <p role="status" className="mt-1 text-[12px] text-mute">No place found. Check the spelling, or try the nearest town.</p> : null}
      <AnimatePresence>
        {open && items.length ? (
          <motion.ul id={id+'-list'} role="listbox" initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            className="absolute z-30 mt-1.5 max-h-72 w-full overflow-auto rounded-xl bg-surface p-1 shadow-xl ring-1 ring-line">
            {items.map((p,i) => (
              <li key={p.id} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); pick(p); }}
                className={'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13.5px] '+(i === active ? 'bg-sunk text-ink' : 'text-mute')}>
                <span className="min-w-0"><span className="block truncate font-medium text-ink">{p.name}</span><span className="block truncate text-[12px] text-faint">{kindWord[p.kind]}{p.near ? ' · near '+p.near : ''}</span></span>
                <span className="flex shrink-0 gap-1">{p.modes.map(m => <span key={m} className="rounded-full bg-sunk px-1.5 py-px text-[10.5px] font-medium ring-1 ring-line">{modeWord[m] ?? m}</span>)}</span>
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Option({o,index,open,onToggle,panel,booked,show,live,map,setMap}:{live:LiveView|null;map:boolean;setMap:(on:boolean)=>void;o:GoOption;index:number;open:boolean;onToggle:()=>void;panel:Open|null;booked:readonly string[];show:(p:Open)=>void}) {
  const first = o.legs.find(l => l.kind === 'ride');
  const nth = (i:number) => o.legs.slice(0,i).filter(l => l.kind === 'ride').length;
  return (
    <motion.li layout="position" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.35,delay:index*.05,ease}}
      className={'card overflow-hidden '+(open ? 'ring-1 ring-ember/30' : 'card-hover')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-4 py-4 text-left sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-[23px] leading-none"><Time t={o.depart}/><span className="mx-2 text-faint">→</span><Time t={o.arrive}/></p>
          {index === 0 ? <Badge tone="brand">Arrives first</Badge> : null}
          {o.tight ? <Badge tone="warn">Tight change</Badge> : null}
          <p className="ml-auto text-right text-[13px]"><b className="font-semibold">{o.duration}</b><span className="block text-[12px] text-faint">{o.rides === 1 ? 'direct' : o.rides === 2 ? '1 change' : (o.rides-1)+' changes'}</span></p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {o.legs.map((l,i) => { const Icon = l.kind === 'walk' ? Walk : icons[l.mode]; return (
            <span key={i} className="inline-flex max-w-full items-center gap-1.5">{i ? <span className="text-line-strong">›</span> : null}
              <span className={'inline-flex min-w-0 items-center gap-1 rounded-md px-2 py-0.5 text-[12px] '+(l.kind === 'walk' ? 'text-mute' : 'font-semibold text-white')} style={l.kind === 'walk' ? {} : {background:colour(l.mode)}}>
                <Icon className="shrink-0"/><span className="truncate">{l.kind === 'walk' ? l.minutes : l.mode === 'rail' ? 'Train '+l.number : l.mode === 'metro' ? l.number : l.operator+(l.number ? ' '+l.number : '')}</span></span></span>); })}
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.28,ease}} className="overflow-hidden border-t border-line bg-sunk/60">
            <div className="space-y-2 p-3 sm:p-4">
              {map ? <Suspense fallback={<Skeleton className="h-72 w-full !rounded-xl"/>}><LiveMap o={o} live={live} close={() => setMap(false)}/></Suspense>
                : <button type="button" onClick={() => setMap(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface px-3 py-2.5 text-[13.5px] font-medium ring-1 ring-line transition hover:shadow-sm"><Pin/>{o.legs.some(l => l.kind === 'ride' && l.tracked) ? 'Show map with live bus' : 'Show map'}</button>}
              {first && first.kind === 'ride' ? <LegButton active={panel?.key === index+'-cab'} onClick={() => show({kind:'cab',at:first.depart.display,from:first.from,stop:first.fromStop,key:index+'-cab'})}
                icon={<Route/>} tint="var(--walk)" time={null} head={'Getting to '+first.from} body="Auto, cab or bike taxi · tap to compare" tag="Optional"/> : null}
              {o.legs.map((l,i) => {
                if (l.kind === 'walk') return <p key={i} className="flex items-center gap-2 px-3 py-1 text-[12.5px] text-mute"><Walk/>Walk {l.minutes} to <b className="font-medium text-ink">{l.to}</b></p>;
                const Icon = icons[l.mode], key = index+'-'+i;
                return <LegButton key={i} active={panel?.key === key} onClick={() => show({kind:'leg',leg:l,key})} icon={<Icon/>} tint={colour(l.mode)}
                  time={<><Time t={l.depart}/><Time t={l.arrive} className="text-faint"/></>} head={title(l)} body={<>{l.fare ? <b className="font-semibold text-ink">{l.fare} · </b> : null}{l.from} → {l.to} · {l.duration}{l.estimated ? ' · estimated' : ''}</>} tag={booked.includes(key) ? 'Booked' : null}
                  live={live?.legs[nth(i)] ?? null}/>;
              })}
              {live?.risks.map(r => <p key={r.after} role="alert" className={'flex gap-2 rounded-xl px-3 py-2 text-[12.5px] '+(r.missed ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}><Alert className="mt-0.5 shrink-0"/>{r.text}</p>)}
              {o.tight ? <p className="flex gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[12.5px] text-warn"><Alert className="mt-0.5 shrink-0"/>{o.tight}</p> : null}
              {o.waiting ? <p className="px-3 pt-1 text-[12px] text-faint">Includes {o.waiting} of waiting between services.</p> : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

function LegButton({active,onClick,icon,tint,time,head,body,tag,live = null}:{live?:LiveLeg|null;active:boolean;onClick:()=>void;icon:ReactNode;tint:string;time:ReactNode;head:string;body:ReactNode;tag:string|null}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={'flex w-full items-center gap-3 rounded-xl bg-surface px-3 py-2.5 text-left ring-1 transition hover:-translate-y-px hover:shadow-sm '+(active ? 'ring-2 ring-ember' : 'ring-line')}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[17px] text-white" style={{background:tint}}>{icon}</span>
      {time ? <span className="flex w-12 shrink-0 flex-col text-[13.5px] leading-tight">{time}</span> : null}
      <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="max-w-full truncate text-[13.5px] font-semibold">{head}</b>{tag ? <Badge tone={tag === 'Booked' ? 'ok' : 'neutral'}>{tag}</Badge> : null}
        {live && (live.state === 'live' || live.state === 'passed') ? <Badge tone={liveTone[live.tone]} dot>{live.state === 'live' ? 'Live · '+live.headline : 'Left your stop'}</Badge> : null}</span>
        <span className="block truncate text-[12.5px] text-mute">{body}</span></span>
      <ArrowRight className="shrink-0 text-faint"/>
    </button>
  );
}

function Links({links}:{links:readonly GoLink[]}) {
  return (
    <ul className="space-y-2">
      {links.map(l => (
        <li key={l.label}><a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-line transition hover:bg-sunk">
          <span className="min-w-0 flex-1"><b className="block text-[13.5px] font-semibold">{l.label}</b><span className="block text-[12px] text-mute">{l.note}</span></span>
          <span className="text-[12px] font-medium text-dawn">Open</span><ArrowRight className="text-faint"/></a></li>
      ))}
    </ul>
  );
}

// Live updates for the open plan: asked when it opens, then every 30 s while the page is visible and
// the server says something could still change.
function useLive(o:GoOption|undefined, map:boolean) {
  const [live,setLive] = useState<LiveView|null>(null);
  useEffect(() => setLive(null),[o]);
  useEffect(() => {
    const refs = o?.legs.flatMap(l => l.kind === 'ride' ? [l.ref] : []) ?? [];
    if (!o?.legs.some(l => l.kind === 'ride' && l.tracked)) return;
    let on = true, timer:number|undefined;
    const ask = () => {
      if (document.hidden) { timer = window.setTimeout(ask,5000); return; }
      const wait = map ? 20000 : 30000;
      api.goLive(refs,map).then(r => { if (!on) return; setLive(r.live); if (r.live.poll) timer = window.setTimeout(ask,wait); })
        .catch(() => { if (on) { setLive(null); timer = window.setTimeout(ask,wait); } });
    };
    ask();
    return () => { on = false; window.clearTimeout(timer); };
  },[o,map]);
  return live;
}
const liveTone = {ok:'ok',warn:'warn',info:'neutral'} as const;

function LiveBox({l,credit}:{l:LiveLeg;credit:string|null}) {
  const strong = l.state === 'live' || l.state === 'passed';
  return (
    <div role="status" className={'rounded-xl p-3.5 ring-1 '+(l.tone === 'warn' ? 'bg-warn-soft ring-warn/25' : l.tone === 'ok' ? 'bg-ok-soft ring-ok/25' : 'bg-sunk ring-line')}>
      <p className="flex items-center gap-2 text-[14px] font-semibold">{strong ? <span className={'h-2 w-2 rounded-full '+(l.tone === 'warn' ? 'bg-warn' : 'pulse-dot bg-ok text-ok')}/> : null}{l.headline}
        {l.seen ? <span className="ml-auto text-[12px] font-normal text-mute">{l.seen}</span> : null}</p>
      {l.depart || l.arrive ? <p className="mt-1.5 text-[13px]">{l.depart ? <>Expected about <b className="num">{l.depart}</b> at your stop</> : null}{l.depart && l.arrive ? ' · ' : null}{l.arrive ? <>arriving about <b className="num">{l.arrive}</b></> : null}</p> : null}
      {l.detail ? <p className="mt-1 text-[12.5px] text-mute">{l.detail}</p> : null}
      {l.state === 'live' ? <p className="mt-1.5 text-[12.5px] font-medium">Forecasts can be 10 minutes out or more, and a bus shown on time can come early. Be at the stop at least 10 minutes before the published time.</p> : null}
      {strong && credit ? <p className="mt-2 text-[11.5px] text-faint">{credit}. Expected times are the source’s forecast.</p> : null}
    </div>
  );
}

function LegPanel({leg,live,credit,booked,setBooked}:{leg:Ride;live:LiveLeg|null;credit:string|null;booked:boolean;setBooked:(on:boolean)=>void}) {
  const [p,setP] = useState<GoPanel|null>(null), [failed,setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setP(null); setFailed(false);
    api.goLeg(leg).then(r => { if (live) setP(r.panel); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  },[leg]);
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-sunk p-3.5 ring-1 ring-line">
        <p className="text-[14px] font-semibold">{title(leg)}</p>
        <p className="mt-1 text-[13px] text-mute"><Time t={leg.depart} className="font-semibold text-ink"/> {leg.from}<br/><Time t={leg.arrive} className="font-semibold text-ink"/> {leg.to}</p>
        <p className="mt-1.5 text-[12px] text-faint">{leg.depart.date} · {leg.duration} · towards {leg.towards}</p>
      </div>
      {live && live.state !== 'untracked' ? <LiveBox l={live} credit={credit}/> : null}
      {leg.estimated ? <p className="flex gap-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-warn"><Clock className="mt-0.5 shrink-0"/>The source estimates some times on this route, usually at stops after the start. Allow extra time.</p> : null}
      <Segmented label="Ticket" value={booked ? 'yes' : 'no'} options={[['no','Not booked yet'],['yes','Already booked']] as const} onChange={v => setBooked(v === 'yes')}/>
      {booked ? <p className="flex gap-2 rounded-xl bg-ok-soft px-3.5 py-3 text-[13px] text-ok"><Check className="mt-0.5 shrink-0"/>Marked as booked, so other services are hidden. DoorFare has not checked your ticket.</p> : <>
        <div className="flex items-baseline justify-between"><p className="text-[13px] font-medium">Fare</p><p className={'text-right text-[13px] '+(leg.fare ? 'num text-[20px] text-ink' : 'text-mute')}>{leg.fare ?? (p?.fare ? 'Covered by your metro ticket' : 'Not published in this timetable')}</p></div>
        {leg.mode === 'metro' ? <p className="-mt-2 text-[12px] leading-relaxed text-faint">The fare riders are charged after the metro’s discount, as listed in December 2026. The official chart fare, shown in City trips, is a few rupees higher.</p> : null}
        {p?.links.length ? <div><p className="mb-2 text-[13px] font-medium">Book or check seats</p><Links links={p.links}/></div> : null}
        <div>
          <p className="mb-2 text-[13px] font-medium">Direct services that day {p ? <span className="font-normal text-faint">· {p.total}</span> : null}</p>
          {failed ? <p className="text-[13px] text-bad">Could not load other services.</p> : !p ? <div className="space-y-2">{[0,1,2].map(i => <Skeleton key={i} className="h-11 w-full !rounded-lg"/>)}</div> : (
            <ul className="space-y-1.5">{p.departures.map((d,i) => (
              <li key={i} className={'rounded-lg px-3 py-2 text-[12.5px] '+(d.chosen ? 'bg-ember-soft ring-1 ring-ember/30' : 'ring-1 ring-line')}>
                <span className="flex items-center gap-2 text-[13.5px] font-semibold"><Time t={d.depart}/><span className="text-faint">→</span><Time t={d.arrive}/><span className="ml-auto text-[12px] font-normal text-mute">{d.duration}</span></span>
                <span className="block truncate text-mute">{title(d)} · {d.from}{d.chosen ? ' · in your plan' : ''}</span>
              </li>))}</ul>)}
        </div>
      </>}
      <p className="flex gap-2 text-[12px] leading-relaxed text-faint"><Info className="mt-0.5 shrink-0"/>{live?.state === 'live' ? 'The list above shows scheduled times.' : 'Scheduled times, not live.'} Seats, fares and boarding are confirmed only on the official site.</p>
    </div>
  );
}

function CabPanel({at,from,stop,people,setPeople}:{at:string;from:string;stop:number;people:number;setPeople:(n:number)=>void}) {
  const [km,setKm] = useState(5), [r,setR] = useState<RidePanel|null>(null), [failed,setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => api.goRide(km*1000,people,at,stop).then(x => { if (live) { setR(x.ride); setFailed(false); } }).catch(() => { if (live) setFailed(true); }),150);
    return () => { live = false; window.clearTimeout(t); };
  },[km,people,at,stop]);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-mute">To <b className="font-medium text-ink">{from}</b>, for the {at} departure.</p>
      <div>
        <div className="flex justify-between text-[13px]"><label htmlFor="ride-km" className="font-medium">How far is it?</label><span className="num">{km} km</span></div>
        <input id="ride-km" type="range" min={1} max={40} step={1} value={km} onChange={e => setKm(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-ember,#f2643a)]"/>
      </div>
      <People n={people} set={setPeople}/>
      {failed ? <p className="text-[13px] text-bad">Could not work out an estimate.</p> : !r ? <Skeleton className="h-28 w-full !rounded-xl"/> : <>
        {r.auto ? <div className="rounded-xl bg-sunk p-3.5 ring-1 ring-line">
          <div className="flex items-baseline justify-between"><p className="text-[13px] font-medium">Auto{r.auto.vehicles > 1 ? ' × '+r.auto.vehicles : ''}</p><p className="num text-[22px]">{r.auto.total}</p></div>
          <p className="mt-1 text-[12px] leading-relaxed text-mute">{r.auto.basis}</p></div> : <p className="rounded-xl bg-sunk px-3.5 py-3 text-[13px] text-mute ring-1 ring-line">{r.autoNote}</p>}
        <p className="text-[13px]">{r.suggestion}</p>
        <ul className="grid grid-cols-2 gap-2">{r.choices.map(c => <li key={c.name} className={'rounded-lg px-3 py-2 text-[12.5px] ring-1 '+(c.fits ? 'ring-ok/40 bg-ok-soft/40' : 'ring-line opacity-50')}><b className="block font-semibold">{c.name}</b>{c.seats}</li>)}</ul>
        <div><p className="mb-2 text-[13px] font-medium">Live prices in the apps</p><Links links={r.links}/></div>
      </>}
      <p className="flex gap-2 text-[12px] leading-relaxed text-faint"><Info className="mt-0.5 shrink-0"/>DoorFare cannot see app prices. Allow extra time for traffic; this ride is not in the plan’s times.</p>
    </div>
  );
}

function People({n,set}:{n:number;set:(n:number)=>void}) {
  const b = 'grid h-8 w-8 place-items-center rounded-lg bg-surface text-[16px] ring-1 ring-line disabled:opacity-40';
  return (
    <div className="flex items-center justify-between"><span className="text-[13px] font-medium">Travelling</span>
      <span className="flex items-center gap-3"><button type="button" aria-label="One fewer" className={b} disabled={n <= 1} onClick={() => set(n-1)}>−</button>
        <span className="num w-16 text-center text-[13.5px]" aria-live="polite">{n === 1 ? 'Solo' : n+' people'}</span>
        <button type="button" aria-label="One more" className={b} disabled={n >= 12} onClick={() => set(n+1)}>+</button></span></div>
  );
}

export function Travel() {
  const [region,setRegion] = useState<{name:string;attribution:string;licence:string}|null|undefined>(undefined);
  const [from,setFrom] = useState<GoPlace|null>(null), [to,setTo] = useState<GoPlace|null>(null);
  const [today,setToday] = useState(''), [date,setDate] = useState(''), [time,setTime] = useState('08:00'), [kind,setKind] = useState<GoKind>('any'), [people,setPeople] = useState(1);
  const [view,setView] = useState<GoView|null>(null), [busy,setBusy] = useState(false), [error,setError] = useState<string|null>(null);
  const [open,setOpen] = useState(0), [panel,setPanel] = useState<Open|null>(null), [booked,setBooked] = useState<readonly string[]>([]);
  const results = useRef<HTMLDivElement>(null);
  const typed = useRef({from:'',to:''});
  const [map,setMap] = useState(false);
  const live = useLive(view?.options[open],map);
  const load = () => { api.goInfo().then(r => { setRegion(r.region); setToday(r.now.date); setDate(r.now.date); setTime(r.now.time); }).catch(() => setRegion(null)); };
  useEffect(load,[]);
  // A page left open past midnight must not keep planning for yesterday.
  useEffect(() => {
    const back = () => { if (!document.hidden) api.goInfo().then(r => { setToday(r.now.date); setDate(d => d && d < r.now.date ? r.now.date : d); }).catch(() => undefined); };
    document.addEventListener('visibilitychange',back);
    return () => document.removeEventListener('visibilitychange',back);
  },[]);
  useEffect(() => {
    if (!panel) return;
    const close = (e:KeyboardEvent) => { if (e.key === 'Escape') setPanel(null); };
    window.addEventListener('keydown',close);
    return () => window.removeEventListener('keydown',close);
  },[panel]);
  // Only the latest question may change the page: a slow earlier answer is dropped.
  const turn = useRef(0);
  async function plan(k = kind) {
    if (!date || !time) { setError('Choose a date and a time.'); return; }
    if ((!from && !typed.current.from.trim()) || (!to && !typed.current.to.trim())) { setError('Enter where you start and where you are going.'); return; }
    if (today && date < today) { setError('That date has passed. Choose today or later.'); return; }
    const mine = ++turn.current, stale = () => mine !== turn.current;
    setBusy(true); setError(null); setPanel(null); setBooked([]);
    try {
      // A name typed but not picked takes the first match, which is then shown in the field.
      const settle = async (chosen:GoPlace|null, text:string) => chosen ?? (text.trim().length > 1 ? (await api.goPlaces(text)).places[0] ?? null : null);
      const [a,b] = await Promise.all([settle(from,typed.current.from),settle(to,typed.current.to)]);
      if (stale()) return;
      if (a && !from) setFrom(a);
      if (b && !to) setTo(b);
      if (!a || !b) { setError(!a ? 'We could not find the starting place. Try a nearby town.' : 'We could not find the destination. Try a nearby town.'); setView(null); return; }
      const r = await api.go(a.id,b.id,date,time,k);
      if (stale()) return;
      setView(r.go); setOpen(0);
      if (window.innerWidth < 1280) window.setTimeout(() => results.current?.scrollIntoView({behavior:'smooth',block:'start'}),60);
    } catch (e) { if (stale()) return; setView(null); setError(errors[e instanceof Error ? e.message : ''] ?? 'Could not plan that trip. Please try again.'); }
    finally { if (!stale()) setBusy(false); }
  }
  if (region === null) return <Card index={0}><Empty icon={<Route/>} title="Any-town travel is not available right now" body="The server did not answer. It may be waking up, or you may be offline. A plan saved in Plan your night still works."
    action={<button type="button" className="btn btn-primary" onClick={() => { setRegion(undefined); load(); }}>Try again</button>}/></Card>;
  const liveOf = (leg:Ride) => { const i = view?.options[open]?.legs.filter(l => l.kind === 'ride').indexOf(leg) ?? -1; return i < 0 ? null : live?.legs[i] ?? null; };
  const body = panel ? (panel.kind === 'leg'
    ? <LegPanel leg={panel.leg} live={liveOf(panel.leg)} credit={live?.credit ?? null} booked={booked.includes(panel.key)} setBooked={on => setBooked(b => on ? [...b.filter(k => k !== panel.key),panel.key] : b.filter(k => k !== panel.key))}/>
    : <CabPanel at={panel.at} from={panel.from} stop={panel.stop} people={people} setPeople={setPeople}/>) : null;
  const heading = panel ? panel.kind === 'cab' ? 'Auto or cab' : panel.leg.mode === 'rail' ? 'Train' : panel.leg.mode === 'metro' ? 'Metro' : 'Bus' : '';
  const head = <div className="mb-4 flex items-center justify-between"><h2 className="text-[16px] font-semibold tracking-tight">{heading}</h2>
    <button type="button" aria-label="Close panel" onClick={() => setPanel(null)} className="grid h-8 w-8 place-items-center rounded-lg text-mute ring-1 ring-line hover:text-ink"><X/></button></div>;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[330px_minmax(0,1fr)_340px]">
      <Card index={0} title="Where to?" subtitle="Any town, station or village stop" icon={<Route/>}>
        <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void plan(); }}>
          <PlaceField label="From" value={from} onChange={setFrom} onText={t => { typed.current.from = t; }}/>
          <div className="-my-2 flex justify-center"><button type="button" aria-label="Swap start and destination" disabled={!from || !to} onClick={() => { const f = from; setFrom(to); setTo(f); }}
            className="grid h-8 w-8 place-items-center rounded-full bg-surface text-mute ring-1 ring-line transition hover:text-ink disabled:opacity-40"><Swap/></button></div>
          <PlaceField label="To" value={to} onChange={setTo} onText={t => { typed.current.to = t; }}/>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="go-date"><input id="go-date" type="date" min={today || undefined} value={date} onChange={e => setDate(e.target.value)} className="field"/></Field>
            <Field label="Leave after" htmlFor="go-time"><input id="go-time" type="time" value={time} onChange={e => setTime(e.target.value)} className="field"/></Field>
          </div>
          <Segmented label="Travel by" value={kind} options={kinds} onChange={k => { setKind(k); if (view) void plan(k); }}/>
          <People n={people} set={setPeople}/>
          <button type="submit" disabled={busy || region === undefined} className="btn btn-primary w-full">{busy ? 'Searching…' : <>Find ways to go <ArrowRight/></>}</button>
        </form>
        <p className="mt-4 text-[12px] leading-relaxed text-faint">Covers state buses in Telangana and Andhra Pradesh, Hyderabad Metro and trains across India. Karnataka has reserved long-distance buses only. Maharashtra is patchy: arrivals are estimates, and no buses starting from Mumbai, Thane, Nagpur or Nanded are listed. Private buses, other states’ buses and flights are not in yet.</p>
      </Card>
      <div ref={results} className="min-w-0 scroll-mt-28 space-y-3">
        {error ? <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad ring-1 ring-bad/20">{error}</p> : null}
        {busy && !view ? [0,1,2].map(i => <Skeleton key={i} className="h-28 w-full !rounded-2xl"/>) : null}
        {view ? <section aria-label="Ways to go" className={'space-y-3 transition-opacity '+(busy ? 'opacity-50' : '')}>
          <p className="flex items-center gap-2 text-[14px]"><Clock className="text-faint"/><span><b className="font-semibold">{view.from.name}</b> <span className="text-faint">→</span> <b className="font-semibold">{view.to.name}</b><span className="text-mute"> · {view.date}, after {view.after}</span></span></p>
          {view.note ? <p className="flex gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-[12.5px] text-mute ring-1 ring-line"><Info className="mt-0.5 shrink-0"/>{view.note}</p> : null}
          <ul className="space-y-3">{view.options.map((o,i) => <Option key={i+o.depart.exact+o.arrive.exact} o={o} index={i} open={open === i} panel={panel} booked={booked} show={setPanel} live={open === i ? live : null} map={map} setMap={setMap} onToggle={() => { setOpen(open === i ? -1 : i); setPanel(null); }}/>)}</ul>
          <p className="px-1 text-[12px] leading-relaxed text-faint">{view.feed.attribution}. {view.feed.licence}. Ten minutes allowed for each change. Scheduled times unless marked Live; check trains on NTES before you leave.</p>
        </section> : !busy && !error ? <Card index={1}><Empty icon={<Coach/>} title="Search a trip" body="Try Hyderabad to Tirupati, Bengaluru to Mysuru, Siddipet to Khammam, or Miyapur to LB Nagar. Tap any bus, train, metro or auto in the plan to open its panel."/></Card> : null}
      </div>
      <aside className="sticky top-24 hidden xl:block" aria-label="Leg details">
        <AnimatePresence mode="wait">{panel ? <motion.div key={panel.key} initial={{opacity:0,x:24}} animate={{opacity:1,x:0}} exit={{opacity:0,x:16}} transition={{duration:.24,ease}} className="card max-h-[calc(100vh-8rem)] overflow-auto p-5">{head}{body}</motion.div>
          : <motion.div key="hint" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-[13px] text-mute">Tap a bus, train or auto in the plan. Timings and booking links open here.</motion.div>}</AnimatePresence>
      </aside>
      <AnimatePresence>{panel ? <motion.div key="sheet" className="fixed inset-0 z-50 xl:hidden" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
        <button type="button" aria-label="Close panel" className="absolute inset-0 h-full w-full bg-ink/40" onClick={() => setPanel(null)}/>
        <motion.div role="dialog" aria-modal="true" aria-label={heading} initial={{y:'100%'}} animate={{y:0}} exit={{y:'100%'}} transition={{duration:.3,ease}} className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-auto rounded-t-2xl bg-surface p-5 pb-8 shadow-2xl sm:mx-auto sm:max-w-lg">{head}{body}</motion.div>
      </motion.div> : null}</AnimatePresence>
    </div>
  );
}

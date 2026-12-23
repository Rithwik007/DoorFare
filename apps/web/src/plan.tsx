import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from './api.ts';
import type { City, TripLeg, TripOption, TripView } from './api.ts';
import { ArrowRight, Bus, Metro, Route, Swap, Walk } from './icons.tsx';
import { Badge, Card, Empty, Field, Skeleton } from './ui.tsx';

// Plan any trip on a public timetable. The server searches and formats every time;
// this page only collects the question and lays out the answer.

const ease = [0.22, 1, 0.36, 1] as const;
const errors:Record<string,string> = {
  unknown_from:'Pick the starting stop from the list.', unknown_to:'Pick the destination stop from the list.',
  same_stop:'Start and destination are the same stop.', no_route:'No route found in the timetable for that time. Try a later time.',
  outside_feed:'That date is outside the timetable we have.', invalid_time:'Enter a time like 04:50.', invalid_date:'Enter a valid date.'
};

export function StopField({label,city,value,onChange}:{label:string;city:string;value:string;onChange:(v:string)=>void}) {
  const [text,setText] = useState(value);
  const [items,setItems] = useState<{name:string;modes:string[]}[]>([]);
  const [open,setOpen] = useState(false);
  const [active,setActive] = useState(0);
  const id = useId();
  const timer = useRef<number|undefined>(undefined);
  // Follow the parent only when it sets a chosen stop (pick or swap); typing clears the choice, not the text.
  useEffect(() => { if (value) setText(value); },[value]);
  function type(v:string) {
    setText(v); onChange(''); setOpen(true); setActive(0);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (v.trim().length < 2) { setItems([]); return; }
      api.stops(city,v).then(r => setItems(r.stops)).catch(() => setItems([]));
    },160);
  }
  const pick = (v:string) => { setText(v); onChange(v); setOpen(false); };
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">{label}</label>
      <input id={id} role="combobox" aria-expanded={open && items.length > 0} aria-controls={id+'-list'} aria-autocomplete="list"
        value={text} onChange={e => type(e.target.value)} onBlur={() => window.setTimeout(() => setOpen(false),120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a+1,items.length-1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a-1,0)); }
          if (e.key === 'Enter' && open && items[active]) { e.preventDefault(); pick(items[active]?.name ?? ''); }
        }}
        placeholder="Type a stop name" autoComplete="off"
        className={'field '+(value ? '!border-ok/40 bg-ok-soft/30' : '')}/>
      <AnimatePresence>
        {open && items.length ? (
          <motion.ul id={id+'-list'} role="listbox" initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-xl bg-surface p-1 shadow-xl ring-1 ring-line">
            {items.map((s,i) => (
              <li key={s.name} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); pick(s.name); }}
                className={'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13.5px] '+(i === active ? 'bg-sunk text-ink' : 'text-mute')}>
                <span>{s.name}</span>
                <span className="flex gap-1">{s.modes.map(m => (
                  <span key={m} className="rounded-full px-1.5 py-px text-[10.5px] font-medium ring-1 ring-current/20" style={{color:m === 'metro' ? 'var(--metro)' : 'var(--local)'}}>{m}</span>))}</span>
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const modeIcon = (l:TripLeg) => l.kind === 'walk' ? Walk : l.mode === 'metro' ? Metro : Bus;
// Metro lines in their own colours; buses sky blue; walking muted.
const lineColours:Record<string,string> = {'Red line':'#e5484d','Green line':'#12a150','Blue line':'#2e7cf6','Yellow line':'#c99400','Purple line':'#7a5af8','Pink line':'#d6409f'};
export const modeColor = (l:TripLeg) => l.kind === 'walk' ? 'var(--walk)' : lineColours[l.route] ?? (l.mode === 'metro' ? 'var(--metro)' : 'var(--local)');
export const sameStation = (l:TripLeg) => l.kind === 'walk' && l.from === l.to;

function Option({o,index,open,onToggle}:{o:TripOption;index:number;open:boolean;onToggle:()=>void}) {
  const rides = o.legs.filter(l => l.kind === 'ride');
  return (
    <motion.li layout initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.4,delay:index*.06,ease}}
      className={'card card-hover overflow-hidden '+(index === 0 ? 'ring-1 ring-ember/30' : '')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-5 py-4 text-left">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="num text-[24px] leading-none">
            <span title={o.depart.exact}>{o.depart.display}</span><span className="mx-2 text-faint">→</span>
            <span className={index === 0 ? 'text-dawn' : ''} title={o.arrive.exact}>{o.arrive.display}</span>
            {o.arrive.nextDay ? <span className="ml-1 align-top text-[11px] text-faint">+1 day</span> : null}
          </p>
          {index === 0 ? <Badge tone="brand">Fastest</Badge> : null}
          <p className="ml-auto text-right text-[13px] text-mute"><b className="font-semibold text-ink">{o.duration}</b>
            <span className="block text-[12px]">{o.fare.text === 'Unknown' ? 'fare unknown' : <>{o.fare.text}{o.fare.complete ? '' : ' + bus fare'}</>}</span></p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {o.legs.map((l,i) => {
            const Icon = modeIcon(l);
            return (
              <span key={i} className="inline-flex items-center gap-1.5">
                {i ? <span className="text-line-strong">›</span> : null}
                <span className={'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] '+(l.kind === 'walk' ? 'text-mute' : 'font-semibold text-white')}
                  style={l.kind === 'walk' ? {} : {background:modeColor(l)}}>
                  <Icon/>{l.kind === 'walk' ? (l.note ? l.note : sameStation(l) ? 'change' : l.minutes) : l.route}
                </span>
              </span>
            );
          })}
          <span className="ml-auto text-[12px] text-faint">{rides.length === 1 ? 'direct' : (rides.length-1)+' change'+(rides.length > 2 ? 's' : '')}</span>
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.ol initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.3,ease}}
            className="overflow-hidden border-t border-line bg-sunk/60 px-5">
            {o.legs.map((l,i) => (
              <li key={i} className="grid grid-cols-[3.2rem_1rem_1fr] gap-3 py-2.5 first:pt-4 last:pb-4">
                <span className="num text-right text-[14px]" title={l.depart.exact}>{l.depart.display}</span>
                <span className="flex justify-center"><span className="mt-1 h-full w-[3px] rounded-full" style={{background:modeColor(l)}}/></span>
                <span className="text-[13.5px]">
                  {l.kind === 'walk'
                    ? l.note === 'enter' ? <>Enter {l.from} station ({l.minutes})</> : l.note === 'exit' ? <>Exit to the street ({l.minutes})</> : sameStation(l) ? <>Change at <b className="font-medium">{l.to}</b> ({l.minutes} walk)</> : <>Walk {l.minutes} to <b className="font-medium">{l.to}</b></>
                    : <><b className="font-semibold" style={{color:modeColor(l)}}>{l.route}</b> towards {l.headsign || l.to}<br/>
                      <span className="text-mute">{l.from} → <b className="font-medium text-ink">{l.to}</b> · {l.stops} stop{l.stops === 1 ? '' : 's'} · arrive {l.arrive.display}</span></>}
                </span>
              </li>
            ))}
          </motion.ol>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

export function PlanTrip() {
  const [cities,setCities] = useState<City[]|null>(null);
  const [city,setCity] = useState('');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [date,setDate] = useState('');
  const [time,setTime] = useState('04:50');
  const [later,setLater] = useState(0);
  const [trip,setTrip] = useState<TripView|null>(null);
  const [error,setError] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [open,setOpen] = useState(0);
  useEffect(() => {
    api.cities().then(r => { setCities(r.cities); choose(r.cities[0]?.key ?? ''); setDate(r.now.date); })
      .catch(() => setCities([]));
  },[]);
  // Starting suggestions per feed: the recorded trip's metro and last-mile legs.
  const examples:Record<string,[string,string,string]> = {hyderabad:['Mehdipatnam','Mahatma Gandhi Bus Station','16:00'],
    hmrl:['Panjagutta','Mahatma Gandhi Bus Station','16:00'],
    tgsrtc:['Mehdipatnam','Mgbs','16:00'],
    bmtc:['Kempegowda Bus Station(Majestic/KBS)','Muneshwara Devasthana','04:50']};
  function choose(key:string) {
    setCity(key); setTrip(null); setError(null);
    const e = examples[key];
    setFrom(e?.[0] ?? ''); setTo(e?.[1] ?? ''); if (e) setTime(e[2]);
  }
  async function plan(extra = later) {
    if (!city || !from || !to || !date || !time) { setError('Choose both stops, a date and a time.'); return; }
    setBusy(true); setError(null);
    try { const r = await api.trip(city,from,to,date,time,extra); setTrip(r.trip); setOpen(0); setLater(extra); }
    catch (e) { setTrip(null); setError(errors[e instanceof Error ? e.message : ''] ?? 'Could not plan that trip.'); }
    finally { setBusy(false); }
  }
  const info = cities?.find(c => c.key === city);
  const hyd = city === 'hyderabad' || city === 'hmrl' || city === 'tgsrtc';
  if (cities && !cities.length) return (
    <Card index={0}><Empty icon={<Route/>} title="No timetable on this server" body="Run npm.cmd run build:timetable (see docs/timetables.md), then reload."/></Card>
  );
  return (
    <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
      <div className="space-y-6">
        <motion.figure initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.45,ease}} className="card relative h-40 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.img key={hyd ? 'h' : 'b'} src={hyd ? './images/metro-hyderabad.jpg' : './images/bmtc-bengaluru.jpg'} alt=""
              initial={{opacity:0,scale:1.06}} animate={{opacity:1,scale:1}} exit={{opacity:0}} transition={{duration:.6,ease}} className="absolute inset-0 h-full w-full object-cover"/>
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f1222]/90 to-transparent"/>
          <figcaption className="absolute bottom-0 p-4 text-white">
            <p className="text-[16px] font-semibold">{hyd ? 'Hyderabad: metro and city buses' : 'Bengaluru: BMTC city buses'}</p>
            <p className="text-[12.5px] text-white/75">{hyd ? 'Get to your bus, from home to the bus station.' : 'From the drop-off to wherever you are going next.'}</p>
          </figcaption>
        </motion.figure>
        <Card index={1} title="Find a route" subtitle={info ? info.name : 'Loading timetables…'} icon={<Route/>}>
          {cities && cities.length > 1 ? (
            <div role="radiogroup" aria-label="Timetable" className="mb-4 flex flex-wrap gap-1.5">
              {cities.map(c => (
                <button key={c.key} type="button" role="radio" aria-checked={c.key === city} onClick={() => choose(c.key)} className="chip">{c.name}</button>
              ))}
            </div>
          ) : null}
          <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void plan(0); }}>
            <StopField key={city+'f'} label="From" city={city} value={from} onChange={setFrom}/>
            <div className="-my-2 flex justify-center">
              <button type="button" aria-label="Swap start and destination" onClick={() => { const f = from; setFrom(to); setTo(f); }}
                className="grid h-8 w-8 place-items-center rounded-full bg-surface text-mute ring-1 ring-line transition hover:rotate-180 hover:text-ink"><Swap/></button>
            </div>
            <StopField key={city+'t'} label="To" city={city} value={to} onChange={setTo}/>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date" htmlFor="trip-date"><input id="trip-date" type="date" value={date} onChange={e => setDate(e.target.value)} className="field"/></Field>
              <Field label="Leave at" htmlFor="trip-time"><input id="trip-time" type="time" value={time} onChange={e => setTime(e.target.value)} className="field"/></Field>
            </div>
            <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? 'Searching…' : <>Find routes <ArrowRight/></>}</button>
          </form>
        </Card>
      </div>
      <div className="min-w-0 space-y-4">
        {error ? <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad ring-1 ring-bad/20">{error}</p> : null}
        {busy && !trip ? <div className="space-y-3">{[0,1,2].map(i => <Skeleton key={i} className="h-28 w-full !rounded-2xl"/>)}</div> : null}
        {trip ? (
          <section aria-label="Trip options" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-[14px]"><b className="font-semibold">{trip.from}</b> <span className="text-faint">→</span> <b className="font-semibold">{trip.to}</b>
                <span className="text-mute"> · after {trip.after}</span></p>
              <span className="text-[12.5px] text-mute">Running late?</span>
              {[0,5,10,15].map(m => (
                <button key={m} type="button" className="chip" aria-pressed={later === m} disabled={busy} onClick={() => void plan(m)}>{m ? '+'+m+' min' : 'On time'}</button>
              ))}
            </div>
            <ul className="space-y-3">
              {trip.options.map((o,i) => <Option key={i+o.depart.exact+o.arrive.exact} o={o} index={i} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)}/>)}
            </ul>
            <p className="px-1 text-[12px] leading-relaxed text-faint">
              {trip.feed.attribution} · {trip.feed.licence} · valid {trip.feed.validFrom}–{trip.feed.validTo}. Scheduled times, not live.
              {trip.feed.fares ? ' Fares are the published single-journey fares.' : ' Fares are not published in this timetable.'}{/unofficial/i.test(trip.feed.attribution) ? ' Unofficial data: some timetables may be wrong.' : ''} Arrival times round up, departures down.
            </p>
          </section>
        ) : !busy && !error ? (
          <Card index={2}><Empty icon={<Route/>} title="Search a route" body="Pick a timetable, choose two stops and a time. Options appear here, fastest first."/></Card>
        ) : null}
      </div>
    </div>
  );
}

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from './api.ts';
import type { City, TripLeg, TripOption, TripView } from './api.ts';
import { Bus, Metro, Walk } from './icons.tsx';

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
      <label htmlFor={id} className="mb-1 block text-[11px] tracking-[.16em] text-faint uppercase">{label}</label>
      <input id={id} role="combobox" aria-expanded={open && items.length > 0} aria-controls={id+'-list'} aria-autocomplete="list"
        value={text} onChange={e => type(e.target.value)} onBlur={() => window.setTimeout(() => setOpen(false),120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a+1,items.length-1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a-1,0)); }
          if (e.key === 'Enter' && open && items[active]) { e.preventDefault(); pick(items[active]?.name ?? ''); }
        }}
        placeholder="Type a stop name" autoComplete="off"
        className={'w-full rounded-2xl border bg-white/[.04] px-4 py-3 text-[15px] placeholder:text-faint focus:outline-none '+
          (value ? 'border-ember/50' : 'border-line focus:border-ember/60')}/>
      <AnimatePresence>
        {open && items.length ? (
          <motion.ul id={id+'-list'} role="listbox" initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            className="glass absolute z-30 mt-1 max-h-64 w-full overflow-auto !rounded-2xl !bg-[#1a1533]/95 p-1">
            {items.map((s,i) => (
              <li key={s.name} role="option" aria-selected={i === active} onMouseDown={e => { e.preventDefault(); pick(s.name); }}
                className={'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm '+(i === active ? 'bg-white/[.08] text-ink' : 'text-mute')}>
                <span>{s.name}</span>
                <span className="flex gap-1">{s.modes.map(m => (
                  <span key={m} className="rounded-full px-1.5 text-[10px]" style={{color:m === 'metro' ? 'var(--metro)' : 'var(--local)',background:'rgb(255 255 255 / .06)'}}>{m}</span>))}</span>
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
const lineColours:Record<string,string> = {'Red line':'#ff6b6b','Green line':'#5fd38d','Blue line':'#5aa9ff','Yellow line':'#ffd166','Purple line':'#b18cff','Pink line':'#ff8fc7'};
export const modeColor = (l:TripLeg) => l.kind === 'walk' ? 'var(--walk)' : lineColours[l.route] ?? (l.mode === 'metro' ? 'var(--metro)' : 'var(--local)');
export const sameStation = (l:TripLeg) => l.kind === 'walk' && l.from === l.to;

function Option({o,index,open,onToggle}:{o:TripOption;index:number;open:boolean;onToggle:()=>void}) {
  const rides = o.legs.filter(l => l.kind === 'ride');
  return (
    <motion.li layout initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{duration:.45,delay:index*.07,ease}} className="glass overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-5 py-4 text-left sm:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <p className="serif text-[2.1rem] leading-none">
            <span title={o.depart.exact}>{o.depart.display}</span><span className="mx-2 text-faint">→</span>
            <span className={index === 0 ? 'text-dawn' : ''} title={o.arrive.exact}>{o.arrive.display}</span>
            {o.arrive.nextDay ? <span className="ml-1 align-top text-xs text-faint">+1 day</span> : null}
          </p>
          <p className="text-right text-sm text-mute">{o.duration}
            <span className="block text-xs">{o.fare.text === 'Unknown' ? 'fare unknown' : <>{o.fare.text}{o.fare.complete ? '' : ' + bus fare'}</>}</span></p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {o.legs.map((l,i) => {
            const Icon = modeIcon(l);
            return (
              <span key={i} className="inline-flex items-center gap-1.5">
                {i ? <span className="text-faint">›</span> : null}
                <span className={'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs '+(l.kind === 'walk' ? 'text-mute' : 'bg-white/[.07] font-semibold')}
                  style={{color:modeColor(l)}}>
                  <Icon/>{l.kind === 'walk' ? (l.note ? l.note : sameStation(l) ? 'change' : l.minutes) : l.route}
                </span>
              </span>
            );
          })}
          <span className="ml-auto text-xs text-faint">{rides.length === 1 ? 'direct' : (rides.length-1)+' change'+(rides.length > 2 ? 's' : '')}</span>
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.ol initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.35,ease}}
            className="overflow-hidden border-t border-line px-5 sm:px-6">
            {o.legs.map((l,i) => (
              <li key={i} className="grid grid-cols-[3.4rem_1rem_1fr] gap-3 py-2.5 first:pt-4 last:pb-4">
                <span className="serif text-right text-xl leading-none" title={l.depart.exact}>{l.depart.display}</span>
                <span className="flex justify-center"><span className="mt-1 h-full w-[3px] rounded-full" style={{background:modeColor(l)}}/></span>
                <span className="text-sm">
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
  if (cities && !cities.length) return (
    <section className="glass p-7"><h2 className="serif text-3xl">Plan a trip</h2>
      <p className="mt-2 text-sm text-mute">No timetable is installed on this server. Run <code className="rounded bg-white/10 px-1.5">npm.cmd run build:timetable</code> (see docs/timetables.md).</p></section>
  );
  return (
    <div className="space-y-5">
      <section className="glass p-6 sm:p-8" aria-labelledby="plan-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="plan-title" className="serif text-[2.4rem] leading-none">Plan a trip</h2>
          {cities && cities.length > 1 ? (
            <div role="radiogroup" aria-label="Timetable" className="flex flex-wrap gap-1 rounded-full border border-line p-1 text-xs">
              {cities.map(c => (
                <button key={c.key} type="button" role="radio" aria-checked={c.key === city} onClick={() => choose(c.key)}
                  className={'rounded-full px-3 py-1 transition '+(c.key === city ? 'bg-ink text-sky' : 'text-mute hover:text-ink')}>{c.name}</button>
              ))}
            </div>
          ) : <span className="text-xs text-mute">{info ? info.name : '…'}</span>}
        </div>
        <p className="mt-2 text-sm text-mute">{city === 'hyderabad' || city === 'hmrl' || city === 'tgsrtc' ? 'Get to your bus: metro and city buses together, from home to the bus station.' : 'Your overnight bus drops you somewhere. Tell us where, and where you\'re going next.'}</p>
        <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void plan(0); }}>
          <StopField key={city+'f'} label="From" city={city} value={from} onChange={setFrom}/>
          <StopField key={city+'t'} label="To" city={city} value={to} onChange={setTo}/>
          <div>
            <label htmlFor="trip-date" className="mb-1 block text-[11px] tracking-[.16em] text-faint uppercase">Date</label>
            <input id="trip-date" type="date" value={date} onChange={e => setDate(e.target.value)}
              className="w-full rounded-2xl border border-line bg-white/[.04] px-4 py-3 text-[15px] [color-scheme:dark] focus:border-ember/60 focus:outline-none"/>
          </div>
          <div>
            <label htmlFor="trip-time" className="mb-1 block text-[11px] tracking-[.16em] text-faint uppercase">Ready to leave at</label>
            <input id="trip-time" type="time" value={time} onChange={e => setTime(e.target.value)}
              className="w-full rounded-2xl border border-line bg-white/[.04] px-4 py-3 text-[15px] [color-scheme:dark] focus:border-ember/60 focus:outline-none"/>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="submit" disabled={busy}
              className="rounded-full bg-ember px-6 py-3 text-sm font-semibold text-[#1b0f0a] transition hover:brightness-110 disabled:opacity-50">
              {busy ? 'Searching…' : 'Find routes'}</button>
            <button type="button" className="chip" onClick={() => { const f = from; setFrom(to); setTo(f); }}>Swap</button>
          </div>
        </form>
      </section>
      {error ? <p role="alert" className="glass px-5 py-3 text-sm text-bad">{error}</p> : null}
      {trip ? (
        <section aria-label="Trip options" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 px-1">
            <p className="mr-auto text-sm text-mute">{trip.from} → <span className="text-ink">{trip.to}</span>, leaving after {trip.after}</p>
            <span className="text-xs text-faint">Running late?</span>
            {[0,5,10,15].map(m => (
              <button key={m} type="button" className="chip" aria-pressed={later === m} disabled={busy} onClick={() => void plan(m)}>{m ? '+'+m+' min' : 'on time'}</button>
            ))}
          </div>
          <ul className="space-y-3">
            {trip.options.map((o,i) => <Option key={i+o.depart.exact+o.arrive.exact} o={o} index={i} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)}/>)}
          </ul>
          <p className="px-1 text-[11px] leading-relaxed text-faint">
            {trip.feed.attribution} · {trip.feed.licence} · timetable valid {trip.feed.validFrom}–{trip.feed.validTo}. Scheduled times, not live.
            {trip.feed.fares ? ' Fares are the published single-journey fares.' : ' Fares are not published in this timetable.'}{/unofficial/i.test(trip.feed.attribution) ? ' Unofficial data: some timetables may be wrong.' : ''} Arrival times round up, departures down.
          </p>
        </section>
      ) : null}
    </div>
  );
}

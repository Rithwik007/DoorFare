import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import type { City, DoorProgress, DoorRequest, DoorView, MemoryState, Preferences, TripLeg, TripOption } from './api.ts';
import { watchStops } from './gps.ts';
import type { Message } from './ask.tsx';
import { Lock, Moon, Shield } from './icons.tsx';
import { StopField, modeColor, modeIcon, sameStation } from './plan.tsx';
import { clearOwner, clearSaved, loadOwner, loadSaved, storeOwner, storeSaved } from './saved.ts';

// Door to door around the bus the traveller booked. Every time and amount shown is either the
// traveller's own entry (the booked bus) or a server search result formatted by core.

const ease = [0.22, 1, 0.36, 1] as const;
const errors:Record<string,string> = {
  unknown_home:'Pick your home stop from the list.', unknown_board:'Pick the boarding point from the list.',
  unknown_drop:'Pick the drop-off point from the list.', unknown_destination:'Pick your destination stop from the list.',
  cannot_reach_boarding:'No metro or bus gets you to the boarding point by the reporting time. Try an earlier stop or a later bus.',
  no_last_mile:'No city bus in the timetable after you get off. Try another destination stop.', outside_feed:'That date is outside the timetables we have.',
  bus_arrives_before_departure:'The arrival is before the departure. Tick "next morning" for an overnight bus.', invalid_input:'Check the times and numbers.',
  invalid_door:'Check the times and numbers.'
};
// Buffer presets: the traveller's own minutes for each label. Memory only ever recalls the label.
const buffers = {standard:{reportMinutes:'30',alightMinutes:'10'},extra:{reportMinutes:'45',alightMinutes:'20'}} as const;
const bufferOf = (f:{reportMinutes:string;alightMinutes:string}) =>
  (Object.keys(buffers) as (keyof typeof buffers)[]).find(k => buffers[k].reportMinutes === f.reportMinutes && buffers[k].alightMinutes === f.alightMinutes) ?? null;
const label = 'mb-1.5 block text-[11px] tracking-[.14em] text-faint uppercase';
const field = 'w-full min-w-0 rounded-xl border border-line bg-white/[.04] px-3.5 py-2.5 text-[15px] [color-scheme:dark] placeholder:text-faint focus:border-ember/60 focus:outline-none';

// ───────── State shared by the hero form, the results and the ask dock.
export function useDoor() {
  const [cities,setCities] = useState<City[]|null>(null);
  const [origin,setOrigin] = useState(''), [dest,setDest] = useState('');
  const [f,setF] = useState({home:'Panjagutta',board:'Mahatma Gandhi Bus Station',date:'',departTime:'17:30',reportMinutes:'30',
    drop:'Kempegowda Bus Station(Majestic/KBS)',arriveTime:'04:37',arriveNextDay:true,destination:'Muneshwara Devasthana',alightMinutes:'10',
    busLabel:'8207',busFare:'970',walk:'standard' as 'standard'|'slower'});
  const [memory,setMemory] = useState<MemoryState|null>(null);
  const [view,setView] = useState<DoorView|null>(null);
  const [late,setLate] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const [saved,setSaved] = useState<{plannedAt:string;offline:boolean}|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const set = (k:keyof typeof f) => (v:string|boolean) => setF(x => ({...x,[k]:v}));
  useEffect(() => {
    // Show the last plan straight away; it stays useful with no network at the bus stand.
    const kept = loadSaved();
    if (kept) { setView(kept.view); setF(x => ({...x,...kept.form} as typeof x)); setSaved({plannedAt:kept.plannedAt,offline:false}); }
    api.cities().then(r => {
      setCities(r.cities);
      setOrigin(r.cities.find(c => c.key === 'hyderabad')?.key ?? r.cities.find(c => /hyderabad/i.test(c.name))?.key ?? r.cities[0]?.key ?? '');
      setDest(r.cities.find(c => c.key === 'bmtc')?.key ?? r.cities.find(c => /bengaluru/i.test(c.name))?.key ?? r.cities.at(-1)?.key ?? '');
      if (!kept) setF(x => ({...x,date:r.now.date}));
      if (r.memory === 'off') setMemory({source:'off',consent:false,used:false,note:'No memory used',preferences:{}});
    }).catch(() => { if (kept) setSaved({plannedAt:kept.plannedAt,offline:true}); else setCities([]); });
    // Memory, only if the traveller switched it on earlier: recalled labels preselect options.
    const owner = loadOwner();
    if (owner) api.memory(owner).then(m => { setMemory(m); apply(m.preferences); }).catch(() => setMemory(null));
  },[]);
  function apply(p:Preferences) {
    setF(x => ({...x,...(p.walking_speed ? {walk:p.walking_speed} : {}),...(p.transfer_buffer ? buffers[p.transfer_buffer] : {})}));
  }
  async function remember(on:boolean) {
    try {
      let owner = loadOwner();
      if (!on) { if (owner) setMemory(await api.memoryConsent(owner,false)); return; }
      if (!owner) { owner = (await api.memoryOwner()).owner; storeOwner(owner); }
      await api.memoryConsent(owner,true);
      await api.memorySet(owner,'walking_speed',f.walk);
      const b = bufferOf(f);
      setMemory(b ? await api.memorySet(owner,'transfer_buffer',b) : await api.memory(owner));
    } catch { setMemory(m => m ? {...m,used:false,note:'No memory used'} : null); }
  }
  async function choose(key:keyof Preferences, value:'standard'|'extra'|'slower') {
    if (key === 'walking_speed') setF(x => ({...x,walk:value as 'standard'|'slower'}));
    else setF(x => ({...x,...buffers[value as keyof typeof buffers]}));
    const owner = loadOwner();
    if (owner && memory?.consent) try { setMemory(await api.memorySet(owner,key,value)); } catch { /* the choice still applies to this plan */ }
  }
  async function forgetMemory() {
    const owner = loadOwner();
    if (!owner) return;
    try { await api.memoryForget(owner); clearOwner(); setMemory(null); }
    catch { setMemory(m => m ? {...m,note:'Deletion pending · try again'} : m); }
  }
  const request = (lateMinutes:number):DoorRequest => ({originCity:origin,destinationCity:dest,home:f.home,board:f.board,date:f.date,departTime:f.departTime,
    reportMinutes:Number(f.reportMinutes),drop:f.drop,arriveTime:f.arriveTime,arriveNextDay:f.arriveNextDay,destination:f.destination,
    alightMinutes:Number(f.alightMinutes),busLabel:f.busLabel,busFareRupees:f.busFare.trim() ? Number(f.busFare) : null,lateMinutes,walk:f.walk});
  async function plan(lateMinutes:number) {
    setBusy(true); setError(null);
    try {
      const r = await api.door(request(lateMinutes)); setView(r.door); setLate(lateMinutes);
      storeSaved({view:r.door,form:f,plannedAt:r.plannedAt,cities:[origin,dest]}); setSaved({plannedAt:r.plannedAt,offline:false});
      return true;
    } catch (e) { setError(errors[e instanceof Error ? e.message : ''] ?? 'Could not plan that trip.'); return false; }
    finally { setBusy(false); }
  }
  // Questions about the plan: the server answers from the plan itself; "late" re-plans the last mile.
  async function ask(question:string) {
    const id = messages.length+1;
    setMessages(m => [...m,{id,role:'you',text:question}]);
    setBusy(true);
    try {
      const r = await api.doorAsk(request(late),question);
      setView(r.door); setLate(r.answer.lateMinutes);
      setMessages(m => [...m,{id:id+1,role:'doorfare',text:r.answer.text,stop:'replied'}]);
    } catch (e) {
      setMessages(m => [...m,{id:id+1,role:'event',text:errors[e instanceof Error ? e.message : ''] ?? 'Could not answer that.'}]);
    } finally { setBusy(false); }
  }
  const forget = () => { clearSaved(); setSaved(null); setView(null); };
  // Live progress from on-device GPS: only a matched stop name reaches the server (decision 0032).
  const [live,setLive] = useState<DoorProgress|null>(null);
  async function locate(atStop:string) {
    try { setLive((await api.doorProgress(request(late),atStop)).progress); } catch { /* not a stop in this plan */ }
  }
  return {cities,origin,dest,f,set,view,late,busy,error,saved,messages,plan,ask,forget,memory,remember,choose,forgetMemory,live,locate};
}
export type Door = ReturnType<typeof useDoor>;

// ───────── Hero form: the essentials up front, the rest behind "More options".
export function PlannerCard({d,onPlanned}:{d:Door;onPlanned:()=>void}) {
  const {f,set,origin,dest,busy} = d;
  const [more,setMore] = useState(false);
  if (d.cities && d.cities.length < 2 && !d.view) return (
    <div className="glass p-6 text-sm text-mute">This server has no timetables yet. See docs/timetables.md.</div>
  );
  return (
    <form className="glass relative p-5 sm:p-6" aria-label="Plan your night"
      onSubmit={e => { e.preventDefault(); void d.plan(0).then(ok => { if (ok) onPlanned(); }); }}>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <StopField key={origin+'h'} label="From home (Hyderabad)" city={origin} value={f.home} onChange={set('home')}/>
        <span className="hidden pb-3 text-faint sm:block" aria-hidden="true">→</span>
        <StopField key={dest+'x'} label="To (Bengaluru)" city={dest} value={f.destination} onChange={set('destination')}/>
      </div>
      <div className="mt-4 rounded-2xl border border-line bg-white/[.02] p-3.5">
        <p className="mb-2.5 flex items-center gap-2 text-xs text-mute"><Lock className="text-ember"/>Your booked bus <span className="text-faint">· kept exactly as you enter it</span></p>
        <div className="grid gap-3 sm:grid-cols-2">
          <StopField key={origin+'b'} label="Boarding point" city={origin} value={f.board} onChange={set('board')}/>
          <StopField key={dest+'d'} label="Drop-off point" city={dest} value={f.drop} onChange={set('drop')}/>
          <div className="grid grid-cols-2 items-end gap-2 sm:col-span-2">
            <div className="col-span-2"><label htmlFor="d-date" className={label}>Date</label><input id="d-date" type="date" value={f.date} onChange={e => set('date')(e.target.value)} className={field}/></div>
            <div><label htmlFor="d-time" className={label}>Departs</label><input id="d-time" type="time" value={f.departTime} onChange={e => set('departTime')(e.target.value)} className={field}/></div>
            <div><label htmlFor="a-time" className={label}>Arrives</label><input id="a-time" type="time" value={f.arriveTime} onChange={e => set('arriveTime')(e.target.value)} className={field}/></div>
          </div>
          <label className="-mt-1 flex items-center gap-2 text-sm text-mute sm:col-span-2"><input type="checkbox" checked={f.arriveNextDay} onChange={e => set('arriveNextDay')(e.target.checked)} className="accent-[var(--ember)]"/>Arrives the next morning</label>
        </div>
        <AnimatePresence initial={false}>
          {more ? (
            <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.3,ease}} className="overflow-hidden">
              <div className="grid grid-cols-2 gap-2 pt-3 sm:grid-cols-4">
                <div><label htmlFor="b-name" className={label}>Bus name</label><input id="b-name" value={f.busLabel} maxLength={60} onChange={e => set('busLabel')(e.target.value)} placeholder="e.g. 8207" className={field}/></div>
                <div><label htmlFor="b-fare" className={label}>Ticket (rupees)</label><input id="b-fare" inputMode="numeric" value={f.busFare} maxLength={6} onChange={e => set('busFare')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
                <div><label htmlFor="r-min" className={label}>Be early (min)</label><input id="r-min" inputMode="numeric" value={f.reportMinutes} maxLength={3} onChange={e => set('reportMinutes')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
                <div><label htmlFor="o-min" className={label}>Get off (min)</label><input id="o-min" inputMode="numeric" value={f.alightMinutes} maxLength={3} onChange={e => set('alightMinutes')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
              </div>
              <div className="grid gap-3 pt-3 sm:grid-cols-2">
                <Choice name="Buffers" value={bufferOf(f)} options={[['standard','Standard'],['extra','Extra time']]} onPick={v => void d.choose('transfer_buffer',v)}/>
                <Choice name="Walking pace" value={f.walk} options={[['standard','Standard'],['slower','Slower']]} onPick={v => void d.choose('walking_speed',v)}/>
              </div>
              <MemoryRow d={d}/>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more} className="mt-2.5 text-xs text-faint hover:text-ink">
          {more ? 'Fewer options' : 'More options · bus name, ticket, buffers, walking pace'}</button>
        {!more && d.memory?.used ? <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[11px] text-mute">From memory</span> : null}
      </div>
      <button type="submit" disabled={busy || !origin || !dest}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-ember px-6 py-3.5 text-[15px] font-semibold text-[#1b0f0a] shadow-[0_10px_40px_-10px_rgba(255,122,80,.7)] transition hover:brightness-110 disabled:opacity-50">
        {busy ? 'Planning your night…' : <>Plan my night <span aria-hidden="true">→</span></>}</button>
      {d.error ? <p role="alert" className="mt-3 text-sm text-bad">{d.error}</p> : null}
    </form>
  );
}

function Choice<T extends string>({name,value,options,onPick}:{name:string;value:T|null;options:readonly (readonly [T,string])[];onPick:(v:T)=>void}) {
  return (
    <div role="radiogroup" aria-label={name}>
      <span className={label}>{name}</span>
      <div className="flex gap-1 rounded-xl border border-line bg-white/[.03] p-1">
        {options.map(([v,text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)}
            className={'flex-1 rounded-lg px-3 py-1.5 text-sm transition '+(value === v ? 'bg-ember/20 text-ink' : 'text-mute hover:text-ink')}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// Memory: off until the traveller switches it on. Only the two labels above are kept.
function MemoryRow({d}:{d:Door}) {
  const m = d.memory, on = !!m?.consent;
  if (m?.source === 'off') return <p className="pt-3 text-xs text-faint">Memory is switched off on this server · No memory used</p>;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-mute">
      <label className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={e => void d.remember(e.target.checked)} className="accent-[var(--ember)]"/>
        Remember buffers and walking pace</label>
      <span className="text-faint">{m ? m.note : 'No memory used'}{m && m.source === 'hindsight' ? ' · Hindsight' : ''}</span>
      {m ? <button type="button" onClick={() => void d.forgetMemory()} className="text-faint underline-offset-2 hover:text-ink hover:underline">Forget me</button> : null}
    </div>
  );
}

function Legs({o}:{o:TripOption}) {
  return (
    <ol className="space-y-1">
      {o.legs.map((l:TripLeg,i) => {
        const Icon = modeIcon(l);
        return (
          <motion.li key={i} initial={{opacity:0,x:-6}} whileInView={{opacity:1,x:0}} viewport={{once:true}} transition={{duration:.4,delay:i*.05,ease}}
            className="grid grid-cols-[3.6rem_1.25rem_1fr] gap-3 py-1.5">
            <span className="serif text-right text-[1.3rem] leading-none" title={l.depart.exact}>{l.depart.display}</span>
            <span className="flex justify-center"><span className="h-full min-h-8 w-[3px] rounded-full" style={{background:l.kind === 'walk' ? 'repeating-linear-gradient(var(--walk) 0 4px, transparent 4px 9px)' : modeColor(l)}}/></span>
            <span className="text-sm leading-snug">
              {l.kind === 'walk'
                ? <span className="text-mute"><Icon className="mr-1 inline"/>{l.note === 'enter' ? <>Enter {l.from} station ({l.minutes})</> : l.note === 'exit' ? <>Exit to the street ({l.minutes})</> : sameStation(l) ? <>Change at {l.to} ({l.minutes} walk)</> : <>Walk {l.minutes} to <b className="font-medium text-ink">{l.to}</b></>}</span>
                : <><b className="inline-flex items-center gap-1 font-semibold" style={{color:modeColor(l)}}><Icon/>{l.route}</b> <span className="text-mute">towards {l.headsign || l.to}</span><br/>
                  <span className="text-mute">{l.from} → <b className="font-medium text-ink">{l.to}</b> · {l.stops} stop{l.stops === 1 ? '' : 's'} · arrive {l.arrive.display}</span></>}
            </span>
          </motion.li>
        );
      })}
    </ol>
  );
}

function Node({time,title,note,tone}:{time:string;title:string;note?:React.ReactNode;tone?:'dawn'}) {
  return (
    <div className="grid grid-cols-[3.6rem_1.25rem_1fr] items-center gap-3 py-2">
      <span className={'serif text-right text-[1.6rem] leading-none '+(tone ? 'text-dawn' : '')}>{time}</span>
      <span className="grid place-items-center"><span className={'h-3.5 w-3.5 rounded-full border-2 '+(tone ? 'border-dawn bg-dawn/30' : 'border-ink bg-sky')}/></span>
      <span><b className="block text-[15px] font-medium">{title}</b>{note ? <span className="block text-xs text-mute">{note}</span> : null}</span>
    </div>
  );
}

// ───────── Results: the night as a timeline, with a summary that stays in view.
export function Results({d}:{d:Door}) {
  const {view,late,f,busy,saved} = d;
  if (!view) return null;
  const first = view.first, last = view.last;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="glass order-2 px-4 py-6 sm:px-8 lg:order-1" aria-label="Your night, stop by stop">
        <h3 className="serif mb-4 pl-1 text-3xl">Your night</h3>
        <p className="mb-2 pl-1 text-[11px] tracking-[.18em] text-faint uppercase">Hyderabad · get to your bus</p>
        <Legs o={first}/>
        <Node time={first.arrive.display} title={view.bus.from} note={<>Report by {view.reportBy} · {view.spareAtBoarding === 'just in time' ? 'just in time' : view.spareAtBoarding+' to spare'}</>}/>
        <div className="grid grid-cols-[3.6rem_1.25rem_1fr] gap-3">
          <span/>
          <span className="flex justify-center"><span className="min-h-40 w-[3px] rounded-full" style={{background:'linear-gradient(var(--dusk), var(--violet) 35%, #1d1840 60%, var(--dawn))'}}/></span>
          <div className="relative my-3 overflow-hidden rounded-2xl border border-line bg-white/[.03] p-4">
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              {[[12,22],[34,70],[61,30],[80,64],[90,18]].map(([x,y],i) => <span key={i} className="absolute h-[2px] w-[2px] rounded-full bg-ink/50" style={{left:`${x}%`,top:`${y}%`}}/>)}
            </div>
            <p className="relative flex flex-wrap items-center gap-2 text-sm"><Moon className="text-dawn"/><b>{view.bus.label}</b>
              <span className="rounded-full bg-ok/15 px-2 py-0.5 text-[11px] text-ok">Booked · kept fixed</span></p>
            <p className="relative mt-1 text-sm text-mute">Leaves {view.bus.depart} · arrives {late ? <s className="text-faint">{f.arriveTime}</s> : null} {view.bus.arrive} {view.bus.nextDay ? 'next morning' : ''}
              {view.bus.fare ? <> · {view.bus.fare}</> : null}</p>
            <p className="relative mt-1 text-[11px] text-faint">As you entered it. DoorFare does not check bookings, seats or live position.</p>
          </div>
        </div>
        <Node time={view.bus.arrive} title={view.bus.to} note={<>Off the bus and out by {view.lastFrom}</>}/>
        <p className="mt-3 mb-2 pl-1 text-[11px] tracking-[.18em] text-faint uppercase">Bengaluru · to your door</p>
        <Legs o={last}/>
        <Node time={last.arrive.display} title={f.destination} tone="dawn" note="Destination"/>
      </section>

      <aside className="order-1 space-y-4 lg:sticky lg:top-24 lg:order-2" aria-label="Summary">
        {saved ? (
          <p className={'glass flex flex-wrap items-center gap-2 !rounded-full px-4 py-2 text-xs '+(saved.offline ? 'text-warn' : 'text-mute')}>
            {saved.offline ? 'Offline · saved plan' : 'Saved on this device'} · {saved.plannedAt}
            <button type="button" className="ml-auto text-faint hover:text-ink" onClick={d.forget}>forget</button>
          </p>
        ) : null}
        <div className="glass p-6">
          <p className="text-[11px] tracking-[.18em] text-faint uppercase">Leave home by</p>
          <p className="serif text-6xl leading-none" title={first.depart.exact}>{first.depart.display}</p>
          <p className="mt-1 text-xs text-mute">{f.home}</p>
          <div className="perforation my-4"/>
          <p className="text-[11px] tracking-[.18em] text-faint uppercase">At the door</p>
          <AnimatePresence mode="popLayout">
            <motion.p key={last.arrive.exact} initial={{opacity:0,y:10,filter:'blur(6px)'}} animate={{opacity:1,y:0,filter:'blur(0px)'}} exit={{opacity:0}}
              transition={{duration:.45,ease}} className={'serif text-6xl leading-none '+(late ? 'text-warn' : 'text-dawn')} title={last.arrive.exact}>{last.arrive.display}</motion.p>
          </AnimatePresence>
          <p className="mt-1 text-xs text-mute">next morning · {f.destination}</p>
          <div className="perforation my-4"/>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-faint">Report by</dt><dd className="font-medium">{view.reportBy}</dd></div>
            <div><dt className="text-xs text-faint">Fare</dt><dd className="font-medium">{view.fare.text === 'Unknown' ? 'Unknown' : view.fare.text}{view.fare.complete ? '' : <span className="text-xs font-normal text-faint"> + unpriced</span>}</dd></div>
          </dl>
        </div>
        <div className="glass p-5">
          <p className="text-sm font-medium">Bus running late?</p>
          <p className="mt-0.5 text-xs text-mute">Only the Bengaluru part is re-planned.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[0,15,30,60,90].map(m => (
              <button key={m} type="button" className="chip !px-3 !py-1 !text-xs" aria-pressed={late === m} disabled={busy || !!saved?.offline} onClick={() => void d.plan(m)}>{m ? '+'+m+' min' : 'on time'}</button>
            ))}
          </div>
        </div>
        <LiveCard d={d}/>
        <p className="flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-faint"><Shield className="mt-0.5 shrink-0 text-ok"/>
          <span>Scheduled times, not live. Departures round down, arrivals up. {view.feeds.map(x => x.attribution).join(' · ')}.</span></p>
      </aside>
    </div>
  );
}

// "Use my location": opt-in, foreground only, matched on this device against the plan's own stops.
function LiveCard({d}:{d:Door}) {
  const [status,setStatus] = useState<'off'|'loading'|'watching'|'paused'|'denied'|'unavailable'|'no_file'>('off');
  const stopRef = useState<{stop:(() => void)|null}>(() => ({stop:null}))[0];
  useEffect(() => () => stopRef.stop?.(),[stopRef]);
  const v = d.view;
  if (!v) return null;
  async function start() {
    if (!v) return;
    setStatus('loading');
    const originNames = [...v.first.legs.flatMap(l => [l.from,l.to]),v.bus.from];
    const destNames = [v.bus.to,...v.last.legs.flatMap(l => [l.from,l.to])];
    const fetched = await Promise.all([api.stopFile(d.origin,originNames).catch(() => null),api.stopFile(d.dest,destNames).catch(() => null)]);
    const stops = fetched.flatMap(r => r ? r.stops : []);
    if (!stops.length) { setStatus('no_file'); return; }
    stopRef.stop = watchStops(stops,name => void d.locate(name),s => setStatus(s));
  }
  const stop = () => { stopRef.stop?.(); stopRef.stop = null; setStatus('off'); };
  const words:Record<string,string> = {loading:'Starting…',watching:'Watching while this page is open',paused:'Paused while the page is hidden',
    denied:'Location permission was refused',unavailable:'This browser has no location service',no_file:'Location matching is not set up on this server'};
  return (
    <div className="glass p-5">
      <p className="text-sm font-medium">Where am I?</p>
      <p className="mt-0.5 text-xs text-mute">Optional. Your position is matched on this device and never sent; only the stop name is.</p>
      {status === 'off' || status === 'denied' || status === 'unavailable' || status === 'no_file' ? (
        <button type="button" className="chip mt-3 !text-xs" onClick={() => void start()}>Use my location while this page is open</button>
      ) : <button type="button" className="chip mt-3 !text-xs" onClick={stop}>Stop using location</button>}
      {status !== 'off' ? <p className="mt-2 text-xs text-faint" aria-live="polite">{words[status]}</p> : null}
      {d.live ? (
        <div className="mt-3 text-sm" aria-live="polite">
          <p>{d.live.text}</p>
          {d.live.suggestLateMinutes ? <button type="button" className="chip mt-2 !text-xs" onClick={() => void d.plan(d.live?.suggestLateMinutes ?? 0)}>
            Re-plan the Bengaluru part for +{d.live.suggestLateMinutes} min</button> : null}
        </div>
      ) : null}
    </div>
  );
}

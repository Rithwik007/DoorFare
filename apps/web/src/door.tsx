import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import type { City, DoorRequest, DoorView, TripLeg, TripOption } from './api.ts';
import { Lock, Moon, Shield } from './icons.tsx';
import { StopField, modeColor, modeIcon, sameStation } from './plan.tsx';
import { clearSaved, loadSaved, storeSaved } from './saved.ts';
import { AskDock } from './ask.tsx';
import type { Message } from './ask.tsx';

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
const label = 'mb-1 block text-[11px] tracking-[.16em] text-faint uppercase';
const field = 'w-full rounded-2xl border border-line bg-white/[.04] px-4 py-3 text-[15px] [color-scheme:dark] placeholder:text-faint focus:border-ember/60 focus:outline-none';

function Legs({o}:{o:TripOption}) {
  return (
    <ol className="space-y-1">
      {o.legs.map((l:TripLeg,i) => {
        const Icon = modeIcon(l);
        return (
          <motion.li key={i} initial={{opacity:0,x:-6}} whileInView={{opacity:1,x:0}} viewport={{once:true}} transition={{duration:.4,delay:i*.05,ease}}
            className="grid grid-cols-[3.6rem_1.25rem_1fr] gap-3 py-1.5">
            <span className="serif text-right text-[1.35rem] leading-none" title={l.depart.exact}>{l.depart.display}</span>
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

function Node({time,title,note,tone}:{time:string;title:string;note?:React.ReactNode;tone?:'dawn'|'ember'}) {
  return (
    <div className="grid grid-cols-[3.6rem_1.25rem_1fr] items-center gap-3 py-2">
      <span className={'serif text-right text-[1.65rem] leading-none '+(tone === 'dawn' ? 'text-dawn' : '')}>{time}</span>
      <span className="grid place-items-center"><span className={'h-3.5 w-3.5 rounded-full border-2 '+(tone ? 'border-dawn bg-dawn/30' : 'border-ink bg-sky')}/></span>
      <span><b className="block text-[15px] font-medium">{title}</b>{note ? <span className="block text-xs text-mute">{note}</span> : null}</span>
    </div>
  );
}

export function DoorToDoor() {
  const [cities,setCities] = useState<City[]|null>(null);
  const [origin,setOrigin] = useState(''), [dest,setDest] = useState('');
  const [f,setF] = useState({home:'Panjagutta',board:'Mahatma Gandhi Bus Station',date:'',departTime:'17:30',reportMinutes:'30',
    drop:'Kempegowda Bus Station(Majestic/KBS)',arriveTime:'04:37',arriveNextDay:true,destination:'Muneshwara Devasthana',alightMinutes:'10',
    busLabel:'8207',busFare:'970'});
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
    }).catch(() => { if (kept) setSaved({plannedAt:kept.plannedAt,offline:true}); else setCities([]); });
  },[]);

  const request = (lateMinutes:number):DoorRequest => ({originCity:origin,destinationCity:dest,home:f.home,board:f.board,date:f.date,departTime:f.departTime,
      reportMinutes:Number(f.reportMinutes),drop:f.drop,arriveTime:f.arriveTime,arriveNextDay:f.arriveNextDay,destination:f.destination,
      alightMinutes:Number(f.alightMinutes),busLabel:f.busLabel,busFareRupees:f.busFare.trim() ? Number(f.busFare) : null,lateMinutes});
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
  async function plan(lateMinutes:number) {
    setBusy(true); setError(null);
    try {
      const r = await api.door(request(lateMinutes)); setView(r.door); setLate(lateMinutes);
      storeSaved({view:r.door,form:f,plannedAt:r.plannedAt,cities:[origin,dest]}); setSaved({plannedAt:r.plannedAt,offline:false});
    }
    catch (e) { setError(errors[e instanceof Error ? e.message : ''] ?? 'Could not plan that trip.'); }
    finally { setBusy(false); }
  }
  if (cities && cities.length < 2 && !view) return (
    <section className="glass p-7"><h2 className="serif text-3xl">Door to door</h2>
      <p className="mt-2 text-sm text-mute">Door-to-door planning needs a Hyderabad and a Bengaluru timetable on this server. See docs/timetables.md.</p></section>
  );
  const last = view?.last, first = view?.first;
  return (
    <div className="space-y-5">
      <section className="glass p-6 sm:p-8" aria-labelledby="door-title">
        <h2 id="door-title" className="serif text-[2.4rem] leading-none">Door to door</h2>
        <p className="mt-2 text-sm text-mute">Tell us the overnight bus you booked. We plan how to reach it and how to get home from where it drops you.</p>
        <form className="mt-6 space-y-6" onSubmit={e => { e.preventDefault(); void plan(0); }}>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium text-ink"><Lock className="text-ember"/>Your booked bus <span className="text-xs font-normal text-faint">kept exactly as you enter it</span></legend>
            <StopField key={origin+'b'} label="Boarding point" city={origin} value={f.board} onChange={set('board')}/>
            <StopField key={dest+'d'} label="Drop-off point" city={dest} value={f.drop} onChange={set('drop')}/>
            <div className="grid grid-cols-2 gap-2">
              <div><label htmlFor="d-date" className={label}>Departs</label><input id="d-date" type="date" value={f.date} onChange={e => set('date')(e.target.value)} className={field}/></div>
              <div><label htmlFor="d-time" className={label}>at</label><input id="d-time" type="time" value={f.departTime} onChange={e => set('departTime')(e.target.value)} className={field}/></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label htmlFor="a-time" className={label}>Arrives</label><input id="a-time" type="time" value={f.arriveTime} onChange={e => set('arriveTime')(e.target.value)} className={field}/></div>
              <label className="mt-6 flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={f.arriveNextDay} onChange={e => set('arriveNextDay')(e.target.checked)} className="accent-[var(--ember)]"/>next morning</label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label htmlFor="b-name" className={label}>Bus (optional)</label><input id="b-name" value={f.busLabel} maxLength={60} onChange={e => set('busLabel')(e.target.value)} placeholder="e.g. 8207" className={field}/></div>
              <div><label htmlFor="b-fare" className={label}>Ticket (rupees)</label><input id="b-fare" inputMode="numeric" value={f.busFare} maxLength={6} onChange={e => set('busFare')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label htmlFor="r-min" className={label}>Early (min)</label><input id="r-min" inputMode="numeric" value={f.reportMinutes} maxLength={3} onChange={e => set('reportMinutes')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
              <div><label htmlFor="o-min" className={label}>Get off (min)</label><input id="o-min" inputMode="numeric" value={f.alightMinutes} maxLength={3} onChange={e => set('alightMinutes')(e.target.value.replace(/[^0-9]/g,''))} className={field}/></div>
            </div>
          </fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-medium text-ink">Your doors</legend>
            <StopField key={origin+'h'} label="Home stop (Hyderabad)" city={origin} value={f.home} onChange={set('home')}/>
            <StopField key={dest+'x'} label="Destination stop (Bengaluru)" city={dest} value={f.destination} onChange={set('destination')}/>
          </fieldset>
          <button type="submit" disabled={busy || !origin || !dest}
            className="rounded-full bg-ember px-7 py-3 text-sm font-semibold text-[#1b0f0a] transition hover:brightness-110 disabled:opacity-50">
            {busy ? 'Planning your night…' : 'Plan door to door'}</button>
        </form>
      </section>
      {error ? <p role="alert" className="glass px-5 py-3 text-sm text-bad">{error}</p> : null}
      <AnimatePresence mode="wait">
        {view && first && last ? (
          <motion.div key={last.arrive.exact+first.depart.exact} initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:.5,ease}} className="space-y-5">
            {saved ? (
              <p className={'glass flex flex-wrap items-center gap-2 !rounded-full px-4 py-2 text-xs '+(saved.offline ? 'text-warn' : 'text-mute')}>
                {saved.offline ? 'Offline · showing your saved plan' : 'Saved on this device'} · planned {saved.plannedAt}
                <button type="button" className="ml-auto text-faint underline-offset-2 hover:text-ink hover:underline" onClick={() => { clearSaved(); setSaved(null); setView(null); }}>forget</button>
              </p>
            ) : null}
            <section className="glass relative overflow-hidden px-6 py-6 sm:px-9" aria-label="Summary">
              <div className="grid grid-cols-2 items-end gap-3">
                <div><p className="text-xs tracking-[.18em] text-faint uppercase">Leave home by</p>
                  <p className="serif text-[clamp(2.9rem,12vw,5.2rem)] leading-[.9]" title={first.depart.exact}>{first.depart.display}</p>
                  <p className="text-xs text-mute">{f.home}</p></div>
                <div className="text-right"><p className="text-xs tracking-[.18em] text-faint uppercase">At the door</p>
                  <p className={'serif text-[clamp(2.9rem,12vw,5.2rem)] leading-[.9] '+(late ? 'text-warn' : 'text-dawn')} title={last.arrive.exact}>{last.arrive.display}</p>
                  <p className="text-xs text-mute">next morning · {f.destination}</p></div>
              </div>
              <div className="perforation my-5"/>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span>Report at {view.bus.from} by <b>{view.reportBy}</b></span>
                <span className="text-mute">{view.fare.text === 'Unknown' ? 'Fare unknown' : view.fare.text+(view.fare.complete ? '' : ' + unpriced parts')}</span>
                {late ? <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-xs text-warn">bus {late} min late · only the Bengaluru part changed</span> : null}
              </p>
            </section>

            <section className="glass px-4 py-6 sm:px-8" aria-label="Your night, stop by stop">
              <h3 className="mb-2 pl-1 text-[11px] tracking-[.18em] text-faint uppercase">Hyderabad · get to your bus</h3>
              <Legs o={first}/>
              <Node time={first.arrive.display} title={view.bus.from} note={<>Report by {view.reportBy} · {view.spareAtBoarding === 'just in time' ? 'just in time' : view.spareAtBoarding+' to spare'}</>}/>
              <div className="grid grid-cols-[3.6rem_1.25rem_1fr] gap-3">
                <span/>
                <span className="flex justify-center"><span className="min-h-44 w-[3px] rounded-full" style={{background:'linear-gradient(var(--dusk), var(--violet) 35%, #1d1840 60%, var(--dawn))'}}/></span>
                <div className="my-3 rounded-2xl border border-line bg-white/[.03] p-4">
                  <p className="flex flex-wrap items-center gap-2 text-sm"><Moon className="text-dawn"/><b>{view.bus.label}</b>
                    <span className="rounded-full bg-ok/15 px-2 py-0.5 text-[11px] text-ok">Booked · kept fixed</span></p>
                  <p className="mt-1 text-sm text-mute">Leaves {view.bus.depart} · arrives {late ? <s className="text-faint">{f.arriveTime}</s> : null} {view.bus.arrive} {view.bus.nextDay ? 'next morning' : ''}
                    {view.bus.fare ? <> · {view.bus.fare}</> : null}</p>
                  <p className="mt-1 text-[11px] text-faint">Times and fare as you entered them. DoorFare does not check bookings, seats or live position.</p>
                </div>
              </div>
              <Node time={view.bus.arrive} title={view.bus.to} note={<>Off the bus and out by {view.lastFrom}</>}/>
              <h3 className="mt-3 mb-2 pl-1 text-[11px] tracking-[.18em] text-faint uppercase">Bengaluru · to your door</h3>
              <Legs o={last}/>
              <Node time={last.arrive.display} title={f.destination} tone="dawn" note="Destination"/>
            </section>

            <section className="glass p-6 sm:p-8" aria-labelledby="late-door">
              <h3 id="late-door" className="serif text-3xl">Bus running late?</h3>
              <p className="mt-1 text-sm text-mute">Your booked bus and the Hyderabad part stay as they are. We re-plan only the ride from the drop-off.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[0,15,30,60,90].map(m => (
                  <button key={m} type="button" className="chip" aria-pressed={late === m} disabled={busy} onClick={() => void plan(m)}>{m ? '+'+m+' min' : 'on time'}</button>
                ))}
              </div>
            </section>
            <p className="flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-faint"><Shield className="mt-0.5 shrink-0 text-ok"/>
              <span>Scheduled times, not live. {view.feeds.map(x => x.attribution+' ('+x.licence+')').join(' · ')}. Departures round down, arrivals up.</span></p>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {view && !saved?.offline ? <AskDock messages={messages} busy={busy} provider="answers come from your plan" onSend={q => void ask(q)}
        suggestions={['When should I leave home?','When do I reach?','My bus is 40 min late','What if I miss the city bus?','How much will it cost?']}/> : null}
    </div>
  );
}

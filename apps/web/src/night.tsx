import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api.ts';
import type { TripLeg, TripOption } from './api.ts';
import { ChatCard } from './ask.tsx';
import { bufferOf } from './door.tsx';
import type { Door } from './door.tsx';
import { watchStops } from './gps.ts';
import { Alert, ArrowRight, Brain, Check, Clock, Coach, Door as DoorIcon, Home, Locate, Lock, Moon, Shield, Wallet } from './icons.tsx';
import { StopField, modeColor, modeIcon, sameStation } from './plan.tsx';
import { Badge, Card, Empty, Field, Segmented, Stat, ease, useToast } from './ui.tsx';

// Plan your night, and Tonight: the door-to-door planner as a dashboard. Every time and amount
// shown is the traveller's own entry (the booked bus) or a server search result formatted by core.

// ───────── Plan your night
function Step({n,title,subtitle,children,badge}:{n:number;title:string;subtitle?:string;children:ReactNode;badge?:ReactNode}) {
  return (
    <section className="grid gap-4 py-6 first:pt-1 last:pb-1 sm:grid-cols-[180px_1fr] sm:gap-8" aria-labelledby={'step-'+n}>
      <div>
        <p className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">{n}</span>
          <span id={'step-'+n} className="text-[14px] font-semibold">{title}</span></p>
        {subtitle ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-mute sm:pl-8">{subtitle}</p> : null}
        {badge ? <div className="mt-2 sm:pl-8">{badge}</div> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function PlanPage({d,onPlanned}:{d:Door;onPlanned:()=>void}) {
  const {f,set,origin,dest,busy} = d;
  const [advanced,setAdvanced] = useState(false);
  const toast = useToast();
  const noFeeds = d.cities && d.cities.length < 2;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card index={0}>
        <form className="px-5 py-4 sm:px-7 sm:py-6" aria-label="Plan your night"
          onSubmit={e => { e.preventDefault(); void d.plan(0).then(ok => { if (ok) { toast('Your night is planned.'); onPlanned(); } }); }}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <p className="text-[13px] text-mute">Three steps. The defaults are a real trip you can plan straight away.</p>
            {d.memory?.used ? <Badge tone="info" dot>Preferences from memory</Badge> : null}
          </div>
          {noFeeds ? <p className="rounded-lg bg-warn-soft px-4 py-3 text-[13px] text-warn">This server has no timetables yet. See docs/timetables.md.</p> : null}
          <div className="divide-y divide-line">
            <Step n={1} title="Where" subtitle="Your home stop in Hyderabad and where you are going in Bengaluru.">
              <div className="grid gap-4 sm:grid-cols-2">
                <StopField key={origin+'h'} label="From home (Hyderabad)" city={origin} value={f.home} onChange={set('home')}/>
                <StopField key={dest+'x'} label="To (Bengaluru)" city={dest} value={f.destination} onChange={set('destination')}/>
              </div>
            </Step>
            <Step n={2} title="Your booked bus" subtitle="Kept exactly as you enter it. DoorFare plans around it and never moves it."
              badge={<Badge tone="brand"><Lock/>Kept fixed</Badge>}>
              <div className="grid gap-4 sm:grid-cols-2">
                <StopField key={origin+'b'} label="Boarding point" city={origin} value={f.board} onChange={set('board')}/>
                <StopField key={dest+'d'} label="Drop-off point" city={dest} value={f.drop} onChange={set('drop')}/>
                <Field label="Departs" htmlFor="d-time"><input id="d-time" type="time" value={f.departTime} onChange={e => set('departTime')(e.target.value)} className="field"/></Field>
                <Field label="Arrives" htmlFor="a-time"><input id="a-time" type="time" value={f.arriveTime} onChange={e => set('arriveTime')(e.target.value)} className="field"/></Field>
                <Field label="Travel date" htmlFor="d-date"><input id="d-date" type="date" value={f.date} onChange={e => set('date')(e.target.value)} className="field"/></Field>
                <label className="flex items-center gap-3 self-end rounded-[10px] bg-sunk px-3.5 py-[11px] text-[13px] ring-1 ring-line">
                  <input type="checkbox" checked={f.arriveNextDay} onChange={e => set('arriveNextDay')(e.target.checked)} className="h-4 w-4 accent-[var(--ember)]"/>
                  <span><b className="font-medium">Arrives next morning</b></span>
                </label>
                <Field label="Bus name or number" htmlFor="b-name" hint="Optional"><input id="b-name" value={f.busLabel} maxLength={60} placeholder="e.g. 8207" onChange={e => set('busLabel')(e.target.value)} className="field"/></Field>
                <Field label="Ticket price (rupees)" htmlFor="b-fare" hint="Optional · used in the fare total"><input id="b-fare" inputMode="numeric" value={f.busFare} maxLength={6} onChange={e => set('busFare')(e.target.value.replace(/[^0-9]/g,''))} className="field"/></Field>
              </div>
            </Step>
            <Step n={3} title="Preferences" subtitle="How much spare time you like, and how fast you walk.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><p className="mb-1.5 text-[13px] font-medium">Buffers</p>
                  <Segmented label="Buffers" value={bufferOf(f)} options={[['standard','Standard'],['extra','Extra time']]} onChange={v => void d.choose('transfer_buffer',v)}/></div>
                <div><p className="mb-1.5 text-[13px] font-medium">Walking pace</p>
                  <Segmented label="Walking pace" value={f.walk} options={[['standard','Standard'],['slower','Slower']]} onChange={v => void d.choose('walking_speed',v)}/></div>
              </div>
              <button type="button" onClick={() => setAdvanced(a => !a)} aria-expanded={advanced} className="mt-3 text-[12.5px] font-medium text-info hover:underline">
                {advanced ? 'Hide exact minutes' : 'Set exact minutes'}</button>
              <AnimatePresence initial={false}>
                {advanced ? (
                  <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.25,ease}} className="overflow-hidden">
                    <div className="grid grid-cols-2 gap-3 pt-3">
                      <Field label="Be at boarding (min early)" htmlFor="r-min"><input id="r-min" inputMode="numeric" value={f.reportMinutes} maxLength={3} onChange={e => set('reportMinutes')(e.target.value.replace(/[^0-9]/g,''))} className="field"/></Field>
                      <Field label="Getting off the bus (min)" htmlFor="o-min"><input id="o-min" inputMode="numeric" value={f.alightMinutes} maxLength={3} onChange={e => set('alightMinutes')(e.target.value.replace(/[^0-9]/g,''))} className="field"/></Field>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <MemoryRow d={d}/>
            </Step>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <button type="submit" disabled={busy || !origin || !dest} className="btn btn-primary px-5">
              {busy ? 'Planning your night…' : <>Plan my night <ArrowRight/></>}</button>
            <p className="text-[12.5px] text-mute">Scheduled timetables · nothing is booked</p>
          </div>
          <AnimatePresence>{d.error ? (
            <motion.p role="alert" initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              className="mt-4 flex items-start gap-2 rounded-lg bg-bad-soft px-4 py-3 text-[13px] text-bad"><Alert className="mt-0.5 shrink-0"/>{d.error}</motion.p>) : null}
          </AnimatePresence>
        </form>
      </Card>
      <div className="space-y-6">
        <motion.figure initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.5,delay:.08,ease}} className="card relative overflow-hidden">
          <motion.img src="./images/metro-hyderabad.jpg" alt="" initial={{scale:1.08}} animate={{scale:1}} transition={{duration:1.6,ease}}
            className="h-56 w-full object-cover xl:h-64"/>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f1222] via-[#0f1222]/55 to-transparent"/>
          <figcaption className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="text-[22px] leading-tight font-semibold tracking-tight">Overnight bus?<br/><span className="text-[#ffb59c]">We’ll plan the rest.</span></p>
            <p className="mt-1.5 text-[12.5px] text-white/75">From your front door in Hyderabad to the door in Bengaluru.</p>
          </figcaption>
        </motion.figure>
        <Card index={2} title="How DoorFare works" icon={<Moon/>}>
          <ol className="space-y-4">
            {[[<Home key="h"/>,'Leave home on time','The latest metro or bus that still gets you to the boarding point before reporting time.'],
              [<Lock key="l"/>,'Your bus stays fixed','We plan around the bus you booked. We never move it or claim to book it.'],
              [<DoorIcon key="d"/>,'The 5 am last mile','The next city buses from the drop-off to your door, re-planned if you are late.']].map(([icon,title,body],i) => (
              <li key={i} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ember-soft text-dawn">{icon}</span>
                <span><b className="block text-[13.5px] font-semibold">{title}</b><span className="text-[12.5px] leading-relaxed text-mute">{body}</span></span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

// Memory: off until the traveller switches it on. Only the two labels above are kept.
function MemoryRow({d}:{d:Door}) {
  const m = d.memory, on = !!m?.consent;
  if (m?.source === 'off') return <p className="mt-4 flex items-center gap-2 text-[12.5px] text-faint"><Brain/>Memory is switched off on this server · No memory used</p>;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] bg-sunk px-3.5 py-3 text-[13px] ring-1 ring-line">
      <label className="flex items-center gap-2.5 font-medium">
        <button type="button" role="switch" aria-checked={on} disabled={d.saving} onClick={() => void d.remember(!on)}
          className={'relative h-5 w-9 rounded-full transition-colors disabled:opacity-60 '+(on ? 'bg-ember' : 'bg-line-strong')}>
          <motion.span layout transition={{type:'spring',stiffness:600,damping:35}} className={'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow '+(on ? 'right-0.5' : 'left-0.5')}/>
        </button>
        Remember these preferences
      </label>
      <span className="text-[12.5px] text-mute" aria-live="polite">{d.saving ? 'Saving to memory… this can take a minute; your choice already applies' : m ? m.note : 'No memory used'}{m && m.source === 'hindsight' ? ' · Hindsight' : ''}</span>
      {m ? <button type="button" onClick={() => void d.forgetMemory()} className="ml-auto text-[12.5px] font-medium text-bad hover:underline">Forget me</button> : null}
    </div>
  );
}

// ───────── Tonight
function legText(l:TripLeg) {
  if (l.kind === 'walk') return l.note === 'enter' ? <>Enter {l.from} station <span className="text-faint">· {l.minutes}</span></>
    : l.note === 'exit' ? <>Exit to the street <span className="text-faint">· {l.minutes}</span></>
    : sameStation(l) ? <>Change at {l.to} <span className="text-faint">· {l.minutes} walk</span></> : <>Walk to <b className="font-medium text-ink">{l.to}</b> <span className="text-faint">· {l.minutes}</span></>;
  return <><b className="font-semibold" style={{color:modeColor(l)}}>{l.route}</b> <span className="text-mute">towards {l.headsign || l.to}</span>
    <span className="block text-[12.5px] text-mute">{l.from} → <b className="font-medium text-ink">{l.to}</b> · {l.stops} stop{l.stops === 1 ? '' : 's'} · arrive {l.arrive.display}</span></>;
}

function Legs({o}:{o:TripOption}) {
  return (
    <ol className="relative">
      {o.legs.map((l,i) => {
        const Icon = modeIcon(l);
        return (
          <motion.li key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{duration:.35,delay:.15+i*.05,ease}}
            className="grid grid-cols-[4.4rem_2rem_1fr] items-start gap-2 py-2">
            <span className="num pt-1 text-right text-[15px]" title={l.depart.exact}>{l.depart.display}</span>
            <span className="relative flex h-full justify-center">
              <span className="absolute top-8 bottom-[-12px] w-[2px] rounded-full" style={{background:l.kind === 'walk' ? 'repeating-linear-gradient(var(--walk) 0 3px, transparent 3px 7px)' : modeColor(l)}}/>
              <span className="relative grid h-7 w-7 place-items-center rounded-full bg-surface text-[14px] ring-1 ring-line" style={{color:modeColor(l)}}><Icon/></span>
            </span>
            <span className="pt-1 text-[13.5px] leading-snug">{legText(l)}</span>
          </motion.li>
        );
      })}
    </ol>
  );
}

function Milestone({time,title,note,tone,icon}:{time:string;title:string;note?:ReactNode;tone?:'brand'|'ink';icon:ReactNode}) {
  return (
    <div className="grid grid-cols-[4.4rem_2rem_1fr] items-center gap-2 py-2">
      <span className={'num text-right text-[17px] '+(tone === 'brand' ? 'text-dawn' : '')}>{time}</span>
      <span className="flex justify-center"><span className={'grid h-7 w-7 place-items-center rounded-full text-[14px] '+(tone === 'brand' ? 'bg-ember text-white' : 'bg-ink text-white')}>{icon}</span></span>
      <span><b className="block text-[14px] font-semibold">{title}</b>{note ? <span className="block text-[12.5px] text-mute">{note}</span> : null}</span>
    </div>
  );
}

// The night at a glance: five moments joined by a line that draws itself.
function Journey({d}:{d:Door}) {
  const v = d.view;
  if (!v) return null;
  const points = [
    {label:'Leave home',time:v.first.depart.display,icon:<Home/>,place:d.f.home},
    {label:'Report by',time:v.reportBy,icon:<Clock/>,place:v.bus.from},
    {label:'Bus leaves',time:v.bus.depart,icon:<Coach/>,place:v.bus.label},
    {label:'Drop-off',time:v.bus.arrive,icon:<Moon/>,place:v.bus.to},
    {label:'At the door',time:v.last.arrive.display,icon:<DoorIcon/>,place:d.f.destination}
  ];
  return (
    <Card index={4} title="Your night at a glance" subtitle={'Hyderabad, '+v.bus.date+' → Bengaluru, next morning'}>
      <div className="relative overflow-x-auto scrollbar-none">
        <div className="relative min-w-[560px] px-2 pt-2 pb-1">
          <div className="absolute top-[30px] right-10 left-10 h-[3px] rounded-full bg-line"/>
          <motion.div initial={{scaleX:0}} animate={{scaleX:1}} transition={{duration:1.1,delay:.3,ease}} style={{originX:0}}
            className="absolute top-[30px] right-10 left-10 h-[3px] rounded-full bg-gradient-to-r from-ember via-metro to-local"/>
          <ol className="relative grid grid-cols-5">
            {points.map((p,i) => (
              <motion.li key={p.label} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.4,delay:.35+i*.15,ease}} className="flex flex-col items-center text-center">
                <span className={'grid h-11 w-11 place-items-center rounded-full text-[18px] ring-4 ring-surface '+(i === 4 ? 'bg-ember text-white' : i === 2 ? 'bg-ink text-white' : 'bg-sunk text-ink ring-offset-0 outline outline-1 outline-line')}>{p.icon}</span>
                <span className="mt-2 text-[11.5px] font-medium text-mute">{p.label}</span>
                <span className={'num text-[17px] '+(i === 4 ? 'text-dawn' : '')}>{p.time}</span>
                <span className="mt-0.5 line-clamp-1 max-w-[9rem] text-[11.5px] text-faint">{p.place}</span>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}

export function Tonight({d,go}:{d:Door;go:(p:'plan')=>void}) {
  const {view,late,f,busy,saved} = d;
  const toast = useToast();
  if (!view) return (
    <Card index={0}><Empty icon={<Moon/>} title="No night planned yet" body="Enter your booked overnight bus and DoorFare plans the whole night around it."
      action={<button type="button" className="btn btn-primary" onClick={() => go('plan')}>Plan my night <ArrowRight/></button>}/></Card>
  );
  const {first,last} = view;
  const doorTone = late ? 'warn' as const : 'brand' as const;
  return (
    <div className="space-y-6">
      <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:.35,ease}} className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="text-[18px] font-semibold tracking-tight">{f.home} <span className="text-faint">→</span> {f.destination}</p>
          <p className="text-[12.5px] text-mute">{view.bus.label} · {view.bus.from} to {view.bus.to} · {view.bus.date}</p>
        </div>
        {saved ? <Badge tone={saved.offline ? 'warn' : 'neutral'} dot>{saved.offline ? 'Offline · saved plan' : 'Saved on this device · '+saved.plannedAt}</Badge> : null}
        {late ? <Badge tone="warn" dot>Bus {late} min late</Badge> : <Badge tone="ok" dot>On schedule</Badge>}
        <button type="button" className="btn btn-secondary !py-2" onClick={() => go('plan')}>Edit plan</button>
        {saved ? <button type="button" className="btn btn-ghost !py-2" onClick={() => { d.forget(); toast('Saved plan removed from this device.','info'); }}>Forget</button> : null}
      </motion.div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat index={0} label="Leave home by" value={first.depart.display} caption={view.leaveNote ? view.leaveNote+' · '+f.home : f.home} icon={<Home/>}/>
        <Stat index={1} label="Report by" value={view.reportBy} caption={view.bus.from+' · '+(view.spareAtBoarding === 'just in time' ? 'just in time' : view.spareAtBoarding+' spare')} icon={<Clock/>}/>
        <Stat index={2} label="At the door" value={last.arrive.display} tone={doorTone} caption={'next morning · '+f.destination} icon={<DoorIcon/>}/>
        <Stat index={3} label="Fare" value={view.fare.text} caption={view.fare.complete ? 'all parts priced' : '+ unpriced parts · unknown, not zero'} icon={<Wallet/>}/>
      </div>
      <Journey d={d}/>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card index={5} title="Hyderabad · get to your bus" subtitle={'Metro and city buses, planned backwards from '+view.reportBy}>
            <Legs o={first}/>
            <Milestone time={view.reportBy} title={view.bus.from} note={'Report by '+view.reportBy+' · '+view.spareAtBoarding} icon={<Check/>} tone="ink"/>
          </Card>
          <Card index={6} title={<span className="flex items-center gap-2">{view.bus.label}<Badge tone="brand"><Lock/>Booked · kept fixed</Badge></span>}
            subtitle="As you entered it. DoorFare does not check bookings, seats or live position.">
            <div className="flex flex-wrap items-center gap-6">
              <div><p className="eyebrow">Leaves</p><p className="num text-[26px]">{view.bus.depart}</p><p className="text-[12.5px] text-mute">{view.bus.from}</p></div>
              <div className="relative h-[2px] min-w-24 flex-1 rounded-full bg-line">
                <motion.span initial={{left:'0%'}} animate={{left:'92%'}} transition={{duration:2.2,ease:'easeInOut',repeat:Infinity,repeatType:'reverse'}}
                  className="absolute -top-[9px] grid h-5 w-5 place-items-center rounded-full bg-ember text-[11px] text-white"><Coach/></motion.span>
              </div>
              <div className="text-right"><p className="eyebrow">Arrives</p>
                <p className="num text-[26px]">{late ? <s className="mr-2 text-[16px] text-faint">{f.arriveTime}</s> : null}{view.bus.arrive}</p>
                <p className="text-[12.5px] text-mute">{view.bus.nextDay ? 'next morning · ' : ''}{view.bus.to}</p></div>
            </div>
            {view.bus.fare ? <p className="mt-4 text-[12.5px] text-mute">Ticket {view.bus.fare}, as you entered it.</p> : null}
          </Card>
          <Card index={7} title="Bengaluru · to your door" subtitle={'From '+view.lastFrom+', after getting off the bus'}>
            <Legs o={last}/>
            <Milestone time={last.arrive.display} title={f.destination} note="Destination" icon={<DoorIcon/>} tone="brand"/>
            {view.laterOptions.length ? (
              <div className="mt-4 rounded-xl bg-sunk p-4 ring-1 ring-line">
                <p className="text-[13px] font-semibold">Miss it? Later options</p>
                <ul className="mt-2 space-y-1.5">
                  {view.laterOptions.map((o,i) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-3 text-[13px]">
                      <span className="num w-12">{o.depart.display}</span>
                      <span className="text-mute">{o.legs.filter(l => l.kind === 'ride').map(l => l.kind === 'ride' ? l.route : '').join(' + ')}</span>
                      <span className="ml-auto text-mute">at the door <b className="num text-ink">{o.arrive.display}</b></span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
          <p className="flex items-start gap-2 px-1 text-[12px] leading-relaxed text-faint"><Shield className="mt-0.5 shrink-0 text-ok"/>
            <span>Scheduled times, not live. Departures round down, arrivals up. {view.feeds.map(x => x.attribution).join(' · ')}.</span></p>
        </div>
        <div className="space-y-6">
          <Card index={5} title="Bus running late?" subtitle="Only the Bengaluru part is re-planned." icon={<Alert/>}>
            <div className="flex flex-wrap gap-2">
              {[0,15,30,60,90].map(m => (
                <button key={m} type="button" className="chip" aria-pressed={late === m} disabled={busy || !!saved?.offline}
                  onClick={() => void d.plan(m).then(ok => { if (ok) toast(m ? 'Re-planned for a bus '+m+' min late.' : 'Back on schedule.', m ? 'warn' : 'ok'); })}>{m ? '+'+m+' min' : 'On time'}</button>
              ))}
            </div>
          </Card>
          <LiveCard d={d}/>
          {!saved?.offline ? <ChatCard messages={d.messages} busy={d.busy} provider="answers come from your plan" onSend={q => void d.ask(q)}
            suggestions={['When should I leave home?','When do I reach?','My bus is 40 min late','What if I miss the city bus?','How much will it cost?']}/> : null}
        </div>
      </div>
    </div>
  );
}

// "Where am I?": opt-in, foreground only, matched on this device against the plan's own stops.
function LiveCard({d}:{d:Door}) {
  const [status,setStatus] = useState<'off'|'loading'|'watching'|'paused'|'denied'|'unavailable'|'no_file'>('off');
  const holder = useState<{stop:(() => void)|null}>(() => ({stop:null}))[0];
  useEffect(() => () => holder.stop?.(),[holder]);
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
    holder.stop = watchStops(stops,name => void d.locate(name),s => setStatus(s));
  }
  const stop = () => { holder.stop?.(); holder.stop = null; setStatus('off'); };
  const words:Record<string,string> = {loading:'Starting…',watching:'Watching while this page is open',paused:'Paused while the page is hidden',
    denied:'Location permission was refused',unavailable:'This browser has no location service',no_file:'Location matching is not set up on this server'};
  const active = status === 'watching' || status === 'loading' || status === 'paused';
  return (
    <Card index={6} title="Where am I?" subtitle="Optional. Matched on this device; only the stop name is sent." icon={<Locate/>}
      action={active ? <Badge tone="ok" dot>Live</Badge> : undefined}>
      {active ? <button type="button" className="btn btn-secondary w-full" onClick={stop}>Stop using location</button>
        : <button type="button" className="btn btn-secondary w-full" onClick={() => void start()}><Locate/>Use my location while this page is open</button>}
      {status !== 'off' ? <p className="mt-2 text-[12.5px] text-mute" aria-live="polite">{words[status]}</p> : null}
      <AnimatePresence>
        {d.live ? (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0}} className="mt-3 rounded-xl bg-sunk p-3.5 text-[13px] ring-1 ring-line" aria-live="polite">
            <p className="font-medium">{d.live.text}</p>
            {d.live.suggestLateMinutes ? <button type="button" className="btn btn-primary mt-3 w-full !py-2" onClick={() => void d.plan(d.live?.suggestLateMinutes ?? 0)}>
              Re-plan Bengaluru for +{d.live.suggestLateMinutes} min</button> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Card>
  );
}

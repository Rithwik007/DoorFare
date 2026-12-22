import { motion, useScroll, useTransform } from 'motion/react';
import { useState } from 'react';
import { Check, Clock, Lock, Moon, Shield } from './icons.tsx';

const ease = [0.22, 1, 0.36, 1] as const;
export type Page = 'home'|'cities'|'sample';

// ───────── Navigation: a translucent bar that firms up once you scroll.
export function Nav({page,go}:{page:Page;go:(p:Page,anchor?:string)=>void}) {
  const {scrollY} = useScroll();
  const bg = useTransform(scrollY,[0,80],['rgba(13,11,32,0)','rgba(13,11,32,0.72)']);
  const border = useTransform(scrollY,[0,80],['rgba(255,255,255,0)','rgba(255,255,255,0.08)']);
  const [open,setOpen] = useState(false);
  const links:[string,()=>void][] = [['Plan',() => go('home','top')],['How it works',() => go('home','how')],
    ['City trips',() => go('cities')],['Sample night',() => go('sample')]];
  return (
    <motion.header style={{backgroundColor:bg,borderColor:border}} className="fixed inset-x-0 top-0 z-40 border-b backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Main">
        <button type="button" onClick={() => go('home','top')} className="flex items-baseline gap-2" aria-label="DoorFare home">
          <span className="serif text-[1.75rem] leading-none italic">DoorFare</span>
        </button>
        <div className="hidden items-center gap-1 md:flex">
          {links.map(([name,act]) => (
            <button key={name} type="button" onClick={act}
              className={'rounded-full px-3.5 py-1.5 text-sm transition '+((name === 'City trips' && page === 'cities') || (name === 'Sample night' && page === 'sample')
                ? 'bg-white/10 text-ink' : 'text-mute hover:text-ink')}>{name}</button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go('home','top')}
            className="hidden rounded-full bg-ember px-4 py-2 text-sm font-semibold text-[#1b0f0a] transition hover:brightness-110 sm:block">Plan my night</button>
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Menu"
            className="grid h-9 w-9 place-items-center rounded-full border border-line md:hidden">
            <span className="block h-px w-4 bg-ink shadow-[0_5px_0_var(--ink),0_-5px_0_var(--ink)]"/>
          </button>
        </div>
      </nav>
      {open ? (
        <div className="border-t border-line px-5 py-3 md:hidden">
          {links.map(([name,act]) => <button key={name} type="button" onClick={() => { setOpen(false); act(); }} className="block w-full py-2 text-left text-sm text-mute">{name}</button>)}
        </div>
      ) : null}
    </motion.header>
  );
}

// ───────── Hero art: the overnight arc from Hyderabad to Bengaluru, dusk to dawn.
export function HeroArt() {
  return (
    <svg viewBox="0 0 520 220" className="w-full" role="img" aria-label="An overnight arc from Hyderabad at dusk to Bengaluru at dawn">
      <defs>
        <linearGradient id="hero-arc" x1="0" x2="1"><stop offset="0" stopColor="var(--dusk)"/><stop offset=".5" stopColor="var(--violet)"/><stop offset="1" stopColor="var(--dawn)"/></linearGradient>
        <radialGradient id="hero-glow"><stop offset="0" stopColor="var(--dawn)" stopOpacity=".5"/><stop offset="1" stopColor="var(--dawn)" stopOpacity="0"/></radialGradient>
      </defs>
      {[[90,70],[150,40],[230,22],[300,30],[380,48],[440,80],[200,60],[330,70]].map(([x,y],i) => (
        <motion.circle key={i} cx={x} cy={y} r={1.3} fill="var(--ink)" initial={{opacity:0}} animate={{opacity:[.2,.8,.2]}}
          transition={{duration:4+i%3,repeat:Infinity,delay:i*.4}}/>
      ))}
      <motion.path d="M40 190 Q260 -40 480 190" fill="none" stroke="url(#hero-arc)" strokeWidth="2.5" strokeLinecap="round"
        initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:2.2,ease}}/>
      <path d="M40 190 Q260 -40 480 190" fill="none" stroke="url(#hero-arc)" strokeWidth="10" strokeOpacity=".12" strokeLinecap="round"/>
      <motion.g initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.1,duration:.8}}>
        <circle cx="260" cy="76" r="24" fill="url(#hero-glow)"/>
        <g transform="translate(248 64)" color="var(--dawn)"><Moon width={24} height={24}/></g>
      </motion.g>
      <circle cx="40" cy="190" r="7" fill="var(--dusk)"/><circle cx="480" cy="190" r="7" fill="var(--dawn)"/>
      <text x="40" y="214" textAnchor="middle" className="fill-mute text-[12px]">Hyderabad</text>
      <text x="480" y="214" textAnchor="middle" className="fill-mute text-[12px]">Bengaluru</text>
      <text x="40" y="170" textAnchor="middle" className="serif fill-ink text-[15px]">dusk</text>
      <text x="480" y="170" textAnchor="middle" className="serif fill-ink text-[15px]">dawn</text>
    </svg>
  );
}

function Reveal({children,delay = 0}:{children:React.ReactNode;delay?:number}) {
  return <motion.div initial={{opacity:0,y:24}} whileInView={{opacity:1,y:0}} viewport={{once:true,margin:'-60px'}} transition={{duration:.7,delay,ease}}>{children}</motion.div>;
}

// ───────── How it works: three steps.
export function HowItWorks() {
  const steps = [
    {icon:Lock,title:'Enter the bus you booked',text:'Boarding point, departure, drop-off and expected arrival. DoorFare keeps it exactly as you enter it.'},
    {icon:Clock,title:'We plan both ends',text:'The latest metro or bus that still gets you to the boarding point in time, and the best ride from the drop-off to your door.'},
    {icon:Moon,title:'Late? Only the end changes',text:'Tap how late the bus is or just ask. Your Hyderabad trip and your booking stay put; only the Bengaluru ride is re-planned.'}
  ];
  return (
    <section id="how" className="scroll-mt-24" aria-labelledby="how-title">
      <Reveal><p className="text-xs tracking-[.2em] text-faint uppercase">How it works</p>
        <h2 id="how-title" className="serif mt-2 text-[clamp(2.2rem,5vw,3.4rem)] leading-[1.05]">One night, planned around<br/>the seat you already booked.</h2></Reveal>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {steps.map((s,i) => (
          <Reveal key={s.title} delay={i*.1}>
            <div className="glass h-full p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ember/15 text-lg text-ember"><s.icon/></span>
              <p className="mt-4 text-[11px] tracking-[.18em] text-faint uppercase">Step {i+1}</p>
              <h3 className="serif mt-1 text-2xl">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">{s.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ───────── Trust: what is checked, what is not, and where the data comes from.
export function Trust() {
  const yes = ['Every time and fare comes from a timetable search or your own entry, never from the AI',
    'Times are rounded the safe way: leave-by times down, arrival times up',
    'Metro station entry and exit, and walks between stops, are included',
    'Unknown fares stay unknown, never shown as zero'];
  const no = ['No live bus or train positions', 'No bookings, seats or payments', 'Intercity bus times are the ones you enter'];
  return (
    <section id="trust" className="scroll-mt-24" aria-labelledby="trust-title">
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Reveal>
          <div className="glass h-full p-7">
            <p className="text-xs tracking-[.2em] text-faint uppercase">Every number is checked</p>
            <h2 id="trust-title" className="serif mt-2 text-4xl leading-tight">Calm answers at 4 a.m.</h2>
            <ul className="mt-5 space-y-3">
              {yes.map(t => <li key={t} className="flex gap-2.5 text-sm"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ok/15 text-ok"><Check/></span>{t}</li>)}
            </ul>
            <p className="mt-6 text-xs tracking-[.16em] text-faint uppercase">What DoorFare does not do</p>
            <ul className="mt-2 space-y-1.5">{no.map(t => <li key={t} className="text-sm text-mute">· {t}</li>)}</ul>
          </div>
        </Reveal>
        <Reveal delay={.1}>
          <div className="glass h-full p-7">
            <p className="text-xs tracking-[.2em] text-faint uppercase">Open timetables</p>
            <dl className="mt-4 space-y-4 text-sm">
              <div><dt className="font-medium">Hyderabad Metro</dt><dd className="text-mute">Hyderabad Metro Rail Ltd., via Open Data Telangana. Official fares included.</dd></div>
              <div><dt className="font-medium">Hyderabad city buses</dt><dd className="text-mute">TGSRTC, via Open Data Telangana.</dd></div>
              <div><dt className="font-medium">Bengaluru city buses</dt><dd className="text-mute">Unofficial BMTC dataset (ODbL); some timetables may be wrong.</dd></div>
            </dl>
            <p className="mt-6 flex items-start gap-2 text-xs text-faint"><Shield className="mt-0.5 shrink-0 text-ok"/>Your plan is stored only on this device so it opens offline. Nothing about your trip is shared.</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer({go}:{go:(p:Page,anchor?:string)=>void}) {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 pt-10 pb-32 text-sm text-faint sm:flex-row sm:items-end sm:justify-between">
        <div><p className="serif text-2xl text-ink italic">DoorFare</p><p className="mt-1">Door to door, overnight. Hyderabad → Bengaluru.</p></div>
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={() => go('home','top')} className="hover:text-ink">Plan</button>
          <button type="button" onClick={() => go('cities')} className="hover:text-ink">City trips</button>
          <button type="button" onClick={() => go('sample')} className="hover:text-ink">Sample night</button>
        </div>
        <p className="max-w-xs text-xs">Scheduled times, not live. Timetables © their publishers under OGL-India, GODL-India and ODbL.</p>
      </div>
    </footer>
  );
}

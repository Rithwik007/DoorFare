import { MotionConfig, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { AskDock } from './ask.tsx';
import { PlannerCard, Results, useDoor } from './door.tsx';
import { PlanTrip } from './plan.tsx';
import { SampleNight } from './sample.tsx';
import { Footer, HeroArt, HowItWorks, Nav, Trust } from './site.tsx';
import type { Page } from './site.tsx';

const ease = [0.22, 1, 0.36, 1] as const;

export function App() {
  const [page,setPage] = useState<Page>('home');
  const door = useDoor();
  // Navigate between pages and sections; sections scroll smoothly once the page is shown.
  const go = (p:Page, anchor?:string) => {
    setPage(p);
    window.setTimeout(() => {
      if (anchor === 'top' || !anchor) window.scrollTo({top:0,behavior:'smooth'});
      else document.getElementById(anchor)?.scrollIntoView({behavior:'smooth',block:'start'});
    },40);
  };
  useEffect(() => { document.title = page === 'cities' ? 'City trips · DoorFare' : page === 'sample' ? 'Sample night · DoorFare' : 'DoorFare · Door to door, overnight'; },[page]);
  const showResults = () => window.setTimeout(() => document.getElementById('results')?.scrollIntoView({behavior:'smooth',block:'start'}),300);

  return (
    <MotionConfig reducedMotion="user">
      <div className="sky"><i/></div>
      <div className="grain"/>
      <Nav page={page} go={go}/>
      <div className="mx-auto w-full max-w-6xl px-5 pt-24">
        {page === 'home' ? (
          <main className="space-y-24 sm:space-y-32">
            <section id="top" className="grid min-h-[calc(100svh-7rem)] items-center gap-10 lg:grid-cols-[1.05fr_1fr]" aria-labelledby="hero-title">
              <div>
                <motion.p initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.6,ease}}
                  className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-mute">
                  <span className="h-1.5 w-1.5 rounded-full bg-ok"/>Real timetables · Hyderabad &amp; Bengaluru
                </motion.p>
                <motion.h1 id="hero-title" initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} transition={{duration:.8,delay:.08,ease}}
                  className="serif mt-5 text-[clamp(3rem,7.5vw,5.8rem)] leading-[.95]">
                  Overnight bus?<br/><span className="italic text-dawn">We’ll plan the rest.</span>
                </motion.h1>
                <motion.p initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} transition={{duration:.8,delay:.18,ease}}
                  className="mt-5 max-w-md text-[17px] leading-relaxed text-mute">
                  Tell DoorFare the bus you booked. It works out when to leave home, how to reach the boarding point, and the
                  ride from the drop-off to your door, with every time checked against real timetables.
                </motion.p>
                <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:1,delay:.3}} className="mt-8 hidden max-w-lg lg:block"><HeroArt/></motion.div>
              </div>
              <motion.div initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.8,delay:.2,ease}}>
                <PlannerCard d={door} onPlanned={showResults}/>
              </motion.div>
            </section>
            {door.view ? <section id="results" className="scroll-mt-24"><Results d={door}/></section> : null}
            <HowItWorks/>
            <Trust/>
          </main>
        ) : page === 'cities' ? (
          <main className="mx-auto max-w-[44rem] pb-24"><PlanTrip/></main>
        ) : (
          <main><SampleNight/></main>
        )}
      </div>
      <Footer go={go}/>
      {page === 'home' && door.view && !door.saved?.offline ? <AskDock messages={door.messages} busy={door.busy} provider="answers come from your plan"
        onSend={q => void door.ask(q)} suggestions={['When should I leave home?','When do I reach?','My bus is 40 min late','What if I miss the city bus?','How much will it cost?']}/> : null}
    </MotionConfig>
  );
}

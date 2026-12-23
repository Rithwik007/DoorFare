import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { DataPage } from './data.tsx';
import { useDoor } from './door.tsx';
import { Travel } from './go.tsx';
import { Guard } from './guard.tsx';
import { ArrowRight, Plus } from './icons.tsx';
import { PlanPage, Tonight } from './night.tsx';
import { PlanTrip } from './plan.tsx';
import { SampleNight } from './sample.tsx';
import { MobileTabs, Sidebar, Topbar, pages } from './shell.tsx';
import type { Page } from './shell.tsx';
import { ToastProvider } from './ui.tsx';

// The dashboard (docs/design/dashboard.md): one shell, six pages. The door-to-door state lives
// here so Plan and Tonight share it and a saved plan opens straight onto Tonight.
export function App() {
  const door = useDoor();
  const [page,setPage] = useState<Page>('go');
  const [opened,setOpened] = useState(false);
  // A plan saved on this device (or one just made) opens on Tonight.
  useEffect(() => { if (door.view && !opened) { setPage('tonight'); setOpened(true); } },[door.view,opened]);
  useEffect(() => { document.title = (pages.find(p => p.id === page)?.name ?? 'DoorFare')+' · DoorFare'; },[page]);
  const go = (p:Page) => { setPage(p); window.scrollTo({top:0,behavior:'smooth'}); };
  const status = {online:door.saved?.offline ? false : door.cities === null ? null : door.cities.length > 0,
    feeds:door.cities?.length ?? 0,memory:door.memorySource,hasPlan:!!door.view};
  const action = page === 'go' ? null : page === 'tonight' || page === 'plan'
    ? (door.view && page === 'plan' ? <button type="button" className="btn btn-secondary hidden !py-2 sm:inline-flex" onClick={() => go('tonight')}>Open tonight’s plan <ArrowRight/></button> : null)
    : <button type="button" className="btn btn-primary hidden !py-2 sm:inline-flex" onClick={() => go('plan')}><Plus/>Plan a night</button>;
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Sidebar page={page} go={go} status={status}/>
        <div className="min-h-screen pb-24 lg:pb-10 lg:pl-[248px]">
          <Topbar page={page} actions={action}/>
          <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <AnimatePresence mode="wait">
              <motion.div key={page} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:.28,ease:[0.22,1,0.36,1]}}>
                <Guard name={pages.find(p => p.id === page)?.name ?? 'This page'} reset={page}>{page === 'go' ? <Travel/> : page === 'plan' ? <PlanPage d={door} onPlanned={() => go('tonight')}/>
                  : page === 'tonight' ? <Tonight d={door} go={go}/>
                  : page === 'cities' ? <PlanTrip/>
                  : page === 'lab' ? <SampleNight/>
                  : <DataPage d={door}/>}</Guard>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
        <MobileTabs page={page} go={go}/>
      </ToastProvider>
    </MotionConfig>
  );
}

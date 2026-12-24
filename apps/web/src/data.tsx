import { motion } from 'motion/react';
import type { Door } from './door.tsx';
import { Brain, Check, Database, Locate, Shield, X } from './icons.tsx';
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { Badge, Card, ease } from './ui.tsx';

// Data & privacy: where every number comes from, what is not checked, and what stays on the
// device. Text only; nothing here is computed.

const checked = ['Every time and fare comes from a timetable search or your own entry, never from the AI',
  'Times are rounded the safe way: leave-by times down, arrival times up',
  'Metro station entry and exit, and walks between stops, are included',
  'Unknown fares stay unknown, never shown as zero',
  'Your booked bus is never moved, and a leg you mark as booked is never re-planned'];
const notDone = ['No live tracking for trains, metro, Karnataka or Maharashtra buses, or city trips','No bookings, seats or payments','No bus or train fares: the timetables do not publish them','In Plan your night, the intercity bus times are the ones you enter',
  'Reporting cut-off at the bus station is unknown','Bengaluru city-bus fares are not published'];
const states = [['Telangana','All TGSRTC buses and Hyderabad Metro','About 1 scheduled bus in 8 can be tracked live by day, very few late at night'],['Andhra Pradesh','APSRTC buses across the state','About 4 scheduled buses in 10 can be tracked live by day'],
  ['Karnataka','Reserved long-distance buses only','No live tracking'],['Maharashtra','MSRTC buses from some towns; none starting from Mumbai, Thane, Nagpur, Chhatrapati Sambhajinagar, Nanded, Satara or Dhule. Times after the first stop are estimates','No live tracking'],['All India','Trains, from an unofficial timetable','No live tracking: use NTES']] as const;
const photos = [
  {src:'./images/metro-hyderabad.jpg',title:'Hyderabad Metro near Begumpet',by:'iMahesh',licence:'CC BY-SA 4.0'},
  {src:'./images/mgbs-hyderabad.jpg',title:'MGBS bus station, Hyderabad',by:'Cephas 405',licence:'CC BY-SA 3.0'},
  {src:'./images/bmtc-bengaluru.jpg',title:'BMTC Volvo bus, Bengaluru',by:'FriendsofBMTC',licence:'CC BY-SA 4.0'}
];

export function DataPage({d}:{d:Door}) {
  const feeds = d.cities ?? [];
  const [region,setRegion] = useState<{attribution:string;licence:string}|null>(null);
  useEffect(() => { api.goInfo().then(r => setRegion(r.region)).catch(() => setRegion(null)); },[]);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card index={0} title="What DoorFare checks" icon={<Shield/>}>
          <ul className="space-y-3">
            {checked.map(t => <li key={t} className="flex gap-3 text-[13.5px]"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ok-soft text-[12px] text-ok"><Check/></span>{t}</li>)}
          </ul>
        </Card>
        <Card index={1} title="What it does not do" icon={<X/>}>
          <ul className="space-y-3">
            {notDone.map(t => <li key={t} className="flex gap-3 text-[13.5px] text-mute"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sunk text-[12px] text-faint ring-1 ring-line"><X/></span>{t}</li>)}
          </ul>
        </Card>
      </div>
      <Card index={2} title="Travel: what is covered" subtitle="Any town to any town" icon={<Database/>}>
        <ul className="divide-y divide-line">{states.map(([s,what,live]) => <li key={s} className="grid gap-1 py-2.5 text-[13px] sm:grid-cols-[150px_1fr_1fr]"><b className="font-medium">{s}</b><span className="text-mute">{what}</span><span className="text-mute">{live}</span></li>)}</ul>
        {region ? <p className="mt-3 text-[12px] leading-relaxed text-faint">{region.attribution}. {region.licence}. Live bus data: APSRTC and TGSRTC, via reclaim.city. When you open a map, the server also fetches where buses on a named trip were last heard. It keeps nothing and never reads number plates.</p> : null}
      </Card>
      <Card index={2} title="City timetables" subtitle="Used by City trips and Plan your night. Scheduled, not live." icon={<Database/>}>
        {feeds.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead><tr className="border-b border-line text-[12px] text-mute"><th className="py-2 pr-4 font-medium">Feed</th><th className="py-2 pr-4 font-medium">Source</th>
                <th className="py-2 pr-4 font-medium">Licence</th><th className="py-2 font-medium">Valid</th></tr></thead>
              <tbody>
                {feeds.map((c,i) => (
                  <motion.tr key={c.key} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:.1+i*.05}} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4 font-medium">{c.name}</td><td className="py-3 pr-4 text-mute">{c.attribution}</td>
                    <td className="py-3 pr-4"><Badge>{c.licence}</Badge></td><td className="py-3 text-mute">{c.validFrom} – {c.validTo}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[13px] text-mute">The server is not reachable right now, so the feed list is unavailable.</p>}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card index={3} title="Memory" subtitle={d.memorySource === 'off' ? 'Switched off on this server' : d.memorySource === 'hindsight' ? 'Stored with Hindsight' : 'Stored on this server'} icon={<Brain/>}>
          <p className="text-[13.5px] leading-relaxed text-mute">Off until you switch it on in <b className="text-ink">Plan your night → Preferences</b>. It keeps only two labels: your buffers (standard or extra) and walking pace (standard or slower). No trips, places, times or messages.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Badge tone={d.memory?.used ? 'info' : 'neutral'} dot>{d.memory?.note ?? 'No memory used'}</Badge>
            {d.memory ? <button type="button" className="btn btn-secondary !py-1.5 text-[13px]" onClick={() => void d.forgetMemory()}>Forget me</button> : null}
          </div>
        </Card>
        <Card index={4} title="Location" subtitle="Optional, foreground only" icon={<Locate/>}>
          <p className="text-[13.5px] leading-relaxed text-mute">“Where am I?” on Tonight uses your phone’s location only after you tap it, only while the page is open. Your position is compared with your own plan’s stops on this device and then discarded. Only the stop name is sent.</p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-mute">Maps are optional. Opening one loads map images from <b className="text-ink">OpenStreetMap</b>, which then sees your internet address and the area shown. Your own location is never sent or drawn there.</p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-mute">Your last plan is saved on this device so it opens without a network at the bus stand. <b className="text-ink">Forget</b> on Tonight removes it.</p>
        </Card>
      </div>
      <Card index={5} title="Photo credits" subtitle="Wikimedia Commons, Creative Commons Attribution-ShareAlike. Resized; metadata removed. Maps: Leaflet (BSD-2-Clause) with OpenStreetMap data.">
        <div className="grid gap-4 sm:grid-cols-3">
          {photos.map((p,i) => (
            <motion.figure key={p.src} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:.4,delay:.2+i*.08,ease}} className="group overflow-hidden rounded-xl ring-1 ring-line">
              <div className="overflow-hidden"><img src={p.src} alt={p.title} className="h-36 w-full object-cover transition duration-500 group-hover:scale-105"/></div>
              <figcaption className="p-3 text-[12.5px]"><b className="block font-medium">{p.title}</b><span className="text-mute">{p.by} · {p.licence}</span></figcaption>
            </motion.figure>
          ))}
        </div>
      </Card>
    </div>
  );
}

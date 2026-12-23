import { useEffect, useState } from 'react';
import { api } from './api.ts';
import type { City, DoorProgress, DoorRequest, DoorView, MemoryState, Preferences } from './api.ts';
import type { Message } from './ask.tsx';
import { clearOwner, clearSaved, loadConsent, loadOwner, loadSaved, storeConsent, storeOwner, storeSaved } from './saved.ts';

// Door to door around the bus the traveller booked: state and server calls. The pages that show
// it are in night.tsx. Every time and amount shown is the traveller's own entry (the booked bus)
// or a server search result formatted by core.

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
export const bufferOf = (f:{reportMinutes:string;alightMinutes:string}) =>
  (Object.keys(buffers) as (keyof typeof buffers)[]).find(k => buffers[k].reportMinutes === f.reportMinutes && buffers[k].alightMinutes === f.alightMinutes) ?? null;

// ───────── State shared by the hero form, the results and the ask dock.
export function useDoor() {
  const [cities,setCities] = useState<City[]|null>(null);
  const [origin,setOrigin] = useState(''), [dest,setDest] = useState('');
  const [f,setF] = useState({home:'Panjagutta',board:'Mahatma Gandhi Bus Station',date:'',departTime:'17:30',reportMinutes:'30',
    drop:'Kempegowda Bus Station(Majestic/KBS)',arriveTime:'04:37',arriveNextDay:true,destination:'Muneshwara Devasthana',alightMinutes:'10',
    busLabel:'8207',busFare:'970',walk:'standard' as 'standard'|'slower'});
  const [memory,setMemory] = useState<MemoryState|null>(null);
  const [memorySource,setMemorySource] = useState<'local'|'hindsight'|'off'|null>(null);
  const [view,setView] = useState<DoorView|null>(null);
  const [late,setLate] = useState(0);
  const [busy,setBusy] = useState(false);
  // Hindsight writes take about half a minute on the free host (decision 0034): say so while they run.
  const [saving,setSaving] = useState(false);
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
      setMemorySource(r.memory);
      if (r.memory === 'off') setMemory({source:'off',consent:false,used:false,note:'No memory used',preferences:{}});
    }).catch(() => { if (kept) setSaved({plannedAt:kept.plannedAt,offline:true}); else setCities([]); });
    // Memory, only if the traveller switched it on earlier: recalled labels preselect options.
    const owner = loadOwner();
    // A restarted server may have lost the consent record; the device re-sends the traveller's own earlier choice.
    if (owner) (loadConsent() ? api.memoryConsent(owner,true) : api.memory(owner))
      .then(m => { setMemory(m); apply(m.preferences); }).catch(() => setMemory(null));
  },[]);
  function apply(p:Preferences) {
    setF(x => ({...x,...(p.walking_speed ? {walk:p.walking_speed} : {}),...(p.transfer_buffer ? buffers[p.transfer_buffer] : {})}));
  }
  async function remember(on:boolean) {
    setSaving(true);
    try {
      let owner = loadOwner();
      if (!on) { storeConsent(false); if (owner) setMemory(await api.memoryConsent(owner,false)); return; }
      if (!owner) { owner = (await api.memoryOwner()).owner; storeOwner(owner); }
      await api.memoryConsent(owner,true); storeConsent(true);
      await api.memorySet(owner,'walking_speed',f.walk);
      const b = bufferOf(f);
      setMemory(b ? await api.memorySet(owner,'transfer_buffer',b) : await api.memory(owner));
    } catch { setMemory(m => m ? {...m,used:false,note:'No memory used'} : null); }
    finally { setSaving(false); }
  }
  async function choose(key:keyof Preferences, value:'standard'|'extra'|'slower') {
    if (key === 'walking_speed') setF(x => ({...x,walk:value as 'standard'|'slower'}));
    else setF(x => ({...x,...buffers[value as keyof typeof buffers]}));
    const owner = loadOwner();
    if (owner && memory?.consent) {
      setSaving(true);
      try { setMemory(await api.memorySet(owner,key,value)); } catch { /* the choice still applies to this plan */ }
      finally { setSaving(false); }
    }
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
  return {cities,origin,dest,f,set,view,late,busy,error,saved,messages,plan,ask,forget,memory,memorySource,saving,remember,choose,forgetMemory,live,locate};
}
export type Door = ReturnType<typeof useDoor>;

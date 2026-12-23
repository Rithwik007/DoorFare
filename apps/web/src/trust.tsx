import { motion } from 'motion/react';
import type { CanvasView } from './api.ts';
import { Alert, Check, Question, Shield } from './icons.tsx';

// Plain-language checklist instead of a 0-100 score (VALIDATION.md #7).
const words:Record<string,string> = {
  transfer_holds:'Connections hold on the timetable', transfer_missed:'A connection is missed',
  time_supported:'Times come from a timetable', disagreement_conservative_bound:'Arrival sources disagree, the later time is used',
  cutoff_unknown:'Bus station reporting time unknown', cutoff_met:'Reporting time met', cutoff_missed:'Reporting time missed',
  no_locks:'Nothing marked booked yet', lock_preserved:'Booked legs stay fixed', lock_changed:'A booked leg would change',
  acknowledged_unknown:'Unknown acknowledged', missing_continuation:'No later bus if missed'
};

export function Checks({view}:{view:CanvasView}) {
  const f = view.feasibility;
  const seen = new Set<string>();
  const checks = (f?.checks ?? []).filter(c => { const k = c.reason; if (seen.has(k)) return false; seen.add(k); return true; });
  return (
    <section className="glass p-6 sm:p-8" aria-labelledby="checks-title">
      <h2 id="checks-title" className="text-[17px] font-semibold tracking-tight">What we checked</h2>
      <ul className="mt-4 space-y-2.5">
        {checks.map((c,i) => (
          <motion.li key={c.reason} initial={{opacity:0,y:6}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{delay:i*.05}}
            className="flex items-start gap-2.5 text-[15px]">
            <span className={'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[12px] ' +
              (c.status === 'pass' ? 'bg-ok/15 text-ok' : c.status === 'fail' ? 'bg-bad/15 text-bad' : 'bg-warn/15 text-warn')}>
              {c.status === 'pass' ? <Check title="checked"/> : c.status === 'fail' ? <Alert title="problem"/> : <Question title="unknown"/>}
            </span>
            <span>{words[c.reason] ?? c.reason.replaceAll('_',' ')}</span>
          </motion.li>
        ))}
      </ul>
      <div className="perforation my-5"/>
      <p className="text-sm text-mute"><span className="text-ink">We can't confirm:</span> {view.unknowns.join(', ')}.</p>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-faint"><Shield className="text-ok"/>Every time and fare here comes from a checked calculation, never from the AI.</p>
    </section>
  );
}

export function Fare({view}:{view:CanvasView}) {
  const priced = view.legs.filter(l => l.mode !== 'walk');
  const names = {metro:'Metro', intercity_bus:'Overnight bus', local_bus:'City bus', walk:'Walk', personal_lift:'Lift'} as const;
  return (
    <section className="glass p-6 sm:p-8" aria-labelledby="fare-title">
      <div className="flex items-baseline justify-between">
        <h2 id="fare-title" className="text-[17px] font-semibold tracking-tight">Fare</h2>
        <p className="num text-[30px] text-dawn">{view.fare.total ?? 'Unknown'}</p>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {priced.map(l => (
          <li key={l.key} className="flex justify-between gap-3">
            <span className="text-mute">{names[l.mode]}{l.service ? ' · '+l.service : ''}</span>
            <span>{l.fare?.text ?? 'Unknown'}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-faint">Indicative, from published and observed fares. The price at checkout is unknown. Walking is free.</p>
    </section>
  );
}

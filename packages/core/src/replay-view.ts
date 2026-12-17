import { clockText, comparePlans, explainBackup, explainConnection, explainSources,
  fareEquation, fareLine, sourceName } from './explain.ts';
import type { Plan } from './explain.ts';
import { plan } from './planner.ts';
import { ok } from './result.ts';
import type { Sample } from './sample.ts';
import { durationText } from './seconds.ts';
import type { ServiceInstant } from './time.ts';

type Sourced = Readonly<{basis:string;source:string}>;
function tag(item: Sourced) {
  return item.basis+' · '+(sourceName(item.source) ?? 'unknown source');
}
function note(text: string, ...labels: string[]) {
  return text+'  ['+[...new Set(labels)].join(', ')+' · age unknown]';
}

function row(view: Plan) {
  const {arrival,ready,earliest,primary,backup} = view;
  const time = (t: {value:ServiceInstant}|undefined|null) => t ? clockText(t.value) : null;
  return Object.freeze({
    arrival:time(arrival.planning),ready:time(ready),earliestDeparture:time(earliest?.departure),
    recommendedService:primary?.route ?? null,departure:time(primary?.departure),
    estimatedGateArrival:time(primary?.gate),backupService:backup?.route ?? null,backupDeparture:time(backup?.departure),
    arrivalBasis:arrival.planning?.evidence.basis ?? 'missing',
    arrivalSource:arrival.planning ? sourceName(arrival.planning.evidence.source) : null
  });
}

function journey(sample: Sample, view: Plan) {
  const {first,intercityDeparture,arrival,primary,transferWalk,allowance,finalWalk} = view;
  const day = (d: string) => d.slice(-2)+' Dec '+d.slice(0,4);
  const start = (t: ServiceInstant) => clockText(t,sample.day);
  const walk = (s: typeof transferWalk) => durationText(s.value);
  const onward = 'scheduled · onward timetable reference';
  const terminal = 'Kempegowda';
  const lines = [
    day(sample.day)+' · Hyderabad',
    note('Leave from the street outside Next Galleria Mall, Punjagutta, by '+start(first.leaveBy.value)+'.',
      tag(first.leaveBy.evidence)),
    note('Walk '+walk(first.streetWalk)+' to PUN1 and allow '+walk(first.entry)+' to enter the station.',
      tag(first.streetWalk.evidence),tag(first.entry.evidence)),
    note('There are '+(first.slack ? walk(first.slack) : 'unknown seconds')+' to spare.'
      +(first.zeroSlack ? ' Leaving one second later misses this metro.' : ''),tag(first.leaveBy.evidence)),
    note('Metro from PUN1 at '+start(first.metroDeparture.value)+' to MGB1 at '+start(first.metroArrival.value)+'.',
      tag(first.metroDeparture.evidence)),
    note('Walk '+walk(first.postWalk)+' to MGBS Arm A. Reach the terminal at '+start(first.terminal.value)
      +'. Reporting cut-off unknown.',tag(first.terminal.evidence)),
    note('Service '+intercityDeparture.evidence.source.split('_').at(-1)+' leaves MGBS at '
      +start(intercityDeparture.value)+'.',tag(intercityDeparture.evidence)),
    '',day(sample.dropDay)+' · '+terminal+', Bengaluru'
  ];
  for (const t of [arrival.listing,arrival.timetable]) {
    if (t) lines.push(note('Arrival at '+terminal+' at '+clockText(t.value)+'.',tag(t.evidence)));
  }
  const labels = [arrival.listing,arrival.timetable,arrival.planning].flatMap(t => t ? [tag(t.evidence)] : []);
  lines.push(note(explainSources(view),...labels));
  lines.push(note('Allow '+walk(allowance)+' in total, including '+walk(transferWalk)+' to walk between stops.',
    tag(allowance.evidence),tag(transferWalk.evidence)));
  const planning = arrival.planning ? tag(arrival.planning.evidence) : 'missing · arrival time';
  lines.push(note(explainConnection(sample,view),planning,tag(allowance.evidence),onward));
  if (primary) {
    lines.push(note(primary.route+' leaves Kempegowda at '+clockText(primary.departure.value)
      +' and reaches Muneshwara Devasthana at '+clockText(primary.stop.value)+'.',tag(primary.departure.evidence)));
    lines.push(note('Walk '+walk(finalWalk)+' to CHRIST Central Campus Gate 1. Estimated arrival '
      +clockText(primary.gate.value)+'.',tag(finalWalk.evidence)));
    const backup = explainBackup(view);
    if (backup) lines.push(view.backup ? note(backup,onward,tag(finalWalk.evidence)) : backup);
  }
  return Object.freeze(lines);
}

function fares(view: Plan) {
  const components = [view.metroFare,view.intercityFare,...view.primary ? [view.primary.fare] : []];
  const lines = components.map(({component:c}) => note(c.name+' — '+fareLine(c.amount),tag(c)));
  if (view.primary) {
    lines.push(note(fareEquation(view.primary.total),'published and observed · metro, operator listing and onward references'));
  } else lines.push('No onward recommendation. The full fare is unknown.');
  lines.push('No checkout total is known.');
  return Object.freeze(lines);
}

// One public projection for the CLI, the future disconnected page and JSON consumers.
export function replayView(sample: Sample, edit: unknown = null) {
  const original = plan(sample);
  if (!original.ok) return original;
  const base = original.value;
  const listing = base.arrival.listing;
  const alternative = plan(sample,edit ?? (listing ? clockText(listing.value) : null));
  if (!alternative.ok) return alternative;
  const other = alternative.value, selected = edit === null ? base : other;
  const difference = comparePlans(base,other);
  const comparison = difference ? note(difference,'scheduled · static and onward timetables',
    'estimated · your what-if edit and final walk') : null;
  const amount = selected.primary?.total.amount;
  return ok(Object.freeze({
    label:selected.label,unknown:Object.freeze(selected.unverified.map(x => x.replaceAll('_',' ').replace('cutoff','cut-off'))),
    status:selected.status,rows:Object.freeze([row(base),row(other)]),comparison,
    arrivalDay:sample.dropDay,selected:edit === null ? 'default' as const : 'scenario' as const,
    journey:journey(sample,selected),fares:fares(selected),
    indicativePaise:amount?.kind === 'exact' ? amount.paise : null
  }));
}

export type ReplayView = Extract<ReturnType<typeof replayView>,{ok:true}>['value'];

export function renderReplay(report: ReplayView): string {
  const table = report.rows.map(r => {
    const cells = [r.arrival,r.ready,r.earliestDeparture,
      r.recommendedService ? r.recommendedService+' at '+r.departure : null,r.estimatedGateArrival,
      r.backupService ? r.backupService+' at '+r.backupDeparture : null];
    return note(cells.map(c => c ?? '—').join(' | '),r.arrivalBasis+' · '+r.arrivalSource,
      'estimated · allowance and walk','scheduled · onward timetable');
  });
  return [
    report.label,'Unknown — '+report.unknown.join(', ')+'.','',
    'Kempegowda to Gate 1 · '+report.arrivalDay.slice(-2)+' Dec · local times',
    'Arrival | Ready | Earliest feasible departure | Recommended service | Estimated gate arrival | Backup departure',
    ...table,...report.comparison ? [report.comparison] : [],
    '',report.selected === 'default' ? 'Default journey' : 'Your what-if journey',...report.journey,
    '','Indicative fares for one adult',...report.fares
  ].join('\n');
}

import { formatAmount } from './money.ts';
import type { Amount } from './money.ts';
import type { plan } from './planner.ts';
import type { Sample } from './sample.ts';
import { onwardDay } from './sample-contract.ts';
import { durationText, minus } from './seconds.ts';
import { align, compareInstants, renderService } from './time.ts';
import type { ServiceInstant } from './time.ts';
import type { Total } from './totals.ts';

export type Plan = Extract<ReturnType<typeof plan>,{ok:true}>['value'];
const sources: Readonly<Record<string,string>> = Object.freeze({
  'sample:metro_trip':'metro timetable reference',
  'sample:listing_8207':'operator listing',
  'sample:static_8207':'static timetable',
  'sample:transfer':'transfer allowance',
  'sample:walk_start':'street walk estimate',
  'sample:walk_metro':'terminal walk estimate',
  'sample:walk_transfer':'transfer walk estimate',
  'sample:walk_end':'final walk estimate',
  'policy:comparison':'schedule comparison',
  'policy:feeder':'metro connection calculation',
  'policy:transfer_margin':'transfer calculation',
  'scenario:edit':'your what-if edit'
});

export function sourceName(key: string): string|null {
  if (/^sample:onward_[0-9]{2}$/.test(key)) return 'onward timetable reference';
  return Object.hasOwn(sources,key) ? sources[key] ?? null : null;
}

export function clockText(t: ServiceInstant, day: string = onwardDay, full = false) {
  const local = renderService(t);
  if (!local.ok) return 'unknown';
  const {hour,minute,second} = local.value;
  const parts = full || second ? [hour,minute,second] : [hour,minute];
  const clock = parts.map(n => String(n).padStart(2,'0')).join(':');
  return local.value.day === day ? clock : clock + ' next day';
}

export function explainSources(view: Plan): string {
  const {planning,listing,timetable,mode,disagreement} = view.arrival;
  const edit = mode === 'scenario' && planning ? 'You entered '+clockText(planning.value)+' as your arrival. ' : '';
  if (!listing && !timetable) return edit+'No approved arrival time is available at Kempegowda.';
  if (listing && timetable && disagreement) {
    const a = clockText(listing.value), b = clockText(timetable.value);
    if (edit) return edit+'The recorded times ('+a+' listing, '+b+' timetable) are unchanged.';
    return 'The operator listing shows '+a+' at Kempegowda; the static timetable shows '+b
      +'. They differ by '+durationText(disagreement.difference.value)+', so planning uses the later time, '
      +clockText(disagreement.later.value)+'.';
  }
  const only = listing ?? timetable;
  if (!only) return edit;
  const source = sourceName(only.evidence.source);
  return edit+'Only the '+source+' is available. '+(edit ? 'Its recorded time remains ' : 'Planning uses ')
    +clockText(only.value)+'.';
}

// Rejections are sorted by alias. Choose the last missed departure on the aligned time axis.
function lastMiss(sample: Sample, view: Plan) {
  const missed = view.rejections.flatMap(r => {
    if (r.reason !== 'too_early') return [];
    const row = sample.onward.find(o => o.identity.reference === r.alias);
    return row ? [{departure:row.departure,short:r.shortBy.value}] : [];
  });
  return missed.sort((a,b) => compareInstants(b.departure,a.departure))[0];
}

export function explainConnection(sample: Sample, view: Plan): string {
  const {arrival,ready,primary,earliest,blocking} = view;
  if (!arrival.planning || !ready) return 'Without an arrival time, the onward connection is unknown.';
  const miss = lastMiss(sample,view);
  const when = clockText(ready.value);
  if (!primary) {
    const cause = blocking?.latest && miss
      ? 'You would be ready at '+when+'; the latest retained departure is '+clockText(blocking.latest.value,sample.dropDay,true)
        +', '+(miss.short.toJSON() === '1' ? '1 second' : durationText(miss.short))+' too early.'
      : 'The calendar is unverified for this connection.';
    return view.outcome+'. '+cause+' This does not mean services have ended.';
  }
  const gap = miss && Number(miss.short.toJSON()) <= 60 ? durationText(miss.short)+' ' : '';
  const why = miss ? 'the '+clockText(miss.departure)+' bus is '+gap+'too early and ' : '';
  const main = 'Arriving at '+clockText(arrival.planning.value)+' leaves you ready at '+when+', so '
    +why+'the '+clockText(primary.departure.value)+' bus gets you to the gate soonest.';
  if (!earliest || earliest.alias === primary.alias) return main;
  const first = ' The '+clockText(earliest.departure.value)+' bus leaves first';
  if (compareInstants(earliest.gate.value,primary.gate.value) === 0)
    return main+first+' and reaches the gate at the same time.';
  return main+first+' but reaches the gate at '+clockText(earliest.gate.value)
    +' instead of '+clockText(primary.gate.value)+'.';
}

export function comparePlans(base: Plan, next: Plan): string|null {
  const a = base.arrival.planning, b = next.arrival.planning;
  if (!a || !b || !base.primary || !next.primary) return null;
  const oldGate = base.primary.gate.value, gate = next.primary.gate.value;
  const order = compareInstants(gate,oldGate);
  if (!order) return 'Both arrivals lead to the same estimated Gate 1 time of '+clockText(gate)+'.';
  const earlier = order < 0;
  const axis = align(oldGate,gate);
  const gap = earlier ? minus(axis.left,axis.right) : minus(axis.right,axis.left);
  if (!gap.ok) return null;
  const bus = earlier ? next.primary : base.primary;
  const missed = (earlier ? base : next).rejections.some(r => r.alias === bus.alias && r.reason === 'too_early');
  const reason = missed ? ', because the '+clockText(bus.departure.value)+' bus '
    +(earlier ? 'becomes catchable' : 'is now too early') : '';
  return 'Compared with arriving at '+clockText(a.value)+', arriving at '+clockText(b.value)
    +' gets you to Gate 1 '+durationText(gap.value)+(earlier ? ' earlier' : ' later')
    +' ('+clockText(gate)+' instead of '+clockText(oldGate)+')'+reason+'.';
}

export function explainBackup(view: Plan) {
  const b = view.backup;
  return b ? 'If you miss it: the next best is the '+clockText(b.departure.value)+' '+b.route
    +', gate about '+clockText(b.gate.value) : view.backupOutcome;
}

function group(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g,',');
}
function paise(amount: Amount) {
  if (amount.kind === 'missing') return 'unknown';
  if (amount.kind === 'estimated') return group(String(amount.low))+'–'+group(String(amount.high));
  return group(String(amount.paise));
}
function rupees(amount: Amount) {
  return formatAmount(amount).replace(/\d+/g,group);
}

export function fareLine(amount: Amount) {
  return amount.kind === 'missing' ? 'unknown' : paise(amount)+' paise ('+rupees(amount)+')';
}

export function fareEquation(total: Total) {
  if (total.kind === 'missing') return 'Fare unknown. No subtotal is available.';
  return total.components.map(c => paise(c.amount)).join(' + ')+' = '
    +(total.kind === 'subtotal' ? 'subtotal ' : '')+paise(total.amount)+' paise ('+rupees(total.amount)+' indicative)';
}

export function arrivalError(code: string) {
  const message = code === 'hour_range' ? 'Use an hour from 00 to 23.'
    : code === 'minute_range' ? 'Use minutes from 00 to 59.'
    : code === 'second_range' ? 'Use seconds from 00 to 59.'
    : 'Enter an arrival as HH:MM or HH:MM:SS.';
  return message+' The last valid result is kept.';
}

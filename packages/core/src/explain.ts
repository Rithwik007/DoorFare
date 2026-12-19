import { formatAmount } from './money.ts';
import type { Amount } from './money.ts';
import type { Candidate, plan } from './planner.ts';
import { reading } from './readings.ts';
import type { Sample } from './sample.ts';
import { onwardDay } from './sample-contract.ts';
import { durationText } from './seconds.ts';
import { compareInstants, elapsedSeconds, renderService } from './time.ts';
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

// Keep pinned references in the core. The public replay projects only the rendered sentences.
function trip(option: Candidate) {
  const {alias:tripRef,route,departure,gate} = option;
  return Object.freeze({tripRef,route,departure,gate});
}

// Rejections are sorted by alias. Choose the last missed departure on the aligned time axis.
function lastMiss(sample: Sample, view: Plan) {
  const missed = view.rejections.flatMap(r => {
    if (r.reason !== 'too_early') return [];
    const row = sample.onward.find(o => o.identity.reference === r.alias);
    return row ? [Object.freeze({
      tripRef:r.alias,departure:reading(row.departure,r.alias,'scheduled'),shortBy:r.shortBy
    })] : [];
  });
  return missed.sort((a,b) => compareInstants(b.departure.value,a.departure.value))[0] ?? null;
}

function connectionFacts(sample: Sample, view: Plan) {
  const {arrival,ready,allowance,primary,earliest} = view;
  return Object.freeze({
    arrival:arrival.planning,ready,allowance,missed:lastMiss(sample,view),
    primary:primary && ready ? Object.freeze({
      ...trip(primary),slack:elapsedSeconds(ready.value,primary.departure.value)
    }) : null,
    earliest:earliest && trip(earliest)
  });
}

function comparisonFacts(base: Plan, next: Plan) {
  const before = base.arrival.planning, after = next.arrival.planning;
  if (!before || !after || !base.primary || !next.primary) return null;
  const from = trip(base.primary), to = trip(next.primary);
  const earlier = compareInstants(to.gate.value,from.gate.value) < 0;
  const [first,last] = earlier ? [to,from] : [from,to];
  const difference = elapsedSeconds(first.gate.value,last.gate.value);
  if (!difference) return null;
  const missed = (earlier ? base : next).rejections.some(r => r.alias === first.tripRef && r.reason === 'too_early');
  return Object.freeze({before,after,from,to,difference,earlier,missed});
}

type SourceCode = 'source_disagreement_later_wins'|'single_source'|'arrival_unavailable'|'scenario_arrival';
type ConnectionCode = 'connection_unknown'|'no_feasible_option'|'bus_too_early'
  |'earliest_feasible_chosen'|'later_departure_chosen';
type ConnectionFacts = ReturnType<typeof connectionFacts>;
type ComparisonFacts = NonNullable<ReturnType<typeof comparisonFacts>>;
type FareFacts = Pick<Total,'kind'|'components'|'amount'|'basis'>;
type Reason<C extends string,F> = Readonly<{code:C;facts:Readonly<F>}>;
export type ExplanationInput =
  | Reason<SourceCode,Plan['arrival']>
  | Reason<ConnectionCode,ConnectionFacts>
  | Reason<'gate_comparison',ComparisonFacts>
  | Reason<'backup_available',{backup:ReturnType<typeof trip>}>
  | Reason<'no_backup',{backup:null}>
  | Reason<'fare_summary',FareFacts>
  | Reason<'invalid_arrival',{error:string}>;
export type ReasonCode = ExplanationInput['code'];
export type Explanation = ExplanationInput & Readonly<{text:string}>;

function sentence<const T extends ExplanationInput>(input: T) {
  return Object.freeze<T & {text:string}>({...input,text:renderExplanation(input)});
}

function sourcesFor({arrival:facts}: Plan) {
  const code: SourceCode = facts.mode === 'scenario' ? 'scenario_arrival'
    : facts.mode === 'comparison' ? 'source_disagreement_later_wins'
    : facts.mode === 'single_source' ? 'single_source' : 'arrival_unavailable';
  return sentence({code,facts});
}

function connectionFor(sample: Sample, view: Plan) {
  const facts = connectionFacts(sample,view);
  const code: ConnectionCode = !facts.ready ? 'connection_unknown'
    : !facts.primary ? 'no_feasible_option'
    : facts.earliest && facts.earliest.tripRef !== facts.primary.tripRef ? 'later_departure_chosen'
    : facts.missed ? 'bus_too_early' : 'earliest_feasible_chosen';
  return sentence({code,facts});
}

function backupFor(view: Plan) {
  if (view.backup) return sentence({code:'backup_available',facts:Object.freeze({backup:trip(view.backup)})});
  return view.primary ? sentence({code:'no_backup',facts:Object.freeze({backup:null})}) : null;
}

function comparisonFor(base: Plan, next: Plan) {
  const facts = comparisonFacts(base,next);
  return facts && sentence({code:'gate_comparison',facts});
}

function fareFor({kind,components,amount,basis}: Total) {
  // Total.toJSON intentionally omits the derived amount. The explanation includes it.
  return sentence({code:'fare_summary',facts:Object.freeze({kind,components,amount,basis})});
}

export function explainArrivalError(error: string) {
  return sentence({code:'invalid_arrival',facts:Object.freeze({error})});
}

export function explainPlan(sample: Sample, view: Plan, baseline?: Plan) {
  return Object.freeze({
    sources:sourcesFor(view),connection:connectionFor(sample,view),backup:backupFor(view),
    comparison:baseline ? comparisonFor(baseline,view) : null,
    fare:view.primary && fareFor(view.primary.total)
  });
}

function sourceText(facts: Plan['arrival']): string {
  const {planning,listing,timetable,mode,disagreement} = facts;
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

function connectionText({arrival,ready,primary,earliest,missed}: ConnectionFacts) {
  if (!arrival || !ready) return 'Without an arrival time, the onward connection is unknown.';
  const when = clockText(ready.value);
  const short = missed?.shortBy.value;
  if (!primary) {
    const cause = missed && short
      ? 'You would be ready at '+when+'; the latest retained departure is '+clockText(missed.departure.value,onwardDay,true)
        +', '+(short.toJSON() === '1' ? '1 second' : durationText(short))+' too early.'
      : 'The calendar is unverified for this connection.';
    return 'No feasible onward bus in this sample. '+cause+' This does not mean services have ended.';
  }
  const gap = short && Number(short.toJSON()) <= 60 ? durationText(short)+' ' : '';
  const why = missed ? 'the '+clockText(missed.departure.value)+' bus is '+gap+'too early and ' : '';
  const main = 'Arriving at '+clockText(arrival.value)+' leaves you ready at '+when+', so '
    +why+'the '+clockText(primary.departure.value)+' bus gets you to the gate soonest.';
  if (!earliest || earliest.tripRef === primary.tripRef) return main;
  const first = ' The '+clockText(earliest.departure.value)+' bus leaves first';
  if (compareInstants(earliest.gate.value,primary.gate.value) === 0)
    return main+first+' and reaches the gate at the same time.';
  return main+first+' but reaches the gate at '+clockText(earliest.gate.value)
    +' instead of '+clockText(primary.gate.value)+'.';
}

function comparisonText({before,after,from,to,difference,earlier,missed}: ComparisonFacts) {
  if (difference.toJSON() === '0')
    return 'Both arrivals lead to the same estimated Gate 1 time of '+clockText(to.gate.value)+'.';
  const bus = earlier ? to : from;
  const reason = missed ? ', because the '+clockText(bus.departure.value)+' bus '
    +(earlier ? 'becomes catchable' : 'is now too early') : '';
  return 'Compared with arriving at '+clockText(before.value)+', arriving at '+clockText(after.value)
    +' gets you to Gate 1 '+durationText(difference)+(earlier ? ' earlier' : ' later')
    +' ('+clockText(to.gate.value)+' instead of '+clockText(from.gate.value)+')'+reason+'.';
}

export function renderExplanation(input: ExplanationInput): string {
  switch (input.code) {
    case 'source_disagreement_later_wins':
    case 'scenario_arrival':
    case 'arrival_unavailable':
    case 'single_source': return sourceText(input.facts);
    case 'connection_unknown':
    case 'no_feasible_option':
    case 'bus_too_early':
    case 'earliest_feasible_chosen':
    case 'later_departure_chosen': return connectionText(input.facts);
    case 'gate_comparison': return comparisonText(input.facts);
    case 'backup_available': {
      const b = input.facts.backup;
      return 'If you miss it: the next best is the '+clockText(b.departure.value)+' '+b.route
        +', gate about '+clockText(b.gate.value);
    }
    case 'no_backup': return 'No backup in this sample';
    case 'fare_summary': return fareText(input.facts);
    case 'invalid_arrival': return errorText(input.facts.error);
  }
}

// Existing consumers use only the text. Never spread private facts into the replay.
export function explainSources(view: Plan) { return sourcesFor(view).text; }
export function explainConnection(sample: Sample, view: Plan) { return connectionFor(sample,view).text; }
export function comparePlans(base: Plan, next: Plan) { return comparisonFor(base,next)?.text ?? null; }
export function explainBackup(view: Plan) { return backupFor(view)?.text ?? null; }
export function fareEquation(total: Total) { return fareFor(total).text; }
export function arrivalError(code: string) { return explainArrivalError(code).text; }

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

function fareText(total: FareFacts) {
  if (total.kind === 'missing') return 'Fare unknown. No subtotal is available.';
  return total.components.map(c => paise(c.amount)).join(' + ')+' = '
    +(total.kind === 'subtotal' ? 'subtotal ' : '')+paise(total.amount)+' paise ('+rupees(total.amount)+' indicative)';
}

function errorText(code: string) {
  const message = code === 'hour_range' ? 'Use an hour from 00 to 23.'
    : code === 'minute_range' ? 'Use minutes from 00 to 59.'
    : code === 'second_range' ? 'Use seconds from 00 to 59.'
    : 'Enter an arrival as HH:MM or HH:MM:SS.';
  return message+' The last valid result is kept.';
}

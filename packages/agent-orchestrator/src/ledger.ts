import { clockText, durationText, formatAmount, formatElapsed, parseAmount, parseSeconds, parseService,
  renderService, replayView } from '@doorfare/core';
import type { Amount, Seconds, ServiceInstant } from '@doorfare/core';
import { revision } from './context.ts';
import type { ToolContext } from './context.ts';
import { freeze } from './inputs.ts';
import type { ToolName } from './inputs.ts';
import type { ToolResult } from './index.ts';

type Success = { [N in ToolName]: Extract<ToolResult<N>,{ok:true}> }[ToolName];
type Origin = 'recorded'|'scenario'|'adjusted';
type Item =
  | {kind:'instant';value:ServiceInstant}
  | {kind:'duration';value:Seconds}
  | {kind:'paise';value:Amount}
  | {kind:'count'|'score';value:number}
  | {kind:'display_name'|'verdict'|'reason';value:string};
export type Fact = Readonly<Item & {
  id:string; field:string; label:string; rendered:string; alias:string|null;
  tool:ToolName; call:number; turn:number; provenance:Origin;
  planHandle:string; revision:number; stale:boolean;
}>;
type Alias = Readonly<{alias:string;value:string}>;
type Call = Readonly<{turn:number;call:number;result:Success}>;
type State = Readonly<{
  scope:string; revision:number; planHandle:string; turn:number; fallback:string; fallbackLabel:'recorded'|'what-if';
  facts:readonly Fact[]; calls:readonly Call[]; aliases:readonly Alias[];
}>;

// Bind the object to the issued, frozen instance. A JSON copy is never a ledger.
class Proof {
  #source:Ledger;
  #contains:ToolContext['containsHostKey'];
  private constructor(source:State,ctx:ToolContext) {
    this.#source=Object.assign(source,{proof:this});
    this.#contains=ctx.containsHostKey;
  }
  static bind(source:State,ctx:ToolContext) {
    return freeze(new Proof(source,ctx).#source);
  }
  privateText(text:string) { return this.#contains(text); }
  static source(v:unknown) {
    return v && typeof v==='object' && #source in v ? v.#source : undefined;
  }
}
export type Ledger = State & {readonly proof:Proof};
export function original(v:unknown) {
  return v && typeof v==='object' && 'proof' in v ? Proof.source(v.proof) : undefined;
}

export function makeAlias(kind:'option'|'leg'|'transfer',index:number) {
  if (!Number.isSafeInteger(index) || index<0) throw new RangeError('alias_index');
  let suffix='';
  do {
    suffix=String.fromCharCode(97+index%26)+suffix;
    index=Math.floor(index/26)-1;
  } while(index>=0);
  return kind+'_'+suffix;
}
export function resolveAlias(l:Ledger,key:string) {
  return original(l)===l ? l.aliases.find(a=>a.alias===key)?.value : undefined;
}

// Each entry is a path relative to data. Indexed paths expand only over the
// indicated, schema-checked array. Every other reviewed path is local only.
const preview = {
  'preview.screening.score':'draft feasibility score',
  'preview.screening.verdict':'draft feasibility verdict',
  'preview.lockedAfter.length':'proposed lock count'
};
const endpoints = {
  'legs[0].from':'starting place','legs[last].to':'final destination','legs[].mode':'travel mode'
};
export const registry = freeze({
  planJourney:{
    // 0031: the leave-home time, so a model asked "when do I leave?" has the right slot to use.
    'leaveBy.value':'leave home by','arrival.planning.value':'planning arrival','ready.value':'ready for the onward bus',
    'earliest.departure.value':'earliest feasible departure','primary.route':'recommended service',
    'primary.departure.value':'recommended departure','primary.gate.value':'estimated gate arrival',
    'backup.route':'backup service','backup.departure.value':'backup departure',
    'fare.indicativeTotalPaise':'indicative fare, checkout unknown'
  },
  explain:{
    'connection.facts.allowance.value':'transfer allowance',
    'connection.facts.primary.slack':'time to spare',
    'connection.facts.missed.shortBy.value':'missed departure shortfall',
    'sources.facts.disagreement.difference.value':'recorded arrival disagreement'
  },
  checkFeasibility:{score:'feasibility score',verdict:'feasibility verdict',
    'counts.run':'checks run','counts.passed':'checks passed','counts.failed':'checks failed','counts.unknown':'unknown checks'},
  simulateDelays:{'[].original.firstBreakSeconds':'first breaking delay',
    '[].adjusted.firstBreakSeconds':'adjusted first breaking delay'},
  listAlternatives:{'best.route':'best continuation','best.departure':'continuation departure',
    'best.gateArrival':'estimated continuation gate arrival','allowanceSeconds':'onward allowance',
    'alternatives.length':'other eligible departures'},
  readItinerary:{...endpoints,'lockedLegIds.length':'existing lock count'},
  createJourney:{...endpoints,...preview},lockLeg:preview
} satisfies Record<ToolName,Record<string,string>>);

type Place = 'origin'|'destination';
type Group = Place|'leg'|'option'|'transfer';
type Legs = NonNullable<Extract<Success,{tool:'readItinerary'}>['data']['journey']>['legs'];
type Options = Readonly<{conditions?:boolean}>;
function collect(state:State, ctx:ToolContext, result:Success, options:Options):State {
  const {planHandle,turn}=state;
  const rev=revision(ctx);
  const call=state.calls.length+1;
  const entry=ctx.plans.find(p=>p.handle===planHandle && p.revision===rev);
  if (!entry) throw Error('plan');
  const edited=entry.arrival!==null;
  const tool=result.tool;
  const draft=tool==='lockLeg'||tool==='createJourney';
  const origin:Origin=options.conditions?'adjusted':edited||draft?'scenario':'recorded';
  const facts:Fact[]=state.facts.map(f=>{
    const changed=f.planHandle!==planHandle || f.revision!==rev;
    const replaced=f.tool===tool || (draft && (f.tool==='lockLeg'||f.tool==='createJourney'));
    return !f.stale && (changed || replaced) ? {...f,stale:true} : f;
  });
  const aliases=[...state.aliases];
  function aliasFor(group:Group,value:string) {
    const same=aliases.find(a=>a.value===value && (a.alias===group||a.alias.startsWith(group+'_')));
    if (same) return same.alias;
    const alias=group==='origin'||group==='destination' ? group :
      makeAlias(group,aliases.filter(a=>a.alias.startsWith(group+'_')).length);
    if (aliases.some(a=>a.alias===alias)) throw Error('alias_collision');
    aliases.push({alias,value});
    return alias;
  }
  function add(field:string,label:string,item:Item,rendered:string,alias:string|null=null,provenance=origin) {
    facts.push({...item,id:'f'+(facts.length+1),field,label,rendered,alias,provenance,stale:false,
      turn,call,tool,planHandle,revision:rev});
  }
  function instant(field:string,label:string,wire:{day:string;seconds:string},clock?:string|null) {
    const parsed=parseService({day:wire.day,seconds:wire.seconds});
    if (!parsed.ok) throw Error('instant');
    const value=parsed.value;
    const local=renderService(value);
    if (!local.ok) throw Error('time');
    // Replay supplies its exact clock strings. The alternate timetable stores
    // same-day departures and gates only, so core's full elapsed text is valid.
    if (clock===undefined && local.value.dayOffset===0 && local.value.day===ctx.sample.dropDay)
      clock=formatElapsed(value.seconds);
    if (!clock) throw Error('clock');
    add(field,label,{kind:'instant',value},clock);
  }
  function duration(field:string,label:string,raw:string|null|undefined,provenance=origin) {
    if (raw==null) return;
    const parsed=parseSeconds(raw);
    if (!parsed.ok) throw Error('duration');
    add(field,label,{kind:'duration',value:parsed.value},durationText(parsed.value),null,provenance);
  }
  function name(field:string,label:string,value:string,reference:string) {
    add(field,label,{kind:'display_name',value},value,aliasFor('option',reference));
  }
  function count(field:string,label:string,value:number,kind:'count'|'score'='count') {
    add(field,label,{kind,value},String(value));
  }
  function places(legs:Legs,prefix:'journey'|'command') {
    const start=legs[0]?.from, end=legs.at(-1)?.to;
    // Reviewed local labels from core's pinned replay. Never interpret an arbitrary place key.
    if (start!==ctx.sample.places.start || end!==ctx.sample.places.gate) throw Error('endpoints');
    add(prefix+'.legs[0].from',endpoints['legs[0].from'],{kind:'display_name',value:start},
      'Next Galleria Mall, Punjagutta',aliasFor('origin',start),'recorded');
    add(prefix+'.legs['+(legs.length-1)+'].to',endpoints['legs[last].to'],{kind:'display_name',value:end},
      'CHRIST Central Campus Gate 1',aliasFor('destination',end),'recorded');
    // The mode word is part of the label so a model can name a leg alias (core-gaps item 1).
    legs.forEach((leg,i)=>add(prefix+'.legs['+i+'].mode',endpoints['legs[].mode']+' · '+leg.mode.replaceAll('_',' '),{kind:'display_name',value:leg.mode},
      leg.mode.replaceAll('_',' '),aliasFor('leg',leg.id),'recorded'));
  }

  const {tool:op,data:d}=result;
  switch(op) {
    case 'planJourney': {
      const labels=registry[op];
      const replay=replayView(ctx.sample,entry.arrival);
      const row=replay.ok && replay.value.rows[edited?1:0];
      if (!row) throw Error('replay');
      // The leave-home time is on the departure day, so its clock comes from core's formatter for that day.
      const leave=parseService({day:d.leaveBy.value.day,seconds:d.leaveBy.value.seconds});
      if (!leave.ok) throw Error('leave');
      instant('leaveBy.value',labels['leaveBy.value'],d.leaveBy.value,clockText(leave.value,ctx.sample.day));
      if (d.arrival.planning) instant('arrival.planning.value',labels['arrival.planning.value'],d.arrival.planning.value,row.arrival);
      if (d.ready) instant('ready.value',labels['ready.value'],d.ready.value,row.ready);
      if (d.earliest) instant('earliest.departure.value',labels['earliest.departure.value'],d.earliest.departure.value,row.earliestDeparture);
      if (d.primary) {
        name('primary.route',labels['primary.route'],d.primary.route,d.primary.departure.evidence.source);
        instant('primary.departure.value',labels['primary.departure.value'],d.primary.departure.value,row.departure);
        instant('primary.gate.value',labels['primary.gate.value'],d.primary.gate.value,row.estimatedGateArrival);
      }
      if (d.backup) {
        name('backup.route',labels['backup.route'],d.backup.route,d.backup.departure.evidence.source);
        instant('backup.departure.value',labels['backup.departure.value'],d.backup.departure.value,row.backupDeparture);
      }
      if (d.fare?.status==='complete' && d.fare.indicativeTotalPaise!==null) {
        const amount=parseAmount({kind:'exact',paise:d.fare.indicativeTotalPaise});
        if (!amount.ok) throw Error('amount');
        add('fare.indicativeTotalPaise',labels['fare.indicativeTotalPaise'],{kind:'paise',value:amount.value},formatAmount(amount.value));
      }
      break;
    }
    case 'explain': {
      const l=registry[op], c=d.connection.facts;
      duration('connection.facts.allowance.value',l['connection.facts.allowance.value'],c.allowance.value);
      duration('connection.facts.primary.slack',l['connection.facts.primary.slack'],c.primary?.slack);
      duration('connection.facts.missed.shortBy.value',l['connection.facts.missed.shortBy.value'],c.missed?.shortBy.value);
      duration('sources.facts.disagreement.difference.value',l['sources.facts.disagreement.difference.value'],
        d.sources.facts.disagreement?.difference.value,'recorded');
      break;
    }
    case 'checkFeasibility': {
      const l=registry[op];
      count('score',l.score,d.score,'score');
      add('verdict',l.verdict,{kind:'verdict',value:d.verdict},d.verdict);
      for(const k of ['run','passed','failed','unknown'] as const) count('counts.'+k,l[`counts.${k}`],d.counts[k]);
      break;
    }
    case 'simulateDelays': {
      d.forEach((row,i)=>{
        const subject=aliasFor('transfer',row.transferId);
        for(const key of ['original','adjusted'] as const) {
          const field=`.${key}.firstBreakSeconds` as const;
          duration('['+i+']'+field,subject+' '+registry[op][`[]${field}`],row[key]?.firstBreakSeconds,
            key==='adjusted'?'adjusted':edited?'scenario':'recorded');
        }
      });
      break;
    }
    case 'listAlternatives': {
      const l=registry[op];
      if (d.best) {
        const service=ctx.sample.onward[d.best.optionId-1];
        if (!service || service.route!==d.best.route) throw Error('option');
        name('best.route',l['best.route'],d.best.route,service.identity.reference);
        instant('best.departure',l['best.departure'],d.best.departure);
        instant('best.gateArrival',l['best.gateArrival'],d.best.gateArrival);
      }
      duration('allowanceSeconds',l.allowanceSeconds,d.allowanceSeconds);
      count('alternatives.length',l['alternatives.length'],d.alternatives.length);
      break;
    }
    case 'readItinerary':
      if (d.journey) {
        places(d.journey.legs,'journey');
        count('lockedLegIds.length',registry[op]['lockedLegIds.length'],d.lockedLegIds.length);
      }
      break;
    case 'createJourney':
    case 'lockLeg': {
      if (d.command.op==='create') places(d.command.legs,'command');
      const screen=d.preview.screening;
      count('preview.screening.score',preview['preview.screening.score'],screen.score,'score');
      add('preview.screening.verdict',preview['preview.screening.verdict'],{kind:'verdict',value:screen.verdict},screen.verdict);
      count('preview.lockedAfter.length',preview['preview.lockedAfter.length'],d.preview.lockedAfter.length);
      break;
    }
  }
  result.reasonCodes.forEach((code,i)=>add('reasonCodes['+i+']',tool+' reason',{kind:'reason',value:code},code));
  return {...state,facts,aliases,calls:[...state.calls,{turn,call,result}],
    fallback:op==='explain'?d.connection.text:state.fallback};
}

export function register(last:Ledger|null,ctx:ToolContext,turn:number,planHandle:string,toolResult:Success,
  conditions:boolean,explanation?:Extract<Success,{tool:'explain'}>):Ledger {
  const state:State={scope:ctx.scope,turn,planHandle,revision:revision(ctx),facts:last?.facts??[],
    aliases:last?.aliases??[],calls:last?.calls??[],fallback:last?.fallback??'',fallbackLabel:toolResult.tool==='planJourney' ?
      toolResult.data.arrival.mode==='scenario'?'what-if':'recorded' : last?.fallbackLabel??'recorded'};
  const next=collect(state,ctx,toolResult,{conditions});
  const complete=explanation ? collect(next,ctx,explanation,{}) : next;
  if (!complete.fallback) throw Error('missing_fallback');
  return Proof.bind(complete,ctx);
}

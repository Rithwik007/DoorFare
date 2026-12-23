import type { Payload, Provider } from './provider.ts';

// A deterministic local interpreter. It is not a language model: it maps a few
// keywords in the traveller's message to tool proposals, then writes a reply made
// only of fact slots and reviewed glue words. It sees exactly the filtered payload a
// model would see, so the host's binding, grounding and confirmation rules apply to it
// unchanged. Use it when no model is configured and in the offline demo.

type Condition =
  | {kind:'luggage';label:'carried'}
  | {kind:'weather';label:'rain'|'heat'}
  | {kind:'late_night';enabled:true};
type Step = Readonly<Record<string,unknown>>;
type Reply = (p:Payload) => string;

const slot = (p:Payload, label:string) => {
  const fact = p.facts.filter(f => f.label === label).at(-1);
  return fact ? '{{'+fact.id+'}}' : null;
};
const ending = (p:Payload, suffix:string) => {
  const fact = p.facts.filter(f => f.label.endsWith(suffix)).at(-1);
  return fact ? '{{'+fact.id+'}}' : null;
};

function summary(p:Payload) {
  const arrive = slot(p,'planning arrival'), svc = slot(p,'recommended service'),
    dep = slot(p,'recommended departure'), gate = slot(p,'estimated gate arrival');
  if (arrive && svc && dep && gate) return 'Arrive at '+arrive+', take '+svc+' at '+dep+', reach the gate at '+gate+'.';
  return arrive ? 'Arrival at '+arrive+'. No onward bus is recommended.' : 'Nothing is planned.';
}
function withBackup(p:Payload) {
  const svc = slot(p,'backup service'), dep = slot(p,'backup departure');
  return summary(p)+(svc && dep ? ' Backup: '+svc+' at '+dep+'.' : '');
}
function delays(adjusted:boolean):Reply {
  return p => {
    const label = adjusted ? 'adjusted first breaking delay' : 'first breaking delay';
    const pick = (alias:string) => slot(p,alias+' '+label);
    const metro = pick('transfer_a'), onward = pick('transfer_b');
    if (!metro && !onward) return summary(p);
    const parts:string[] = [];
    if (onward) parts.push('The onward bus connection breaks with a delay of '+onward+'.');
    if (metro) parts.push('The metro to bus connection breaks with a delay of '+metro+'.');
    return parts.join(' ');
  };
}
const alternatives:Reply = p => {
  const svc = slot(p,'best continuation'), dep = slot(p,'continuation departure'),
    gate = slot(p,'estimated continuation gate arrival');
  if (!svc || !dep || !gate) return withBackup(p);
  return 'Best option: '+svc+' at '+dep+', reach the gate at '+gate+'.';
};
const missed:Reply = p => {
  const svc = slot(p,'backup service'), dep = slot(p,'backup departure');
  return svc && dep ? 'If you miss it, the backup is '+svc+' at '+dep+'.' : summary(p);
};
const feasibility:Reply = p => {
  const score = slot(p,'feasibility score'), verdict = slot(p,'feasibility verdict'),
    passed = slot(p,'checks passed'), failed = slot(p,'checks failed'), unknown = slot(p,'unknown checks');
  if (!score || !verdict) return summary(p);
  return 'Score '+score+', '+verdict+'.'+(passed && failed && unknown
    ? ' Checks passed '+passed+', failed '+failed+', unknown '+unknown+'.' : '');
};
const slack:Reply = p => {
  const spare = slot(p,'time to spare'), allowance = slot(p,'transfer allowance'), ready = slot(p,'ready for the onward bus');
  if (!spare) return summary(p);
  return (ready ? 'Ready at '+ready+', ' : '')+spare+' to spare.'+(allowance ? ' Transfer allowance '+allowance+'.' : '');
};
const fare:Reply = p => {
  const total = slot(p,'indicative fare, checkout unknown');
  return total ? 'Indicative fare '+total+'. Total unknown.' : summary(p);
};

function conditionsIn(text:string):Condition[] {
  const found:Condition[] = [];
  if (/\b(luggage|bags?|suitcase)\b/.test(text)) found.push({kind:'luggage',label:'carried'});
  if (/\b(rain|raining|wet)\b/.test(text)) found.push({kind:'weather',label:'rain'});
  else if (/\b(heat|hot)\b/.test(text)) found.push({kind:'weather',label:'heat'});
  if (/\b(night|late night|dark)\b/.test(text)) found.push({kind:'late_night',enabled:true});
  return found;
}
function typedTime(text:string) {
  const m = /(?<![\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])/.exec(text);
  return m ? (m[1] ?? '').padStart(2,'0')+':'+m[2]+(m[3] ? ':'+m[3] : '') : null;
}
function legAlias(p:Payload, text:string) {
  const mode = /\bmetro\b/.test(text) ? 'metro' : /\b(local|city|onward|bmtc)\b/.test(text) ? 'local bus' : 'intercity bus';
  return p.facts.find(f => f.label === 'travel mode · '+mode)?.rendered ?? null;
}

// Decide once per turn from the first payload, then run the steps in order.
function decide(p:Payload):Readonly<{steps:(p:Payload)=>Step[];reply:Reply;next?:(p:Payload)=>Step|null}> {
  const text = p.message.toLowerCase();
  const conditions = conditionsIn(text);
  const extra = conditions.length ? {conditions} : {};
  const time = typedTime(text);
  const scenario = p.facts.some(f => f.label === 'planning arrival' && f.provenance === 'scenario');
  // Host tools: memory and re-planning (decision 0031).
  if (/\b(what do you (remember|know)|my preferences|remembered|in memory)\b/.test(text))
    return {steps:() => [{kind:'call',tool:'readPreferences'}],reply:summary};
  if (/\b(remember|prefer|always|usually)\b/.test(text)) {
    const walking = /\b(walk|walking|walker|pace)\b/.test(text) || /\bslow/.test(text);
    const value = /\bslow/.test(text) ? 'slower' : /\b(extra|more time|buffer|early|earlier)\b/.test(text) ? 'extra' : 'standard';
    return {steps:() => [{kind:'call',tool:'writePreference',key:walking ? 'walking_speed' : 'transfer_buffer',value}],reply:summary};
  }
  const ordinal = /\boption\s*([1-3])\b/.exec(text) ?? /\b(first|second|third)\s+(?:option|one|bus)\b/.exec(text);
  if (ordinal) {
    const option = ({first:1,second:2,third:3} as Record<string,number>)[ordinal[1] ?? ''] ?? Number(ordinal[1]);
    return {steps:() => [{kind:'call',tool:'acceptReplan',option}],reply:summary};
  }
  const lateBy = /(?<!\d)(\d{1,3})\s*(?:min|mins|minutes)\b/.exec(text);
  if (lateBy && /\b(delay|delayed|late|stuck|traffic|running)\b/.test(text) && Number(lateBy[1]) >= 1 && Number(lateBy[1]) <= 360)
    return {steps:() => [{kind:'call',tool:'replanUnlocked',delayMinutes:Number(lateBy[1])}],reply:summary};
  if (time) return {steps:() => [{kind:'call',tool:'planJourney',arrival:time}],reply:withBackup};
  if (/\b(recorded|original|reset|back|normal|undo)\b/.test(text) && scenario)
    return {steps:() => [{kind:'call',tool:'planJourney',arrival:null}],reply:summary};
  if (/\b(lock|booked|freeze|bought)\b/.test(text)) {
    // Read the itinerary first when its legs are not in view (a what-if plan retires them).
    let read = false, asked = false;
    return {steps:() => [],next:q => {
      if (asked) return null;
      const leg = legAlias(q,text);
      if (leg) { asked = true; return {kind:'call',tool:'lockLeg',leg}; }
      if (!read) { read = true; return {kind:'call',tool:'readItinerary'}; }
      asked = true;
      return q.facts.some(f => f.label.startsWith('travel mode · ')) ? null : {kind:'call',tool:'createJourney'};
    },reply:summary};
  }
  if (/\b(save|keep|commit)\b/.test(text)) return {steps:() => [{kind:'call',tool:'createJourney'}],reply:summary};
  if (/\b(delay|delayed|late|slip|stuck|traffic)\b/.test(text))
    return {steps:() => [{kind:'call',tool:'simulateDelays',...extra}],reply:delays(conditions.length > 0)};
  if (/\b(miss|missed)\b/.test(text)) return {steps:() => [],reply:missed};
  if (/\b(alternative|alternatives|other|next|options?)\b/.test(text))
    return {steps:() => [{kind:'call',tool:'listAlternatives',...extra}],reply:alternatives};
  if (/\b(feasible|feasibility|score|risk|risky|safe|check)\b/.test(text))
    return {steps:() => [{kind:'call',tool:'checkFeasibility',...extra}],reply:feasibility};
  if (/\b(why|explain|spare|slack|buffer|transfer|tight)\b/.test(text))
    return {steps:() => [{kind:'call',tool:'explain'}],reply:slack};
  if (/\b(fare|cost|price|pay|money|rupees?)\b|₹/.test(text)) return {steps:() => [],reply:fare};
  return {steps:() => [],reply:withBackup};
}

export function localRules(): Provider {
  let plan:ReturnType<typeof decide>|null = null;
  let queue:Step[]|null = null;
  return Object.freeze({
    id:'local_rules' as const,
    propose:(payload:Payload) => {
      plan ??= decide(payload);
      queue ??= plan.steps(payload);
      const next = plan.next ? plan.next(payload) : queue.shift();
      return Promise.resolve(next ?? {kind:'reply',template:plan.reply(payload)});
    }
  });
}

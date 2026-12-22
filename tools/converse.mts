// Scripted first conversation. No network, no model: a scripted provider stands in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSample } from '../packages/core/src/index.ts';
import { confirm, decline, say, scriptedProvider, start } from '../packages/agent-orchestrator/src/index.ts';
import type { Conversation, Payload, ScriptStep } from '../packages/agent-orchestrator/src/index.ts';

const parsed = parseSample(JSON.parse(readFileSync(join(import.meta.dirname,'..','sample','doorfare-sample.json'),'utf8')));
if (!parsed.ok) throw new Error('sample');
const slot = (p:Payload, label:string) => '{{'+(p.facts.filter(f => f.label === label).at(-1)?.id ?? 'f0')+'}}';
const summary:ScriptStep = {reply:p => ({kind:'reply',template:'Arrive at '+slot(p,'planning arrival')+', take '+
  slot(p,'recommended service')+' at '+slot(p,'recommended departure')+', gate at '+slot(p,'estimated gate arrival')+'.'})};
const call = (step:object):ScriptStep => ({reply:() => step});

let conv:Conversation = start(parsed.value,{owner:'demo_owner',sessionId:'demo_session',journeyId:'journey:recorded'});
const revision = () => conv.ctx.session.journeys[0]?.revision ?? 0;
async function turn(message:string, steps:ScriptStep[]) {
  const r = await say(conv,message,scriptedProvider(steps));
  conv = r.conversation;
  console.log('\nYOU     '+message+'\nDOORFARE '+(r.turn.label === 'what-if' ? '[what-if] ' : '')+r.turn.text+'\n         stop='+r.turn.stop+' revision='+revision());
  return r.turn;
}
await turn('When do I leave?',[summary]);
await turn('What if I arrive at 04:30?',[call({kind:'call',tool:'planJourney',arrival:'04:30'}),summary]);
await turn('And at 04:30:01?',[call({kind:'call',tool:'planJourney',arrival:'04:30:01'}),summary]);
console.log('         why: '+conv.ledger.fallback);
await turn('Back to the recorded plan',[call({kind:'call',tool:'planJourney',arrival:null}),summary]);
let t = await turn('Save this journey',[call({kind:'call',tool:'createJourney'})]);
if (t.pending) { const d = decline(conv,t.pending.approval); conv = d.conversation; console.log('         traveller declines -> '+d.outcome.code+' revision='+revision()); }
t = await turn('Save this journey please',[call({kind:'call',tool:'createJourney'})]);
if (t.pending) {
  const c = confirm(conv,t.pending.approval); conv = c.conversation;
  console.log('         traveller confirms -> '+c.outcome.code+' revision='+revision());
  const again = confirm(conv,t.pending.approval); conv = again.conversation;
  console.log('         same request retried -> '+again.outcome.code+' revision='+revision());
}

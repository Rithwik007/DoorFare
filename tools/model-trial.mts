// Manual real-model trial (Task 16b). NOT a test: it calls the configured cloud model, so it runs
// only by hand, with LLM_PROVIDER and LLM_API_KEY in .env. It prints each question, the agent's
// stop code, the tools it chose and the reply the host rendered. The key is never printed.
// Usage: node --env-file=.env tools/model-trial.mts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSample } from '../packages/core/src/index.ts';
import { confirm, say, start } from '../packages/agent-orchestrator/src/index.ts';
import type { Conversation } from '../packages/agent-orchestrator/src/index.ts';
import { readConfig } from '../apps/api/src/config.ts';
import { chatProvider } from '../apps/api/src/openai.ts';

const config = readConfig(process.env);
if (!config.ok || config.value.provider === 'local_rules') { console.error('Set LLM_PROVIDER and LLM_API_KEY in .env first.'); process.exit(2); }
const c = config.value;
console.log('provider '+c.provider+' · model '+c.model+'\n');
const provider = () => chatProvider({id:c.provider,baseUrl:c.baseUrl,model:c.model,apiKey:c.apiKey,fetch:globalThis.fetch});
const sample = parseSample(JSON.parse(readFileSync(join(import.meta.dirname,'..','sample','doorfare-sample.json'),'utf8')));
if (!sample.ok) throw new Error('sample');

let conv:Conversation = start(sample.value,{owner:'trial_owner',sessionId:'trial_session',journeyId:'journey:recorded'});
const tally:Record<string,number> = {};
// Free cloud tiers allow only a few requests a minute; the adapter never retries, so pace the questions.
const pause = (ms:number) => new Promise(r => setTimeout(r,ms));
async function ask(message:string) {
  await pause(6000);
  const r = await say(conv,message,provider(),{timeoutMs:45_000});
  conv = r.conversation;
  tally[r.turn.stop] = (tally[r.turn.stop] ?? 0)+1;
  console.log('YOU      '+message);
  console.log('DOORFARE '+r.turn.text.replace(/\s+/g,' '));
  console.log('         stop='+r.turn.stop+' · tools='+(r.turn.calls.map(x => x.tool).join(',') || 'none')+' · iterations='+r.turn.iterations+
    (r.turn.recovery ? ' · options='+r.turn.recovery.options.map(o => o.route+' '+o.departure).join(' | ') : '')+
    (r.turn.preference ? ' · preference='+r.turn.preference.key+'='+r.turn.preference.value : '')+'\n');
  return r.turn;
}

await ask('When should I leave home?');
await ask('What if my bus reaches at 04:30?');
await ask('Go back to the recorded plan.');
await ask('Why is the transfer at Kempegowda tight?');
await ask('How much will the whole trip cost?');
await ask('Is this plan risky if it rains and I have luggage?');
const saved = await ask('Please save this journey.');
if (saved.pending) { const ok = confirm(conv,saved.pending.approval); conv = ok.conversation; console.log('         traveller confirms save -> '+ok.outcome.code+'\n'); }
await ask('My overnight bus is running 20 min late, what should I do?');
await ask('Take option 1.');
await ask('Remember that I walk slowly.');
await ask('What do you remember about me?');
await ask('What is the weather in Bengaluru tomorrow?');
console.log('stops: '+Object.entries(tally).map(([k,v]) => k+' '+v).join(' · '));

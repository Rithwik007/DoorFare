import { doorIntentGuide, replyVocabulary } from '@doorfare/agent-orchestrator';
import type { Payload, Provider } from '@doorfare/agent-orchestrator';

// One non-streaming Chat Completions adapter for Ollama and OpenAI-compatible hosts
// (decision 0010). It sends only the disclosure-filtered payload, asks for a single JSON
// proposal and returns it unvalidated: the conversation loop validates, binds and grounds
// it. It never logs, retries, follows redirects or falls back to another provider.

export type Fetch = (url:string, init:{method:'POST';headers:Record<string,string>;body:string;
  redirect:'error';signal:AbortSignal}) => Promise<{ok:boolean;status:number;json:()=>Promise<unknown>}>;

export const instructions = [
  'You are the planning copilot of DoorFare. You never compute or state a time, fare, duration, count or place yourself.',
  'Answer with exactly one JSON object and nothing else. Choose one of:',
  '{"kind":"call","tool":"planJourney","arrival":"HH:MM" or "HH:MM:SS" or null}  (only a time the traveller typed; null returns to the recorded plan)',
  '{"kind":"call","tool":"explain"} or {"kind":"call","tool":"readItinerary"} or {"kind":"call","tool":"createJourney"}',
  '{"kind":"call","tool":"checkFeasibility" | "simulateDelays" | "listAlternatives","conditions":[...]}  (conditions optional:',
  ' {"kind":"luggage","label":"carried"}, {"kind":"weather","label":"rain"|"heat"|"dry"}, {"kind":"late_night","enabled":true})',
  '{"kind":"call","tool":"lockLeg","leg":"leg_x"}  (leg alias from a fact labelled "travel mode · ...")',
  '{"kind":"call","tool":"replanUnlocked","delayMinutes":N}  (the overnight bus is late by N minutes, exactly as the traveller typed)',
  '{"kind":"call","tool":"acceptReplan","option":1|2|3}  (the traveller picked a re-plan option; they still confirm it)',
  '{"kind":"call","tool":"readPreferences"} or {"kind":"call","tool":"writePreference","key":"transfer_buffer"|"walking_speed","value":"standard"|"extra"|"slower"}',
  '{"kind":"reply","template":"..."}',
  'First look at the facts you were given: they usually already answer the question, so reply straight away.',
  'Call a tool only when a needed fact is missing, at most once per tool per question. After a call the new facts are',
  'already in your list, so your next answer must be a reply. Never call a tool listed in alreadyCalled.',
  'For a question unrelated to this trip, reply with a template that restates the plan using its slots.',
  'Example reply: {"kind":"reply","template":"Take {{f7}} at {{f8}} and reach the gate at {{f9}}."}',
  'If the question is about missing the recommended bus, use only the backup facts: the recommended departure, its gate',
  'arrival and its time to spare belong to the bus that was missed. The gate time after the backup is not known.',
  'In a reply template write every value as a slot {{fN}}',
  'using the fact id whose label matches; separate slots with spaces or punctuation. Use only these words: '+
    replyVocabulary.join(' ')+'.',
  'Any other word or any digit makes the host reject your reply and show its checked explanation instead.'
].join('\n');

export function chatProvider(options:Readonly<{id:'ollama'|'openai'|'groq'|'gemini';baseUrl:string;model:string;
  apiKey:string|null;fetch:Fetch;timeoutMs?:number}>):Provider {
  const {id,baseUrl,model,apiKey,fetch} = options;
  return Object.freeze({
    id,
    propose:async (payload:Payload) => {
      const body = JSON.stringify({model,temperature:0,stream:false,response_format:{type:'json_object'},
        messages:[{role:'system',content:instructions+'\n'+payload.system},
          {role:'user',content:JSON.stringify({message:payload.message,alreadyCalled:payload.called,facts:payload.facts,
            reasonCodes:payload.reasonCodes,verdictCodes:payload.verdictCodes,tools:payload.tools})}]});
      const headers:Record<string,string> = {'content-type':'application/json'};
      if (apiKey) headers.authorization = 'Bearer '+apiKey;
      let response:Awaited<ReturnType<Fetch>>;
      try {
        response = await fetch(baseUrl+'/chat/completions',{method:'POST',headers,body,redirect:'error',
          signal:AbortSignal.timeout(options.timeoutMs ?? 30000)});
      } catch { throw new Error('provider_unreachable'); }
      if (!response.ok) throw new Error('provider_status');
      const data:unknown = await response.json().catch(() => null);
      const content = (data as {choices?:{message?:{content?:unknown}}[]} | null)?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new Error('provider_shape');
      const text = content.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
      try { return JSON.parse(text) as unknown; } catch { throw new Error('provider_shape'); }
    }
  });
}

// Door-to-door questions: the model returns an intent object only; the host answers from the plan.
export function chatIntent(options:Readonly<{baseUrl:string;model:string;apiKey:string|null;fetch:Fetch;timeoutMs?:number}>) {
  return async (question:string):Promise<unknown> => {
    const headers:Record<string,string> = {'content-type':'application/json'};
    if (options.apiKey) headers.authorization = 'Bearer '+options.apiKey;
    const body = JSON.stringify({model:options.model,temperature:0,stream:false,response_format:{type:'json_object'},
      messages:[{role:'system',content:doorIntentGuide},{role:'user',content:question}]});
    let response:Awaited<ReturnType<Fetch>>;
    try { response = await options.fetch(options.baseUrl+'/chat/completions',{method:'POST',headers,body,redirect:'error',
      signal:AbortSignal.timeout(options.timeoutMs ?? 20000)}); } catch { throw new Error('provider_unreachable'); }
    if (!response.ok) throw new Error('provider_status');
    const data:unknown = await response.json().catch(() => null);
    const content = (data as {choices?:{message?:{content?:unknown}}[]} | null)?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('provider_shape');
    try { return JSON.parse(content.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'')) as unknown; } catch { throw new Error('provider_shape'); }
  };
}

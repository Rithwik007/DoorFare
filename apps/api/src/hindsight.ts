import type { MemoryItem, MemoryPort } from '@doorfare/agent-orchestrator';

// Hindsight memory adapter (decisions 0011 and 0028). Plain HTTP from the Node host only.
// Off unless HINDSIGHT_URL is set. Loopback over HTTP, anything else only over HTTPS. Redirects
// are refused, every call has a timeout, and nothing is logged. Only the fixed preference
// sentences and closed labels from the memory module are ever sent.
//
// The documented Hindsight pages give request and response fields but not every HTTP path;
// the retain, recall and delete paths below follow its /v1/default/banks/{bank_id} scheme and
// are unverified against a running server until the manual trial (see docs/memory.md).

export type HindsightConfig = Readonly<{baseUrl:string; apiKey:string|null}>;
export type HindsightError = 'invalid_url'|'insecure_url';
const loopback = new Set(['127.0.0.1','localhost','[::1]']);

export function readHindsight(env:Readonly<Record<string,string|undefined>>):
  Readonly<{ok:true;value:HindsightConfig|null}|{ok:false;code:HindsightError}> {
  const raw = (env.HINDSIGHT_URL ?? '').trim();
  if (!raw) return {ok:true,value:null};
  let url:URL;
  try { url = new URL(raw); } catch { return {ok:false,code:'invalid_url'}; }
  if (url.username || url.password || url.search || url.hash) return {ok:false,code:'invalid_url'};
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback.has(url.hostname))) return {ok:false,code:'insecure_url'};
  return {ok:true,value:{baseUrl:url.href.replace(/\/$/,''),apiKey:(env.HINDSIGHT_API_KEY ?? '').trim() || null}};
}

// Per-call timeout. A free host runs a synchronous retain (model extraction plus embedding) slowly,
// so the default is 90 s (decision 0034; warm writes measured 28-41 s on Render). HINDSIGHT_TIMEOUT_MS takes a whole number from 1000 to 120000.
export function hindsightTimeout(env:Readonly<Record<string,string|undefined>>):number {
  const raw = (env.HINDSIGHT_TIMEOUT_MS ?? '').trim();
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  return n >= 1000 && n <= 120_000 ? n : 90_000;
}

type Fetch = (url:string, init:RequestInit) => Promise<Response>;

export function hindsightPort(config:HindsightConfig, fetch:Fetch, timeoutMs = 8000):MemoryPort {
  const bankPath = (bank:string) => {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(bank)) throw new Error('bank');
    return config.baseUrl+'/v1/default/banks/'+bank;
  };
  async function call(method:string, url:string, body?:unknown) {
    const headers:Record<string,string> = {'content-type':'application/json'};
    if (config.apiKey) headers.authorization = 'Bearer '+config.apiKey;
    const res = await fetch(url,{method,headers,redirect:'error',signal:AbortSignal.timeout(timeoutMs),
      ...(body === undefined ? {} : {body:JSON.stringify(body)})});
    return res;
  }
  return Object.freeze({
    async retain(bank:string, item:MemoryItem) {
      const res = await call('POST', bankPath(bank)+'/memories',
        {items:[{content:item.content,document_id:item.document,metadata:{...item.metadata}}],async:false});
      if (!res.ok) throw new Error('retain_'+res.status);
    },
    async recall(bank:string) {
      const res = await call('POST', bankPath(bank)+'/memories/recall',
        {query:'DoorFare traveller preferences: transfer buffer and walking pace',budget:'low',max_tokens:1024});
      if (res.status === 404) return {results:[]};
      if (!res.ok) throw new Error('recall_'+res.status);
      const text = await res.text();
      if (text.length > 200_000) throw new Error('recall_size');
      return JSON.parse(text) as unknown;
    },
    async deleteBank(bank:string) {
      const res = await call('DELETE', bankPath(bank));
      if (!res.ok && res.status !== 404) throw new Error('delete_'+res.status);
    }
  });
}

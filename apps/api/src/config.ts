// Provider selection (decision 0010, amended by 0023). Reads only the variables it is
// given. Unset means the deterministic local interpreter: no model and no network.
export type ProviderConfig = Readonly<
  | {provider:'local_rules'}
  | {provider:'ollama'|'openai'|'groq'|'gemini';baseUrl:string;model:string;apiKey:string|null}>;
export type ConfigError = 'unknown_provider'|'missing_model'|'missing_key'|'insecure_url'|'invalid_url';

// Sensible default models so a key alone is enough.
const defaultModels:Readonly<Record<'ollama'|'openai'|'groq'|'gemini',string>> = {
  ollama:'', openai:'gpt-4o-mini', groq:'llama-3.3-70b-versatile', gemini:'gemini-2.0-flash'
};
const defaults:Readonly<Record<'ollama'|'openai'|'groq'|'gemini',string>> = {
  ollama:'http://127.0.0.1:11434/v1', openai:'https://api.openai.com/v1',
  groq:'https://api.groq.com/openai/v1', gemini:'https://generativelanguage.googleapis.com/v1beta/openai'
};
export const cloudProviders = Object.freeze(['openai','groq','gemini'] as const);
const loopback = new Set(['127.0.0.1','localhost','[::1]']);

export function readConfig(env:Readonly<Record<string,string|undefined>>):
  Readonly<{ok:true;value:ProviderConfig}|{ok:false;code:ConfigError}> {
  const name = (env.LLM_PROVIDER ?? '').trim().toLowerCase();
  if (!name || name === 'local_rules' || name === 'none') return {ok:true,value:{provider:'local_rules'}};
  if (name !== 'ollama' && name !== 'openai' && name !== 'groq' && name !== 'gemini') return {ok:false,code:'unknown_provider'};
  const model = (env.LLM_MODEL ?? '').trim() || defaultModels[name];
  if (!model) return {ok:false,code:'missing_model'};
  const cloud = name !== 'ollama';
  // Setting a cloud provider and its key is the owner's explicit choice to send the typed
  // message and rendered facts (never handles, places or coordinates) to it (0023 amendment).
  const apiKey = (env.LLM_API_KEY ?? '').trim() || null;
  if (cloud && !apiKey) return {ok:false,code:'missing_key'};
  const raw = (env.LLM_BASE_URL ?? '').trim() || defaults[name];
  let url:URL;
  try { url = new URL(raw); } catch { return {ok:false,code:'invalid_url'}; }
  if (url.username || url.password || url.search || url.hash) return {ok:false,code:'invalid_url'};
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback.has(url.hostname))) return {ok:false,code:'insecure_url'};
  if (!cloud && !loopback.has(url.hostname)) return {ok:false,code:'insecure_url'};
  return {ok:true,value:{provider:name,baseUrl:url.href.replace(/\/$/,''),model,apiKey}};
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseSample } from '@doorfare/agent-orchestrator';
import type { Payload, Provider } from '@doorfare/agent-orchestrator';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { chatProvider, instructions } from '../src/openai.ts';
import type { Fetch } from '../src/openai.ts';
import { compileTimetable, localRules } from '@doorfare/agent-orchestrator';

const root = new URL('../../../',import.meta.url);
const parsed = parseSample(JSON.parse(readFileSync(new URL('sample/doorfare-sample.json',root),'utf8')));
if (!parsed.ok) throw new Error('sample');
const sample = parsed.value;
let n = 0;
const ids = () => 'testsession'+String(++n).padStart(8,'0');
type Body = Record<string,unknown>;
const json = (r:{body:unknown}) => r.body as Body;

test('R33 the test entry refuses a cloud selector and never builds a real provider',()=>{
  // Decision 0010: fail the gate on a cloud selector before any fake is forced.
  const selected = (process.env.LLM_PROVIDER ?? '').toLowerCase();
  assert.ok(!['openai','groq','gemini'].includes(selected),'unset LLM_PROVIDER before running tests');
});

test('R33 provider configuration: unset is local, cloud needs opt-in, key and HTTPS',()=>{
  assert.deepEqual(readConfig({}),{ok:true,value:{provider:'local_rules'}});
  assert.deepEqual(readConfig({LLM_PROVIDER:'ollama',LLM_MODEL:'qwen2.5:7b'}),
    {ok:true,value:{provider:'ollama',baseUrl:'http://127.0.0.1:11434/v1',model:'qwen2.5:7b',apiKey:null}});
  assert.deepEqual(readConfig({LLM_PROVIDER:'ollama'}),{ok:false,code:'missing_model'});
  assert.deepEqual(readConfig({LLM_PROVIDER:'ollama',LLM_MODEL:'m',LLM_BASE_URL:'http://example.test:11434/v1'}),{ok:false,code:'insecure_url'});
  assert.deepEqual(readConfig({LLM_PROVIDER:'ollama',LLM_MODEL:'m',LLM_BASE_URL:'https://example.test/v1'}),{ok:false,code:'insecure_url'});
  assert.deepEqual(readConfig({LLM_PROVIDER:'mystery',LLM_MODEL:'m'}),{ok:false,code:'unknown_provider'});
  assert.deepEqual(readConfig({LLM_PROVIDER:'groq',LLM_MODEL:'m'}),{ok:false,code:'missing_key'});
  assert.deepEqual(readConfig({LLM_PROVIDER:'openai',LLM_MODEL:'m',LLM_API_KEY:'k',
    LLM_BASE_URL:'http://api.example.test/v1'}),{ok:false,code:'insecure_url'});
  const gemini = readConfig({LLM_PROVIDER:'gemini',LLM_API_KEY:'k'});
  assert.ok(gemini.ok && gemini.value.provider === 'gemini' && gemini.value.model === 'gemini-3.5-flash-lite');
  assert.deepEqual(readConfig({LLM_PROVIDER:'ollama',LLM_MODEL:'m',LLM_BASE_URL:'http://u:p@127.0.0.1:1/v1'}),{ok:false,code:'invalid_url'});
  const groq = readConfig({LLM_PROVIDER:'groq',LLM_MODEL:'m',LLM_API_KEY:'k'});
  assert.ok(groq.ok && groq.value.provider === 'groq' && groq.value.baseUrl.startsWith('https://'));
});

// A recording fake stands in for fetch. Nothing reaches a network.
function fakeFetch(answer:(body:Body)=>unknown) {
  const calls:{url:string;headers:Record<string,string>;body:Body;redirect:string}[] = [];
  const fetch:Fetch = async (url,init) => {
    const body = JSON.parse(init.body) as Body;
    calls.push({url,headers:init.headers,body,redirect:init.redirect});
    const content = answer(body);
    return {ok:true,status:200,json:async () => ({choices:[{message:{content:typeof content === 'string' ? content : JSON.stringify(content)}}]})};
  };
  return {fetch,calls};
}

test('R22 R33 the chat adapter sends only the filtered payload and returns the parsed proposal',async()=>{
  const {fetch,calls} = fakeFetch(() => '```json\n{"kind":"reply","template":"Arrive at {{f1}}."}\n```');
  const p = chatProvider({id:'ollama',baseUrl:'http://127.0.0.1:11434/v1',model:'m',apiKey:null,fetch});
  const payload = {system:'s',message:'When do I leave?',facts:[{id:'f1',kind:'instant',label:'planning arrival',
    rendered:'04:37',provenance:'recorded'}],reasonCodes:[],verdictCodes:[],tools:[]} as unknown as Payload;
  assert.deepEqual(await p.propose(payload),{kind:'reply',template:'Arrive at {{f1}}.'});
  const [call] = calls;
  assert.ok(call);
  assert.equal(call.url,'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(call.redirect,'error');
  assert.equal(call.headers.authorization,undefined);
  const messages = call.body.messages as {role:string;content:string}[];
  assert.equal(messages[0]?.content.startsWith(instructions),true);
  assert.deepEqual(Object.keys(JSON.parse(messages[1]?.content ?? '{}')).sort(),['facts','message','reasonCodes','tools','verdictCodes']);
  const bad = chatProvider({id:'ollama',baseUrl:'http://127.0.0.1:1/v1',model:'m',apiKey:'k',
    fetch:async () => ({ok:true,status:200,json:async () => ({choices:[{message:{content:'not json'}}]})})});
  await assert.rejects(bad.propose(payload),/provider_shape/);
  const down = chatProvider({id:'ollama',baseUrl:'http://127.0.0.1:1/v1',model:'m',apiKey:null,fetch:async () => { throw new Error('ECONNREFUSED'); }});
  await assert.rejects(down.propose(payload),/provider_unreachable/);
});

test('R23 a model that writes its own numbers is rejected and the checked explanation is shown',async()=>{
  // The model "knows" the answer and types it. The host refuses it.
  const {fetch} = fakeFetch(() => ({kind:'reply',template:'Take the 04:50 bus, it is ₹900.'}));
  const app = createApp({sample,newId:ids,providerLabel:'fake',
    provider:() => chatProvider({id:'ollama',baseUrl:'http://127.0.0.1:1/v1',model:'m',apiKey:null,fetch})});
  const {id} = json(await app.handle('POST','/api/session',{}));
  const said = json(await app.handle('POST','/api/say',{id,message:'When do I leave?'}));
  const turn = said.turn as Body;
  assert.equal(turn.stop,'reply_rejected:ungrounded_literal');
  assert.match(String(turn.text),/04:55 bus gets you to the gate soonest/);
});

test('R31 R34 the API isolates sessions and requires the traveller to confirm',async()=>{
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules});
  const a = json(await app.handle('POST','/api/session',{}));
  const b = json(await app.handle('POST','/api/session',{}));
  assert.notEqual(a.id,b.id);
  assert.equal((a.view as Body).banner,'Private schedule replay · boarding unverified');
  const saidA = json(await app.handle('POST','/api/say',{id:a.id,message:'Save this journey'}));
  const pending = (saidA.turn as Body).pending as Body;
  assert.equal(pending.operation,'create');
  // Another session cannot use the approval.
  const cross = json(await app.handle('POST','/api/confirm',{id:b.id,approval:pending.approval}));
  assert.equal((cross.outcome as Body).code,'no_pending_approval');
  const ok = json(await app.handle('POST','/api/confirm',{id:a.id,approval:pending.approval}));
  assert.equal((ok.outcome as Body).code,'applied');
  assert.equal((ok.view as Body).revision,1);
  const again = json(await app.handle('POST','/api/confirm',{id:a.id,approval:pending.approval}));
  assert.equal((again.outcome as Body).code,'replayed');
  assert.equal((again.view as Body).revision,1);
  assert.equal((json(await app.handle('POST','/api/view',{id:b.id})).view as Body).revision,0);
  assert.equal((await app.handle('POST','/api/view',{id:'nope'})).status,404);
  assert.equal((await app.handle('GET','/api/view',{id:a.id})).status,405);
  assert.equal((await app.handle('POST','/api/say',{id:a.id,message:''})).status,400);
  assert.equal((await app.handle('POST','/api/lab',{id:a.id,conditions:[{kind:'pace',multiplier:[1,2]}]})).status,400);
  const lab = json(await app.handle('POST','/api/lab',{id:a.id,conditions:[{kind:'weather',label:'rain'}]}));
  assert.deepEqual((lab.view as Body).conditions,['weather']);
  const early = json(await app.handle('POST','/api/arrival',{id:a.id,time:'04:30'}));
  assert.deepEqual([((early.view as Body).plan as Body).departure,((early.view as Body).plan as Body).gate],['04:45','05:12']);
  const back = json(await app.handle('POST','/api/arrival',{id:a.id,time:null}));
  assert.equal(((back.view as Body).plan as Body).gate,'05:22');
  assert.equal((await app.handle('POST','/api/arrival',{id:a.id,time:'4:30'})).status,400);
  const book = json(await app.handle('POST','/api/book',{id:a.id,mode:'intercity_bus'}));
  assert.equal(((book.turn as Body).pending as Body).operation,'lockLeg');
  assert.equal((await app.handle('POST','/api/book',{id:a.id,mode:'walk'})).status,400);
  assert.equal((await app.handle('POST','/api/lab',{id:a.id,delayMinutes:0})).status,400);
  assert.equal((await app.handle('POST','/api/lab',{id:a.id,delayMinutes:'7'})).status,400);
  const late = json(await app.handle('POST','/api/lab',{id:a.id,delayMinutes:7}));
  assert.equal((late.view as Body).reportedDelaySeconds,420);
  assert.equal((late.view as Body).revision,1);
});

test('R34 responses never carry handles, commands, receipts or owner tags',async()=>{
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules});
  const s = json(await app.handle('POST','/api/session',{}));
  const outputs = [s];
  for (const message of ['What if I arrive at 04:30?','Save this journey','Delay with luggage'])
    outputs.push(json(await app.handle('POST','/api/say',{id:s.id,message})));
  const text = JSON.stringify(outputs);
  for (const leak of ['p_','planHandle','draftHandle','owner_','session_','receipt','request:','sample:','policy:','"command"'])
    assert.ok(!text.includes(leak),leak);
});

test('R33 sessions are bounded and evict the oldest',async()=>{
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,maxSessions:2});
  const first = json(await app.handle('POST','/api/session',{}));
  await app.handle('POST','/api/session',{});
  await app.handle('POST','/api/session',{});
  assert.equal(app.sessions(),2);
  assert.equal((await app.handle('POST','/api/view',{id:first.id})).status,404);
});

test('R33 tracked files contain no secret-looking strings and .env stays untracked',()=>{
  const files = execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(f => f && existsSync(new URL(f,root)));
  assert.ok(!files.some(f => /(^|\/)\.env$/.test(f) || /\.env\.(?!example$)/.test(f)),'an .env file is tracked');
  assert.ok(files.includes('.env.example'));
  const patterns = [/sk-[A-Za-z0-9]{20,}/,/gsk_[A-Za-z0-9]{20,}/,/AIza[0-9A-Za-z_-]{35}/,/ghp_[A-Za-z0-9]{30,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,/LLM_API_KEY\s*=\s*\S{8,}/];
  const hits:string[] = [];
  for (const f of files) {
    if (/\.(png|pdf|pptx|docx|zip|ico|woff2?|gz|jpe?g)$/i.test(f)) continue;
    const lines = readFileSync(new URL(f,root),'utf8').split('\n');
    lines.forEach((line,i) => { if (patterns.some(p => p.test(line))) hits.push(f+':'+(i+1)); });
  }
  // Report file and line only, never the matched text.
  assert.deepEqual(hits,[]);
});

test('R22 trip routes plan over a supplied timetable and fail closed without one',async()=>{
  const at = (m:number) => [10 + m/111_195, 20].map(v => v.toFixed(6)).join(',');
  const built = compileTimetable({'stops.txt':['stop_id,stop_name,stop_lat,stop_lon',`A,Alpha,${at(0)}`,`C,Charlie,${at(9000)}`].join('\n'),
    'routes.txt':'route_id,route_short_name,route_long_name,route_type\nR,7K,x,3','trips.txt':'route_id,service_id,trip_id,trip_headsign\nR,ALL,t1,Charlie',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nt1,04:55:00,04:55:00,A,1\nt1,05:19:08,05:19:08,C,2',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231'},
    {name:'Test city',attribution:'synthetic',licence:'test'});
  if (!built.ok) assert.fail(built.code);
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,timetables:{test:built.value}});
  assert.deepEqual(((json(await app.handle('POST','/api/cities',{})).cities as Body[])[0])?.key,'test');
  assert.deepEqual(json(await app.handle('POST','/api/trip/stops',{city:'test',q:'cha'})).stops,[{name:'Charlie',modes:['bus']}]);
  const trip = json(await app.handle('POST','/api/trip',{city:'test',from:'Alpha',to:'Charlie',date:'2026-12-17',time:'04:50'}));
  const option = ((trip.trip as Body).options as Body[])[0];
  assert.deepEqual([(option?.depart as Body).display,(option?.arrive as Body).display],['04:55','05:20']);
  assert.equal((await app.handle('POST','/api/trip',{city:'test',from:'Alpha',to:'Nowhere',date:'2026-12-17',time:'04:50'})).status,422);
  assert.equal((await app.handle('POST','/api/trip',{city:'mars',from:'a',to:'b',date:'2026-12-17',time:'04:50'})).status,404);
  assert.equal((await app.handle('POST','/api/trip',{city:'test',from:1,to:'b',date:'2026-12-17',time:'04:50'})).status,400);
});

test('R33 shipped timetable packs parse, carry attribution and contain no coordinate-like values',async()=>{
  const { readdirSync } = await import('node:fs');
  const { gunzipSync } = await import('node:zlib');
  const dir = new URL('timetables/',root);
  const packs = readdirSync(dir).filter(f => f.endsWith('.json.gz'));
  for (const f of packs) {
    const text = gunzipSync(readFileSync(new URL(f,dir))).toString('utf8');
    assert.ok(!/\d+\.\d{4,}/.test(text),f+' contains a coordinate-like value');
    const tt = JSON.parse(text) as {feed:{attribution:string;licence:string};stops:unknown[]};
    assert.ok(tt.feed.attribution.length > 10 && tt.feed.licence.length > 2 && tt.stops.length > 0,f);
  }
  assert.ok(readFileSync(new URL('NOTICE.md',dir),'utf8').includes('no coordinates'));
});

test('R23 R33 door questions: the model picks an intent only, bad proposals fall back, unsafe text is never sent',async()=>{
  const at = (m:number) => [10 + m/111_195, 20].map(v => v.toFixed(6)).join(',');
  const cal = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231';
  const city = (a:string,b:string,rows:string[]) => compileTimetable({'stops.txt':`stop_id,stop_name,stop_lat,stop_lon\nA,${a},${at(0)}\nB,${b},${at(9000)}`,
    'routes.txt':'route_id,route_short_name,route_type\nR,7K,3','trips.txt':'route_id,service_id,trip_id\n'+rows.map((_,i) => 'R,ALL,t'+i).join('\n'),
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n'+rows.map((r,i) => {
      const [d,x] = r.split('-'); return `t${i},${d},${d},A,1\nt${i},${x},${x},B,2`; }).join('\n'),'calendar.txt':cal},{name:a,attribution:'synthetic',licence:'test'});
  const o = city('Home','Board',['16:00:00-16:20:00','16:30:00-16:50:00']), d = city('Drop','Door',['04:55:00-05:19:00','05:40:00-06:05:00']);
  if (!o.ok || !d.ok) assert.fail('fixture');
  const asked:string[] = [];
  let reply:unknown = {intent:'late',minutes:40};
  const app = createApp({sample,newId:ids,providerLabel:'fake',provider:localRules,timetables:{o:o.value,d:d.value},
    intent:async q => { asked.push(q); return reply; }});
  const req = {originCity:'o',destinationCity:'d',home:'Home',board:'Board',date:'2026-12-16',departTime:'17:30',reportMinutes:30,drop:'Drop',
    arriveTime:'04:37',arriveNextDay:true,destination:'Door',alightMinutes:10,busLabel:'X',busFareRupees:null};
  // The model says "late, 40 min": 04:37 + 40 = 05:17, + 10 to get off = 05:27, so the 05:40 bus, door 06:05.
  const late = json(await app.handle('POST','/api/door/ask',{...req,question:'bus stuck in traffic, maybe 40 mins'}));
  assert.deepEqual([(late.answer as Body).source,(late.answer as Body).lateMinutes],['model',40]);
  assert.equal((late.answer as Body).text,'With the bus arriving at 05:17, take the 7K at 05:40 and reach Door at 06:05. Your Hyderabad trip and the booked bus stay as planned.');
  // A proposal with its own words is refused; the rule reader answers instead.
  reply = {intent:'arrive',text:'You arrive at 04:00'};
  const arrive = json(await app.handle('POST','/api/door/ask',{...req,question:'when will I reach?'}));
  assert.deepEqual([(arrive.answer as Body).source,(arrive.answer as Body).text],['rules','You reach Door at 05:19 next morning. From the drop-off, 7K at 04:55.']);
  // A coordinate-like question never reaches the model.
  const before = asked.length;
  const pair = ['1','2345'].join('.')+', '+['6','7890'].join('.');
  await app.handle('POST','/api/door/ask',{...req,question:'I am at '+pair+', when do I leave?'});
  assert.equal(asked.length,before);
  assert.equal((await app.handle('POST','/api/door/ask',{...req,question:''})).status,400);
  // Walking pace is a closed choice; there are no walks in this fixture, so the plan is unchanged.
  assert.equal((await app.handle('POST','/api/door',{...req,walk:'fast'})).status,400);
  assert.deepEqual(json(await app.handle('POST','/api/door',{...req,walk:'slower'})).door,json(await app.handle('POST','/api/door',req)).door);
});

test('R32 R33 memory routes: consent first, closed labels only, deletion, and "No memory used" when off',async()=>{
  const {createMemory, localMemoryPort, localRegistry} = await import('@doorfare/agent-orchestrator');
  const store = localMemoryPort();
  let bank = 0;
  const memory = createMemory(store, localRegistry(), () => 'bank_test_'+String(++bank).padStart(6,'0'));
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,memory,memoryLabel:'local',
    newOwner:() => 'm_testowner0000000001'});
  const owner = json(await app.handle('POST','/api/memory/owner',{})).owner;
  assert.equal(owner,'m_testowner0000000001');
  assert.deepEqual(json(await app.handle('POST','/api/memory',{owner})),{source:'local',consent:false,used:false,note:'No memory used',preferences:{}});
  assert.equal((await app.handle('POST','/api/memory/set',{owner,key:'walking_speed',value:'slower'})).status,409);
  await app.handle('POST','/api/memory/consent',{owner,on:true});
  assert.equal((await app.handle('POST','/api/memory/set',{owner,key:'walking_speed',value:'3.5'})).status,400);
  assert.equal((await app.handle('POST','/api/memory/set',{owner,key:'arrival',value:'04:30'})).status,400);
  const set = json(await app.handle('POST','/api/memory/set',{owner,key:'walking_speed',value:'slower'}));
  assert.deepEqual([set.used,set.note,set.preferences],[true,'From memory',{walking_speed:'slower'}]);
  assert.equal((await app.handle('POST','/api/memory',{owner:'../../etc'})).status,400);
  assert.deepEqual(json(await app.handle('POST','/api/memory/forget',{owner})),{source:'local',deleted:true});
  assert.equal(store.snapshot(),'{}');
  // Memory off: reads still answer, and say so; writes are refused.
  const off = createApp({sample,newId:ids,providerLabel:'local',provider:localRules});
  assert.deepEqual(json(await off.handle('POST','/api/memory',{owner})),{source:'off',consent:false,used:false,note:'No memory used',preferences:{}});
  assert.equal((await off.handle('POST','/api/memory/consent',{owner,on:true})).status,503);
});

test('R33 the Hindsight adapter: off by default, HTTPS or loopback only, sends fixed sentences, no redirects',async()=>{
  const {readHindsight, hindsightPort} = await import('../src/hindsight.ts');
  assert.deepEqual(readHindsight({}),{ok:true,value:null});
  assert.deepEqual(readHindsight({HINDSIGHT_URL:'http://memory.example.com'}),{ok:false,code:'insecure_url'});
  assert.deepEqual(readHindsight({HINDSIGHT_URL:'https://u:p@memory.example.com'}),{ok:false,code:'invalid_url'});
  const cfg = readHindsight({HINDSIGHT_URL:'http://127.0.0.1:8888/'});
  assert.ok(cfg.ok && cfg.value);
  const calls:{url:string;init:RequestInit}[] = [];
  let answer:unknown = {results:[{text:'x',metadata:{doorfare_bank:'bank_000001',doorfare_key:'transfer_buffer',doorfare_value:'extra'}}]};
  const fake = async (url:string, init:RequestInit) => { calls.push({url,init}); return new Response(JSON.stringify(answer),{status:200}); };
  const port = hindsightPort(cfg.value, fake);
  await port.retain('bank_000001',{content:'The traveller prefers an extra transfer buffer.',document:'doorfare-transfer_buffer',
    metadata:{doorfare_bank:'bank_000001',doorfare_key:'transfer_buffer',doorfare_value:'extra'}});
  const recalled = await port.recall('bank_000001');
  await port.deleteBank('bank_000001');
  assert.deepEqual(calls.map(c => [c.init.method,c.url]),[
    ['POST','http://127.0.0.1:8888/v1/default/banks/bank_000001/memories'],
    ['POST','http://127.0.0.1:8888/v1/default/banks/bank_000001/memories/recall'],
    ['DELETE','http://127.0.0.1:8888/v1/default/banks/bank_000001']]);
  assert.ok(calls.every(c => c.init.redirect === 'error' && c.init.signal));
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)).items[0].content,'The traveller prefers an extra transfer buffer.');
  assert.deepEqual(recalled,answer);
  // A bank alias that is not a plain opaque id is refused before any request.
  await assert.rejects(port.recall('../admin'));
  assert.equal(calls.length,3);
});

test('R17 R32 A11 a restart resumes a session from SQLite; a store that refuses leaves the session unchanged',async()=>{
  const {openSqliteRepository} = await import('@doorfare/agent-orchestrator');
  const {mkdtempSync, rmSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(),'doorfare-api-'));
  try {
    const path = join(dir,'state.db');
    const repo1 = openSqliteRepository(path);
    const app1 = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,repository:repo1});
    const s = json(await app1.handle('POST','/api/session',{}));
    const save = ((json(await app1.handle('POST','/api/say',{id:s.id,message:'Save this journey'})).turn as Body).pending as Body);
    await app1.handle('POST','/api/confirm',{id:s.id,approval:save.approval});
    const lock = ((json(await app1.handle('POST','/api/book',{id:s.id,mode:'intercity_bus'})).turn as Body).pending as Body);
    const locked = json(await app1.handle('POST','/api/confirm',{id:s.id,approval:lock.approval}));
    assert.equal((locked.view as Body).revision,2);
    repo1.close();
    // A new process: nothing in memory, the same database file.
    const repo2 = openSqliteRepository(path);
    const app2 = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,repository:repo2});
    const back = json(await app2.handle('POST','/api/session',{resume:s.id}));
    assert.deepEqual([back.id,back.resumed],[s.id,true]);
    assert.deepEqual(back.view,locked.view);
    const retry = json(await app2.handle('POST','/api/confirm',{id:s.id,approval:lock.approval}));
    assert.deepEqual([(retry.outcome as Body).status,(retry.view as Body).revision],['replayed',2]);
    // An unknown id starts a fresh session instead of guessing.
    const fresh = json(await app2.handle('POST','/api/session',{resume:'0'.repeat(32)}));
    assert.deepEqual([fresh.resumed,(fresh.view as Body).revision],[false,0]);
    repo2.close();
  } finally { rmSync(dir,{recursive:true,force:true}); }
  // Commit before acknowledging: a refusing store means no change.
  const refusing = {load:() => [],append:() => { throw new Error('gone'); }};
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,repository:refusing});
  const s = json(await app.handle('POST','/api/session',{}));
  const save = ((json(await app.handle('POST','/api/say',{id:s.id,message:'Save this journey'})).turn as Body).pending as Body);
  const r = await app.handle('POST','/api/confirm',{id:s.id,approval:save.approval});
  assert.deepEqual([r.status,json(r).error],[409,'store_conflict']);
  assert.equal((json(await app.handle('POST','/api/view',{id:s.id})).view as Body).revision,0);
});

test('R28 R30 R31 recovery over the API: preview writes nothing, confirm commits once, start trip is explicit',async()=>{
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules});
  const s = json(await app.handle('POST','/api/session',{}));
  const save = ((json(await app.handle('POST','/api/say',{id:s.id,message:'Save this journey'})).turn as Body).pending as Body);
  await app.handle('POST','/api/confirm',{id:s.id,approval:save.approval});
  const lock = ((json(await app.handle('POST','/api/book',{id:s.id,mode:'intercity_bus'})).turn as Body).pending as Body);
  await app.handle('POST','/api/confirm',{id:s.id,approval:lock.approval});
  assert.equal((await app.handle('POST','/api/recover',{id:s.id,delayMinutes:0})).status,400);
  // The chat agent reaches the same re-plan through its host tool, and the panel's confirm accepts its options.
  const chat = json(await app.handle('POST','/api/say',{id:s.id,message:'my bus is running 10 min late'}));
  assert.deepEqual([(chat.turn as Body).stop,(chat.turn as Body).tools,(((chat.turn as Body).recovery as Body).options as Body[]).length],
    ['confirmation_needed',['replanUnlocked'],3]);
  const small = json(await app.handle('POST','/api/recover',{id:s.id,delayMinutes:2}));
  assert.equal((small.recovery as Body).code,'no_change_needed');
  const late = json(await app.handle('POST','/api/recover',{id:s.id,delayMinutes:10}));
  const options = (late.recovery as Body).options as Body[];
  assert.deepEqual(options.map(o => o.route),['KBS-3A','KBS-3C','347-C KBS-LMG-CKBR']);
  assert.equal((late.view as Body).revision,2);
  // Nothing in the response carries the replacement legs or the command.
  assert.ok(!/replacements|expectedRevision|leg:onward/.test(JSON.stringify(late)));
  const done = json(await app.handle('POST','/api/recover/confirm',{id:s.id,approval:options[0]?.approval}));
  assert.deepEqual([(done.outcome as Body).status,(done.view as Body).revision,((done.view as Body).recovered as Body).service],['applied',3,'KBS-3A']);
  const progress = json(await app.handle('POST','/api/progress',{id:s.id,reports:[{legId:'leg:metro',event:'started',at:{day:'2026-12-16',seconds:'59717'}}]}));
  assert.deepEqual([(progress.progress as Body).status,(progress.progress as Body).behind],['behind','20 minutes']);
  assert.equal((await app.handle('POST','/api/progress',{id:s.id,reports:'here'})).status,400);
  // From the page: leg letters and wall clocks. Leg d is the overnight bus; 04:47 next morning is 10 minutes late.
  // The plan already moved to the 05:05 bus above, so that delay now needs no change.
  const clocked = json(await app.handle('POST','/api/progress',{id:s.id,clocks:[{leg:'d',event:'finished',time:'04:47'}]}));
  assert.deepEqual([(clocked.progress as Body).behind,((clocked.progress as Body).recovery as Body).code],['10 minutes','no_change_needed']);
  assert.equal((await app.handle('POST','/api/progress',{id:s.id,clocks:[{leg:'d',event:'finished',time:'4:47'}]})).status,400);
  const start = json(await app.handle('POST','/api/activate',{id:s.id}));
  assert.deepEqual([(start.outcome as Body).status,(start.view as Body).active,(start.view as Body).revision],['applied',true,4]);
});

test('P4 R37 GPS support: only the plan stops leave the local file, and progress takes a stop name, never a position',async()=>{
  const at = (m:number) => [10 + m/111_195, 20].map(v => v.toFixed(6)).join(',');
  const cal = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231';
  const city = (a:string,b:string,rows:string[]) => compileTimetable({'stops.txt':`stop_id,stop_name,stop_lat,stop_lon\nA,${a},${at(0)}\nB,${b},${at(9000)}`,
    'routes.txt':'route_id,route_short_name,route_type\nR,7K,3','trips.txt':'route_id,service_id,trip_id\n'+rows.map((_,i) => 'R,ALL,t'+i).join('\n'),
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n'+rows.map((r,i) => {
      const [d,x] = r.split('-'); return `t${i},${d},${d},A,1\nt${i},${x},${x},B,2`; }).join('\n'),'calendar.txt':cal},{name:a,attribution:'synthetic',licence:'test'});
  const o = city('Home','Board',['16:00:00-16:20:00','16:30:00-16:50:00']), d = city('Drop','Door',['04:55:00-05:19:00','05:40:00-06:05:00']);
  if (!o.ok || !d.ok) assert.fail('fixture');
  // A synthetic stop file: generated points, held only in this test.
  const point = (m:number) => [10 + m/111_195, 20] as const;
  const file = {stops:{home:{name:'Home',points:[point(0)]},board:{name:'Board',points:[point(9000)]},elsewhere:{name:'Elsewhere',points:[point(50_000)]}}};
  let clock = '16:10';
  const app = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,timetables:{o:o.value,d:d.value},
    stopFile:c => c === 'o' ? file : null, now:() => ({date:'2026-12-16',time:clock})});
  const got = json(await app.handle('POST','/api/stopfile',{city:'o',names:['Home','Board']}));
  assert.deepEqual((got.stops as Body[]).map(s => s.name),['Home','Board'],'only the requested stops, never the whole file');
  assert.equal((await app.handle('POST','/api/stopfile',{city:'d',names:['Drop']})).status,404);
  assert.equal((await app.handle('POST','/api/stopfile',{city:'o',names:[]})).status,400);
  const req = {originCity:'o',destinationCity:'d',home:'Home',board:'Board',date:'2026-12-16',departTime:'17:30',reportMinutes:30,drop:'Drop',
    arriveTime:'04:37',arriveNextDay:true,destination:'Door',alightMinutes:10,busLabel:'X',busFareRupees:null};
  // Plan: leave Home 16:30 (arrive Board 16:50, report by 17:00). At Home at 16:10 is 20 minutes ahead.
  const early = json(await app.handle('POST','/api/door/progress',{...req,atStop:'Home'}));
  assert.deepEqual((early.progress as Body),{stop:'Home',side:'origin',behindMinutes:-20,text:'At Home · 20 min ahead of plan.',suggestLateMinutes:null});
  // At the drop-off at 05:00 next morning, planned 04:37: 23 minutes late, so offer a +23 min re-plan.
  clock = '05:00';
  const late = json(await app.handle('POST','/api/door/progress',{...req,atStop:'Drop'}));
  assert.deepEqual([(late.progress as Body).behindMinutes,(late.progress as Body).suggestLateMinutes],[23,23]);
  assert.equal((await app.handle('POST','/api/door/progress',{...req,atStop:'Nowhere'})).status,422);
  // No position field is accepted anywhere in the request: the route only reads a stop name.
  assert.equal((await app.handle('POST','/api/door/progress',{...req,atStop:{lat:1,lon:2}})).status,400);
});

test('P4 stop files stay out of git',()=>{
  const tracked = execFileSync('git',['ls-files'],{cwd:new URL('../../../',import.meta.url),encoding:'utf8'});
  assert.ok(!/^data\//m.test(tracked),'nothing under data/ is tracked');
});

test('Hindsight timeout: 90 s by default for a slow free host, HINDSIGHT_TIMEOUT_MS within 1-120 s (decision 0034)', async () => {
  // On Render a synchronous retain (Gemini extraction + embedding on 0.1 CPU) outran the old 8 s limit.
  const {hindsightTimeout} = await import('../src/hindsight.ts');
  assert.equal(hindsightTimeout({}),90_000);
  assert.equal(hindsightTimeout({HINDSIGHT_TIMEOUT_MS:'20000'}),20_000);
  for (const bad of ['0','999','120001','abc','12.5','-5']) assert.equal(hindsightTimeout({HINDSIGHT_TIMEOUT_MS:bad}),90_000,bad);
});

test('0037 any-town routes: off without a region, closed on bad input, and answered with one',async()=>{
  const base = {sample,newId:ids,providerLabel:'fake',provider:localRules};
  const off = createApp(base);
  assert.equal(json(await off.handle('POST','/api/go/info',{})).region,null);
  assert.equal((await off.handle('POST','/api/go/places',{q:'x'})).status,503);
  assert.equal((await off.handle('POST','/api/go/ride',{metres:5000,people:2,at:'08:00'})).status,200);
  assert.equal((await off.handle('POST','/api/go/ride',{metres:5000.5,people:2,at:'08:00'})).status,400);
  const at = (m:number) => [10+m/111_195,20].map(v => v.toFixed(6)).join(',');
  const built = compileTimetable({'stops.txt':`stop_id,stop_name,stop_lat,stop_lon\nA,Arula Bus Station,${at(0)}\nB,Bela Bus Station,${at(60_000)}`,'routes.txt':'route_id,route_short_name,route_type\nR,77,3',
    'trips.txt':'route_id,service_id,trip_id\nR,ALL,t','stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nt,08:00:00,08:00:00,A,1\nt,09:30:00,09:30:00,B,2',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nALL,1,1,1,1,1,1,1,20261201,20271231'},{name:'r',attribution:'synthetic',licence:'test',places:true});
  if (!built.ok) assert.fail(built.code);
  const app = createApp({...base,region:built.value});
  const place = async (q:string) => ((json(await app.handle('POST','/api/go/places',{q})).places as Body[])[0] as Body).id;
  const ask = {from:await place('arula'),to:await place('bela'),date:'2026-12-23',time:'07:00'};
  const r = await app.handle('POST','/api/go',ask), leg = (((json(r).go as Body).options as Body[])[0] as Body).legs as Body[];
  assert.deepEqual([r.status,leg[0]?.number,(leg[0]?.depart as Body).display],[200,'77','08:00']);
  assert.equal((await app.handle('POST','/api/go/leg',{fromStop:leg[0]?.fromStop,toStop:leg[0]?.toStop,mode:'bus',date:'2026-12-23',after:'08:00',number:'77'})).status,200);
  assert.equal((await app.handle('POST','/api/go/leg',{fromStop:0,toStop:99,mode:'bus',date:'2026-12-23',after:'08:00',number:'77'})).status,400);
  assert.equal((await app.handle('POST','/api/go',{...ask,kind:'plane'})).status,400);
  assert.equal((await app.handle('POST','/api/go',{...ask,from:'1'})).status,422);
  assert.equal((await app.handle('POST','/api/go/other',{})).status,404);
});

test('0037 every regional feed is pinned to an https address and a SHA-256, and is never tracked',()=>{
  const regions = JSON.parse(readFileSync(new URL('timetables/regions.json',root),'utf8')) as Record<string,{attribution:string;feeds:{url:string;sha256:string}[]}>;
  for (const r of Object.values(regions)) { assert.ok(r.attribution.length > 20); for (const f of r.feeds) { assert.match(f.url,/^https:\/\//); assert.match(f.sha256,/^[0-9a-f]{64}$/); } }
  assert.match(readFileSync(new URL('.gitignore',root),'utf8'),/^\/?data\/?/m);
  assert.match(readFileSync(new URL('Dockerfile',root),'utf8'),/build-region\.mts --fetch && rm -rf data\/raw/);
});

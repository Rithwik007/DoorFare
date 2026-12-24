import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { z } from 'zod';
import { assembleSample, parseSample, replayView, durationText, formatAmount } from '@doorfare/core';
import type { Result } from '@doorfare/core';
import { buildPayload, createContext, outputSchemas, recordTool, renderReply, replyCodes,
  disclosureCodes, withSession, resolveAlias, registry, makeAlias } from '../src/index.ts';
import type { Ledger, ToolName } from '../src/index.ts';

function must<T>(r:Result<T,string>) {
  if (!r.ok) assert.fail(r.error);
  return r.value;
}
const sample = must(parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8'))));
const host = {owner:'owner_private',sessionId:'session_private',journeyId:'journey:recorded'};
const ctx = createContext(sample,host);
const saved = must(assembleSample(sample,host.journeyId,'request:setup'));
const updated = withSession(ctx,saved.session);
const conditions = [{kind:'luggage',label:'carried'},{kind:'weather',label:'rain'},
  {kind:'late_night',enabled:true},{kind:'pace',multiplier:[11,10]}];

function run(previous:Ledger|null=null, arrival:string|null=null, context=ctx, turn=1) {
  const step = recordTool(previous,context,turn,'planJourney',{arrival});
  if (!step.ok) assert.fail(step.code);
  return step;
}
type Step = ReturnType<typeof run>;
function more(s:Step, tool:ToolName, fields:object={}, turn=1) {
  const r = recordTool(s.ledger,s.context,turn,tool,{planHandle:s.ledger.planHandle,...fields});
  if (!r.ok) assert.fail(r.code);
  return r;
}
function fact(l:Ledger, field:string) {
  const f = l.facts.find(v => !v.stale && v.field === field);
  assert.ok(f,field);
  return f;
}
const slot = (l:Ledger, field:string) => '{{'+fact(l,field).id+'}}';
function sentence(l:Ledger) {
  return 'Arrive at '+slot(l,'arrival.planning.value')+', take '+slot(l,'primary.route')+
    ' at '+slot(l,'primary.departure.value')+', gate at '+slot(l,'primary.gate.value')+'.';
}

const request = {message:'When should I take the bus?',policy:'slots_v1',provider:'scripted',
  enabled:true,providerApproved:true,fieldsApproved:true,permission:true};
function payload(l:Ledger, message=request.message) {
  const r = buildPayload(l,{...request,message});
  if (!r.ok) assert.fail(r.code);
  return r.payload;
}
function stable(v:unknown) {
  assert.deepEqual(JSON.parse(JSON.stringify(v)),v);
  function frozen(o:unknown) {
    if (!o || typeof o !== 'object') return;
    assert.ok(Object.isFrozen(o));
    Object.values(o).forEach(frozen);
  }
  frozen(v);
}
const first = run();
const base = first.ledger;
const edits = [null,'04:30:00','04:30:01','04:37:00','05:00:00','08:00:01'] as const;

test('R23 registry covers the reviewed fields of every strict output, including nested unions and arrays',()=>{
  const paths = (schema:unknown,path='',out:Record<string,string[]>={}) => {
    if (!schema || typeof schema!=='object') return out;
    if ('properties' in schema && schema.properties && typeof schema.properties==='object')
      for (const [k,v] of Object.entries(schema.properties)) {
        const keys = out[path] ??= [];
        if (!keys.includes(k)) keys.push(k);
        paths(v,path ? path+'.'+k : k,out);
      }
    if ('items' in schema) paths(schema.items,path+'[]',out);
    for (const a of ['anyOf' in schema && schema.anyOf,'oneOf' in schema && schema.oneOf])
      if (Array.isArray(a)) a.forEach(child=>paths(child,path,out));
    return out;
  };
  // Only registered paths are quotable. All other reviewed fields are explicitly local.
  const reviewed = JSON.parse(readFileSync(new URL('./reviewed-fields.json',import.meta.url),'utf8'));
  assert.deepEqual(Object.keys(registry),Object.keys(outputSchemas));
  const shapes = Object.entries(outputSchemas).map(([tool,s])=>[tool,paths(z.toJSONSchema(s))]);
  assert.deepEqual(Object.fromEntries(shapes),reviewed);
});

test('R23 replay clocks, durations and amounts are exact for recorded and all five scenarios',()=>{
  for (const edit of edits) {
    const l=run(null,edit).ledger;
    const row = must(replayView(sample,edit)).rows[edit===null ? 0 : 1];
    assert.ok(row);
    for (const [field,want] of [['arrival.planning.value',row.arrival],['ready.value',row.ready],
      ['primary.departure.value',row.departure],['primary.route',row.recommendedService],
      ['primary.gate.value',row.estimatedGateArrival],['backup.route',row.backupService],
      ['backup.departure.value',row.backupDeparture],['earliest.departure.value',row.earliestDeparture]] as const)
      assert.equal(l.facts.find(v=>v.field===field)?.rendered??null,want);
    const allowance = fact(l,'connection.facts.allowance.value');
    assert.equal(allowance.kind,'duration');
    assert.equal(allowance.rendered,durationText(allowance.value));
    if (row.departure) {
      const fare=fact(l,'fare.indicativeTotalPaise');
      assert.equal(fare.kind,'paise');
      assert.equal(fare.rendered,formatAmount(fare.value));
      assert.equal(fare.rendered,'₹1045');
    }
    const r = payload(l);
    stable(r);
    assert.doesNotMatch(JSON.stringify(r),/tripRef|journey:|leg:|sample:|policy:|place:|request:|planHandle|draftHandle|[pd]_[a-f0-9]{32}_|receipt|reservation|owner_private|session_private|KBS-3A|356-M|galleria|christ|[\\/]|\.json/i);
    assert.ok(l.facts.every(f=>f.turn===1 && f.revision===0 && f.planHandle===l.planHandle));
  }
});

test('R24 valid slots render locally and a scenario cannot lose its visible label',()=>{
  const r = renderReply(base,sentence(base));
  assert.ok(r.ok);
  assert.equal(r.text,'Arrive at 04:37, take KBS-3A at 04:55, gate at 05:22.');
  stable(r);
  const l = run(null,'04:30:00').ledger;
  const change = renderReply(l,sentence(l));
  assert.ok(change.ok);
  assert.match(change.text,/what-if.*04:30.*04:45.*05:12/);
  const stripped = renderReply(l,slot(l,'primary.gate.value').replace('}}','|raw}}'));
  assert.equal(stripped.ok,false);
  assert.equal(stripped.code,'scenario_slot_without_label');
  assert.equal(stripped.fallback,l.fallback);
});

test('A08 hostile literals, malformed slots and absent facts return the same-plan explanation and exact spans',()=>{
  assert.deepEqual(replyCodes,['ungrounded_literal','unknown_slot','stale_slot','malformed_slot','empty_reply','scenario_slot_without_label','misplaced_slot']);
  const examples = [
    ...['Arrive 05:12','04:55','₹1,045','₹999','ten minutes','bus7stop','KBS-3A','Express',
      'Christ Central Campus','Ⅲ','１２','अन्य','third','twenty-five','5pm','⅓','1.5','half an hour',
      '₹'+slot(base,'primary.departure.value')].map(s=>[s,'ungrounded_literal'] as const),
    ['{{f999999}}','unknown_slot'],['{{f01}}','malformed_slot'],['{{f1','malformed_slot'],
    ['{{f2}}}','malformed_slot'],['{{f1}}{{f2}}','malformed_slot'],['{bad}','malformed_slot'],
    ['','empty_reply'],['  ','empty_reply']
  ] as const;
  const call=base.calls.find(c=>c.result.tool==='explain');
  assert.ok(call && call.result.tool==='explain');
  for(const [reply,code] of examples) {
    const r=renderReply(base,reply);
    assert.equal(r.ok,false,reply);
    assert.equal(r.code,code,reply);
    assert.equal(r.fallback,call.result.data.connection.text);
    assert.ok(r.spans.length && r.spans.every(s=>s.start>=0 && s.start<=s.end && s.end<=reply.length));
    stable(r);
  }
});

test('A08 two turns preserve current slots, retire superseded facts, replay identically and send nothing on denial',()=>{
  function replay() {
    let deniedSends=0;
    const s=run();
    const t=more(s,'checkFeasibility',{},2);
    const before=renderReply(t.ledger,sentence(s.ledger));
    assert.ok(before.ok);
    const scenario=run(t.ledger,'04:30:00',t.context,2);
    const old=renderReply(scenario.ledger,sentence(s.ledger));
    assert.equal(old.ok,false);
    assert.equal(old.code,'stale_slot');
    assert.equal(old.fallback,scenario.ledger.fallback);
    const next=renderReply(scenario.ledger,sentence(scenario.ledger));
    assert.ok(next.ok);
    for (const l of [s.ledger,t.ledger,scenario.ledger]) {
      const attempt=buildPayload(l,{...request,permission:false});
      if (attempt.ok) deniedSends++;
      assert.equal(attempt.ok,false);
    }
    assert.equal(deniedSends,0);
    assert.ok(payload(scenario.ledger).facts.every(x=>!base.facts.some(f=>f.id===x.id)));
    return {before,old,next,deniedSends,payload:payload(scenario.ledger)};
  }
  assert.deepEqual(replay(),replay());
  const changed=run(base,null,withSession(first.context,saved.session),2);
  const r=renderReply(changed.ledger,sentence(base));
  assert.equal(r.ok,false);
  assert.equal(r.code,'stale_slot');
  assert.equal(recordTool(base,createContext(sample,{...host,owner:'other'}),2,'planJourney',{arrival:null}).ok,false);
});

test('R23 adjustments, scores, transfer cliffs, itinerary and previews carry their scope and aliases',()=>{
  const screen=more(first,'checkFeasibility',{conditions});
  assert.equal(fact(screen.ledger,'score').rendered,'25');
  assert.equal(fact(screen.ledger,'verdict').rendered,'blocked');
  const alternatives=more(screen,'listAlternatives',{conditions});
  const route=renderReply(alternatives.ledger,slot(alternatives.ledger,'best.route'));
  assert.ok(route.ok);
  assert.match(route.text,/adjusted.*356-M/);
  const delays=more(alternatives,'simulateDelays',{conditions,fragilityThresholdSeconds:300});
  assert.equal(fact(delays.ledger,'[1].original.firstBreakSeconds').rendered,'3 minutes one second');
  const draft=more(delays,'createJourney',{expectedRevision:0,requestId:'request:new'});
  const read=more(run(null,null,updated),'readItinerary');
  const lock=more(read,'lockLeg',{expectedRevision:1,requestId:'request:test',legId:'leg:intercity',
    reservation:{state:'user_says_booked',source:'policy:traveller',observedAt:null}});
  for(const s of [draft,lock]) {
    const p=payload(s.ledger);
    assert.ok(p.facts.some(f=>f.rendered==='origin'));
    assert.ok(p.facts.some(f=>f.rendered==='destination'));
    assert.ok(p.facts.some(f=>f.rendered==='leg_a'));
    assert.doesNotMatch(JSON.stringify(p),/sample:|leg:|place:|request:|galleria|christ|journey:|policy:|tripRef|reservation|lockSnapshot/i);
    for (const a of s.ledger.aliases) assert.equal(resolveAlias(s.ledger,a.alias),a.value);
    const name=renderReply(s.ledger,'From '+slot(s.ledger,s===lock?'journey.legs[0].from':'command.legs[0].from'));
    assert.ok(name.ok);
    assert.match(name.text,/Next Galleria/);
  }
});

test('R33 golden is the entire outbound object, preserves typed input and requires fresh approval',()=>{
  const golden=JSON.parse(readFileSync(new URL('./recorded-payload.json',import.meta.url),'utf8'));
  assert.deepEqual(payload(base),golden);
  assert.deepEqual(disclosureCodes,['forbidden_field','coordinate_detected','private_reference_detected','payload_not_allowlisted']);
  assert.equal(payload(base,'  Please check my bus. ').message,'  Please check my bus. ');
  for(const change of [{enabled:false},{providerApproved:false},{fieldsApproved:false},{permission:false},
    {policy:'old'},{provider:'unapproved'},{message:'x'.repeat(4097)},{extra:true}])
    assert.equal(buildPayload(base,{...request,...change}).ok,false);
  assert.equal(buildPayload(base,{}).ok,false);
});

test('A11 hostile nested tool fields and messages never reach the recording sink',()=>{
  let sends=0;
  function check(l:unknown,message:string,code:string) {
    const result=buildPayload(l,{...request,message});
    if(result.ok) sends++;
    assert.deepEqual(result,{ok:false,code});
  }
  const pair=['12.34567','34.56789'];
  for (const value of [pair.join(','),pair.join('%2C'),pair.join('%20'),JSON.stringify(pair),pair.join(' / '),pair.join(';')])
    check(base,value,'coordinate_detected');
  for(const privateText of ['sample:secret','leg:walk_start','journey:recorded','request:save','policy:traveller',
    base.planHandle,'C:\\local\\private.txt','/tmp/trip.json','https:'+'//example.invalid','Next Galleria Mall',
    'CHRIST Central Campus','owner_private','session_private','prior-journey.json'])
    check(base,privateText,'private_reference_detected');
  for (const [value,code] of [[{receipt:'private'},'forbidden_field'],[{unknown:true},'payload_not_allowlisted'],
    [{extra:pair.join('|')},'coordinate_detected'],[{extra:'sample:secret'},'private_reference_detected']] as const)
    check(poison(value),request.message,code);
  assert.equal(sends,0);
});

function poison(extra:object) {
  return {...base,calls:base.calls.map(c=>{
    if(c.result.tool!=='planJourney') return c;
    const data=c.result.data;
    return {...c,result:{...c.result,data:{...data,arrival:{...data.arrival,
      planning:{...data.arrival.planning,...extra}}}}};
  })};
}

test('R33 seeded nested injections, hidden quantities and alias collisions fail closed',()=>{
  let seed=150033;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;}
  const aliases=new Set<string>();
  for(let i=0;i<400;i++){
    const n=random();
    const reply='Take '+slot(base,'primary.route')+' '+(i%2?'x'+n:'ten')+' minutes';
    assert.equal(renderReply(base,reply).ok,false);
    let data:object={[i%2?'ownerId':'receipt']:n};
    for(let j=0;j<n%12;j++) data={nested:[data]};
    assert.equal(buildPayload(poison(data),request).ok,false);
    const a=makeAlias('leg',i);
    assert.match(a,/^leg_[a-z]+$/);
    assert.equal(aliases.has(a),false);
    aliases.add(a);
    assert.equal(resolveAlias(base,'leg_'+n),undefined);
  }
});

test('R33 production code has no console, streams, file writes or logging imports',()=>{
  const folder=new URL('../src/',import.meta.url);
  for(const file of readdirSync(folder,{recursive:true,encoding:'utf8'}).filter(v=>v.endsWith('.ts'))) {
    const source=readFileSync(new URL(file,folder),'utf8');
    assert.doesNotMatch(source,/\b(?:console|process|require|writeFileSync|appendFile|createWriteStream|logger)\b|node:(?:fs|console|process|stream|child_process)/);
  }
});

test('R23 equal route names on distinct departures have distinct option aliases and local replay place names',()=>{
  const s=run(null,'04:30:00');
  assert.equal(fact(s.ledger,'primary.route').rendered,fact(s.ledger,'backup.route').rendered);
  assert.notEqual(fact(s.ledger,'primary.route').alias,fact(s.ledger,'backup.route').alias);
  const l=more(run(null,null,updated),'readItinerary').ledger;
  const replay=must(replayView(sample)).journey.join(' ');
  for (const f of l.facts.filter(f=>f.alias==='origin'||f.alias==='destination'))
    assert.ok(replay.includes(f.rendered));
});

test('R24 bindings trace exact output spans and block numeric slot concatenation',()=>{
  const value=slot(base,'primary.departure.value');
  const two=value+':'+slot(base,'primary.gate.value');
  const r=renderReply(base,two);
  assert.equal(r.ok,false);
  assert.equal(r.code,'malformed_slot');
  const accepted=renderReply(base,sentence(base));
  assert.ok(accepted.ok);
  for(const binding of accepted.bindings) {
    const f=base.facts.find(item=>item.id===binding.id);
    assert.equal(accepted.text.slice(binding.start,binding.end),f?.rendered);
    assert.ok(base.calls.some(c=>c.call===f?.call && c.turn===f.turn));
  }
  const invalid=renderReply(base,'Arrive 05:12');
  assert.equal(invalid.ok,false);
  assert.deepEqual(invalid.spans,[{start:7,end:12}]);
});

test('R33 permission is checked for each proposed destination, and a copied ledger cannot mint a fact',()=>{
  const messages:string[]=[];
  function sink(l:unknown,props:object) {
    const r=buildPayload(l,{...request,...props});
    if (r.ok) messages.push(r.payload.message);
  }
  for(const provider of ['scripted','ollama','openai','gemini','groq']) {
    const r=buildPayload(base,{...request,provider});
    assert.ok(r.ok);
    assert.deepEqual(r.payload,payload(base));
    sink(base,{provider,permission:false});
  }
  sink({...base,facts:base.facts.map(f=>({...f,rendered:'05:12'}))},{});
  sink(JSON.parse(JSON.stringify(base)),{});
  assert.deepEqual(messages,[]);
});

test('A08 a stale plan cannot publish another result, and a fresh screen retires the previous score',()=>{
  const a=more(first,'checkFeasibility');
  const b=more(a,'checkFeasibility',{conditions},2);
  const old=renderReply(b.ledger,slot(a.ledger,'score'));
  assert.equal(old.ok,false);
  assert.equal(old.code,'stale_slot');
  const c=run(b.ledger,'04:30:01',b.context,2);
  assert.equal(recordTool(c.ledger,c.context,3,'explain',{planHandle:a.ledger.planHandle}).ok,false);
  assert.equal(recordTool(c.ledger,c.context,1,'planJourney',{arrival:null}).ok,false);
  assert.equal(recordTool(c.ledger,c.context,3,'planJourney',{arrival:'invalid'}).ok,false);
  const r=renderReply(c.ledger,'Arrive 04:55');
  assert.equal(r.ok,false);
  assert.equal(r.fallbackLabel,'what-if');
  assert.match(r.fallback??'',/one second too early/);
});

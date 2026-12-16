import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { value, rejects, wire } from '../test-support/support.mjs';

const moment = epochSeconds => ({epochSeconds});
const at = n => value(core.parseObservation(moment(n)));
const raw = (basis='observed',observedAt=null,source='sample:listing') => ({basis,source,observedAt});
const record = (...args) => value(core.parseEvidence(raw(...args)));
const service = {day:'2026-12-16',seconds:'103020'};
const exact = {kind:'exact',paise:0};

test('evidence: every basis has a distinct description and a strict round trip', () => {
  const descriptions=new Set();
  for (const basis of ['scheduled','published','observed','estimated','missing']) {
    const item=record(basis);
    assert.deepEqual(value(core.parseEvidence(wire(item))),item);
    const text=core.describeBasis(basis);
    assert.equal(typeof text,'string');
    assert.ok(text.trim() && !text.includes('\n'));
    descriptions.add(text);
    assert.equal(core.ageAt(item,null),null);
  }
  assert.equal(descriptions.size,5);
});

test('evidence: equal, future, unknown and signed epoch boundaries', () => {
  const now=record('observed',moment(42));
  assert.equal(wire(core.ageAt(now,at(42))),'0');
  assert.equal(wire(core.ageAt(now,at(43))),'1');
  assert.equal(core.ageAt(now,at(41)),null);
  assert.equal(core.ageAt(now,null),null);
  assert.equal(core.ageAt(record(),at(1)),null);
  const old=record('published',moment(Number.MIN_SAFE_INTEGER));
  assert.equal(wire(core.ageAt(old,at(Number.MAX_SAFE_INTEGER))),'18014398509481982');
});

test('evidence: aggregate keeps duplicate sources, unknowns and zero separate', () => {
  const a=record('published',moment(1),'sample:tariff');
  const b=record('observed',moment(5));
  const c=record('observed',moment(8));
  const combined=core.combineAges([b,c,a],at(8));
  assert.deepEqual(wire(combined),{
    sources:[{source:b.source,age:'3'},{source:c.source,age:'0'},{source:a.source,age:'7'}],
    oldest:'7'
  });
  for(const x of [combined,combined.sources,...combined.sources,combined.oldest]) assert.ok(Object.isFrozen(x));
  assert.equal(wire(core.combineAges([a,c,b],at(8))).oldest,'7');
  assert.equal(wire(core.combineAges([c],at(8))).oldest,'0');
  assert.deepEqual(core.combineAges([],at(8)),{sources:[],oldest:null});
  const partial=core.combineAges([a,c,b],at(6));
  assert.equal(partial.oldest,null);
  assert.deepEqual(wire(partial.sources).map(s=>s.age),['5',null,'1']);
  assert.equal(core.combineAges([record(),c],at(8)).oldest,null);
  for (const source of core.combineAges([a,c,b],null).sources) assert.equal(source.age,null);
});

test('evidence: what-if edits always carry estimated basis with unknown age', () => {
  const scenario=raw('estimated',null,'scenario:edit');
  const edit=value(core.parseLabelled({value:service,evidence:scenario},core.parseService));
  const label=core.describeLabel(edit,at(42));
  assert.deepEqual(label,{basis:'estimated',source:'scenario:edit',age:null,
    description:core.describeBasis('estimated')});
  assert.ok(Object.isFrozen(label));
  rejects(core.parseEvidence({...scenario,basis:'observed'}),'scenario_basis');
  rejects(core.parseEvidence({...scenario,observedAt:moment(0)}),'scenario_time');
});

test('evidence: input records are copied and strictly validated', () => {
  const input=raw('observed',moment(1));
  const item=value(core.parseEvidence(input));
  input.observedAt.epochSeconds=2;
  assert.equal(item.observedAt.epochSeconds,1);
  assert.ok(Object.isFrozen(item) && Object.isFrozen(item.observedAt));
  for (const bad of [null,{},[],{...input,extra:0},{basis:'observed',source:input.source}])
    rejects(core.parseEvidence(bad),'evidence_shape');
  for (const bad of [0,undefined,'unknown',service,{...moment(1),day:1}])
    rejects(core.parseEvidence({...input,observedAt:bad}),'observation_shape');
  rejects(core.parseEvidence(raw('observed',moment(0.5))),'epoch_integer');
  rejects(core.parseEvidence(raw('confirmed')),'basis');
  for(const bad of ['',null,1,'sample:','sample:'+ 'a'.repeat(65),'sample:A B','sample:abc\n',
    '0.0,0.0','https://example.invalid','user@example.invalid','policy:../file','scenario:anything'])
    rejects(core.parseEvidence(raw('observed',null,bad)),'source_ref');
  assert.equal(record('estimated',null,'policy:walk_1').source,'policy:walk_1');
});

test('evidence: labels bind validated time and money and reject contradictions', () => {
  for (const [data,basis,decode] of [
    [exact,'published',core.parseAmount],[{kind:'missing'},'missing',core.parseAmount],
    [{kind:'estimated',low:0,high:1},'estimated',core.parseAmount],
    [service,'scheduled',core.parseService],['172','estimated',core.parseSeconds]
  ]) {
    const input={value:data,evidence:raw(basis,moment(1))};
    const tagged=value(core.parseLabelled(input,decode));
    assert.ok(Object.isFrozen(tagged) && Object.isFrozen(tagged.value));
    assert.deepEqual(wire(tagged),input);
    assert.deepEqual(value(core.parseLabelled(wire(tagged),decode)),tagged);
    assert.deepEqual(wire(core.describeLabel(tagged,at(2))),{basis,source:'sample:listing',age:'1',
      description:core.describeBasis(basis)});
    assert.equal(core.describeLabel(tagged,null).age,null);
  }
  const valid={value:exact,evidence:raw()};
  for (const input of [null,{},[],{value:exact},{...valid,extra:0}])
    rejects(core.parseLabelled(input,core.parseAmount),'label_shape');
  rejects(core.parseLabelled({...valid,evidence:{}},core.parseAmount),'evidence_shape');
  rejects(core.parseLabelled({...valid,value:{...exact,paise:-1}},core.parseAmount),'paise_negative');
  for(const [data,basis,decode] of [[exact,'missing',core.parseAmount],[exact,'estimated',core.parseAmount],
    [{kind:'missing'},'published',core.parseAmount],[service,'missing',core.parseService]])
    rejects(core.parseLabelled({value:data,evidence:raw(basis)},decode),'label_basis');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { value, rejects, wire } from '../test-support/support.mjs';

const exact = paise => ({kind:'exact',paise});
const estimate = (low,high) => ({kind:'estimated',low,high});
const missing = {kind:'missing'};
const item = (name,basis,amount) => ({name,basis,amount,source:'sample:fare'});
const pub = (n,name='local') => item(name,'published',exact(n));
const obs = (n,name='operator') => item(name,'observed',exact(n));
const range = (low,high,name='estimate') => item(name,'estimated',estimate(low,high));
const absent = name => item(name,'missing',missing);
const sum = rows => value(core.sumComponents(rows));
const max = Number.MAX_SAFE_INTEGER;

test('money: recorded fares give 104500 indicative mixed paise', () => {
  const rows = [pub(4000,'metro'),obs(97000),pub(3500,'BMTC')];
  const total = sum(rows);
  assert.equal(total.kind,'complete');
  assert.equal(total.basis,'indicative-mixed');
  assert.deepEqual(total.amount,exact(104500));
  assert.deepEqual(total.contributors,rows);
  assert.deepEqual(total.missing,[]);
  assert.deepEqual(wire(total),{components:rows});
  assert.deepEqual(value(core.parseTotal(wire(total))),total);
});

test('money: numeric boundary and explicit zero', () => {
  for (const n of [0,1,max]) assert.equal(value(core.parsePaise(wire(value(core.parsePaise(n))))),n);
  for (const [bad,code] of [
    [false,'paise_type'],['0','paise_type'],[{},'paise_type'],[null,'paise_type'],[undefined,'paise_type'],
    [NaN,'paise_finite'],[Infinity,'paise_finite'],[-Infinity,'paise_finite'],[-1,'paise_negative'],
    [-0,'paise_negative'],[0.1+0.2,'paise_fraction'],[max+1,'paise_unsafe']
  ]) {
    rejects(core.parsePaise(bad),code);
    rejects(core.parseAmount(exact(bad)),code);
  }
  assert.deepEqual(sum([pub(0)]).amount,exact(0));
  assert.deepEqual(sum([absent('fee')]).amount,missing);
  assert.deepEqual(sum([pub(0),absent('fee')]).amount,exact(0));
});

test('money: exact boundary, upper-only and subtotal overflow', () => {
  assert.equal(value(core.addPaise(max,0)),max);
  assert.deepEqual(sum([pub(0),obs(max)]).amount,exact(max));
  rejects(core.addPaise(-1,0),'paise_negative');
  rejects(core.addPaise(0,'1'),'paise_type');
  rejects(core.addPaise(max,1),'paise_overflow');
  for (const rows of [[pub(max),obs(1)],[range(1,max),pub(1)],[absent('fee'),pub(1),pub(max)]])
    rejects(core.sumComponents(rows),'paise_overflow');
});

test('money: all six D08 priorities work for five components in both orders', () => {
  const a=pub(1,'a'), b=obs(2,'b'), c=range(2,4,'c'), d=absent('d'), e=absent('e');
  const rows = [
    [[absent('a'),absent('b'),absent('c'),d,e],'missing','missing',missing],
    [[a,b,c,d,e],'subtotal','estimated',estimate(5,7)],
    [[a,b,c,range(1,4,'d'),pub(2,'e')],'complete','estimated',estimate(8,13)],
    [[a,b,pub(3,'c'),obs(4,'d'),pub(5,'e')],'complete','indicative-mixed',exact(15)],
    [[b,obs(1,'a'),obs(2,'c'),obs(3,'d'),obs(4,'e')],'complete','observed',exact(12)],
    [[a,pub(1,'b'),pub(2,'c'),pub(3,'d'),pub(4,'e')],'complete','published',exact(11)]
  ];
  for (const [items,kind,basis,amount] of rows) {
    for (const inputs of [items,items.toReversed()]) {
      const total=sum(inputs);
      assert.equal(total.kind,kind);
      assert.equal(total.basis,basis);
      assert.deepEqual(total.amount,amount);
      assert.deepEqual(total.missing,inputs.filter(x=>x.basis==='missing').map(x=>x.name));
      assert.deepEqual(total.contributors,inputs.filter(x=>x.basis!=='missing'));
      assert.deepEqual(wire(total),{components:inputs});
      assert.deepEqual(value(core.parseTotal(wire(total))),total);
    }
  }
});

test('money: no evidence, collapsed intervals and tariff references', () => {
  const empty=sum([]);
  assert.equal(empty.kind,'missing');
  assert.deepEqual(empty.amount,missing);
  assert.equal(empty.basis,'missing');
  const subtotal=sum([pub(10),obs(15),absent('fee')]);
  assert.equal(subtotal.kind,'subtotal');
  assert.equal(subtotal.basis,'indicative-mixed');
  assert.deepEqual(subtotal.amount,exact(25));
  assert.deepEqual(sum([range(3,3),pub(2)]).amount,estimate(5,5));
  const timetable=item('bus','scheduled',exact(3500));
  assert.equal(sum([timetable]).basis,'published');
  assert.equal(sum([timetable]).contributors[0].basis,'scheduled');
  assert.equal(sum([timetable,obs(4)]).basis,'indicative-mixed');
});

test('money: strict cheaper only with complete, strictly separated bounds', () => {
  for (const [a,b,expected] of [
    [pub(0),obs(1),true],[pub(5),obs(5),false],[obs(5),pub(4),false],
    [range(1,2),range(2,4),false],[range(1,3),range(2,4),false],
    [range(1,2),range(3,4),true],[pub(1),range(2,2),true],[range(2,2),pub(2),false]
  ]) assert.equal(value(core.strictlyCheaper(sum([a]),sum([b]))),expected);
  const complete=sum([pub(2)]), part=sum([absent('fee'),pub(1)]), none=sum([]);
  for (const [bad,code] of [[part,'subtotal'],[none,'missing_total']]) {
    rejects(core.strictlyCheaper(bad,complete),code);
    rejects(core.strictlyCheaper(complete,bad),code);
    rejects(core.strictlyCheaper(bad,bad),code);
  }
  rejects(core.strictlyCheaper(part,none),'missing_total');
});

test('money: strict amount, component and total JSON reject ambiguous labels', () => {
  for (const raw of [missing,exact(0),estimate(2,4)]) {
    const amount=value(core.parseAmount(raw));
    assert.deepEqual(value(core.parseAmount(wire(amount))),amount);
    rejects(core.parseAmount({...raw,extra:0}),'amount_shape');
  }
  for (const bad of [{},null,false,[],{kind:'exact'},{kind:'estimated',low:2},{...missing,paise:0}])
    rejects(core.parseAmount(bad),'amount_shape');
  rejects(core.parseAmount({kind:'sold_out'}),'amount_kind');
  rejects(core.parseAmount(estimate(3,2)),'inverted_range');
  rejects(core.parseAmount(estimate(-1,0)),'paise_negative');
  rejects(core.parseAmount(estimate(1,1.5)),'paise_fraction');
  const row=pub(5);
  for (const bad of [null,{name:'x'}, {...row,extra:true},[]]) rejects(core.parseComponent(bad),'component_shape');
  for (const name of ['',null,' fee','x'.repeat(49),'x\ny'])
    rejects(core.parseComponent({...row,name}),'component_name');
  rejects(core.parseComponent({...row,source:' '}),'source_ref');
  rejects(core.parseComponent({...row,basis:'actual'}),'basis');
  for (const bad of [item('a','missing',exact(0)),item('a','estimated',exact(1)),
    item('a','observed',estimate(1,1)),item('a','published',missing),item('a','scheduled',missing)])
    rejects(core.parseComponent(bad),'amount_basis');
  rejects(core.parseComponent({...row,source:'scenario:edit'}),'scenario_basis');
  assert.deepEqual(value(core.parseComponent(wire(value(core.parseComponent(row))))),row);
  rejects(core.sumComponents({}),'components_type');
  rejects(core.sumComponents([row,pub(-1)]),'paise_negative');
  rejects(core.sumComponents(new Array(1)),'component_shape');
  for (const bad of [[],null,{}, {components:[row],amount:exact(0)}]) rejects(core.parseTotal(bad),'total_shape');
  rejects(core.parseTotal({components:'wrong'}),'components_type');
});

test('money: component data are copied and frozen, including missing names', () => {
  const inputs=[pub(1),absent('fee')];
  const total=sum(inputs);
  for (const x of [total,total.amount,total.missing,total.contributors,total.contributors[0],
    total.contributors[0].amount,total.toJSON(),total.toJSON().components])
    assert.ok(Object.isFrozen(x));
  inputs[0].amount.paise=50;
  inputs[1].name='other';
  inputs.pop();
  assert.deepEqual(wire(total),{components:[pub(1),absent('fee')]});
  assert.throws(()=>{total.contributors[0].amount.paise=42;},TypeError);
});

test('money: display uses decimal digits only, including visible paise and unknown', () => {
  for(const [amount,text] of [[exact(4000),'₹40'],[exact(97050),'₹970.50'],[exact(0),'₹0'],
    [exact(1),'₹0.01'],[exact(max),'₹90071992547409.91'],[missing,'Unknown'],
    [estimate(0,105),'₹0–₹1.05'],[estimate(1,1),'₹0.01–₹0.01']])
    assert.equal(core.formatAmount(value(core.parseAmount(amount))),text);
});

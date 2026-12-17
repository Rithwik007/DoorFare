import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, frozen, must } from '../test-support/assertions.ts';

const day = '2000-01-01';
const at = (seconds: number) => ({day,seconds:String(seconds)});
const missing = {name:'Unknown',basis:'missing',source:'sample:synthetic_cost',amount:{kind:'missing'}};
const price = (low: number, high = low) => ({
  name:'Synthetic',basis:'estimated',source:'sample:synthetic_cost',amount:{kind:'estimated',low,high}
});
const option = (slug: string, fields = {}) => ({
  alias:'sample:synthetic_'+slug,
  legs:[{day,reference:'sample:synthetic_trip_'+slug,from:'place:synthetic_a',to:'place:synthetic_b'}],
  tripIndex:0,changes:1,departure:at(100),gate:at(300),leaveBy:at(50),components:[price(10)],...fields
});
const a = option('a'), b = option('b'), c = option('c');
const rank = (...rows: unknown[]) => must(core.rankPaths(rows));

test('D10 later departure wins on earlier gate time even against fewer changes and lower price', () => {
  const result = rank(a,option('b',{departure:at(200),gate:at(250),changes:2,components:[price(20)]}),
    option('c',{gate:null,departure:at(150)}));
  frozen(result);
  assert.equal(result.earliest,a.alias);
  assert.equal(result.primary,b.alias);
  assert.equal(result.backup,a.alias);
  assert.equal(rank(option('a',{gate:null})).primary,null);
});

test('D10 changes before fares, strict fares before leave-by, unknown leave-by skips that criterion', () => {
  assert.equal(rank(option('a',{changes:2,components:[price(1)]}),b).primary,b.alias);
  assert.equal(rank(option('a',{components:[price(11)],leaveBy:at(90)}),b).primary,b.alias);
  assert.equal(rank(a,option('b',{leaveBy:at(90)})).primary,b.alias);
  const tie = rank(option('c',{leaveBy:null}),option('b',{leaveBy:at(90)}),a);
  assert.deepEqual(tie.ties,[a.alias,b.alias,c.alias]);
  assert.equal(tie.substantiveTie,true);
  assert.equal(tie.primary,a.alias);
  assert.equal(tie.backup,b.alias);
  assert.equal(tie.backupTie,true);
});

test('D10 touching, overlapping, missing and subtotal fares never establish a cheaper journey', () => {
  for (const components of [[price(10,20)],[price(9,12)],[missing],[price(1),missing],[price(20),missing]]) {
    const other = option('b',{components});
    assert.deepEqual(rank(other,a).ties,[a.alias,b.alias]);
    assert.deepEqual(rank(a,other),rank(other,a));
  }
});

test('D10 simultaneous elimination and a fresh comparison for backup are permutation independent', () => {
  const low = option('a',{components:[price(1,4)]});
  const mid = option('b',{components:[price(4,6)]});
  const high = option('c',{components:[price(5,8)],leaveBy:at(95)});
  const result = rank(high,mid,low);
  assert.deepEqual(result.ties,[a.alias,b.alias]);
  assert.equal(result.backup,c.alias);
  for (const rows of [[mid,low,high],[low,high,mid],[high,low,mid],[mid,high,low],[low,mid,high]])
    assert.deepEqual(rank(...rows),result);
});

test('D10 paths collapse by dated references and endpoints, preserve evidence and exclude the winning trip', () => {
  const duplicate = {...a,alias:b.alias};
  assert.equal(rank(a,duplicate).backup,null);
  const changed = {...duplicate,gate:at(310)};
  const result = rank(changed,c,a);
  assert.deepEqual(result,rank(a,c,changed));
  assert.equal(result.primary,c.alias);
  assert.deepEqual(result.conflicts,[{kind:'conflicting_evidence',aliases:[a.alias,b.alias]}]);
  const shifted = {...duplicate,legs:a.legs.map(l => ({...l,to:'place:synthetic_c'}))};
  assert.deepEqual(rank(a,shifted).ties,[a.alias,b.alias]);
  assert.equal(rank(a,shifted).backup,null);
  const tomorrow = '2000-01-02';
  const otherDay = {...duplicate,legs:a.legs.map(l => ({...l,day:tomorrow})),
    departure:{...at(100),day:tomorrow},gate:{...at(300),day:tomorrow}};
  assert.equal(rank(a,otherDay).backup,b.alias);
  bad(core.rankPaths([a,a]),'invalid_path');
  bad(core.rankPaths([{...a,gate:at(90)}]),'invalid_path');
});

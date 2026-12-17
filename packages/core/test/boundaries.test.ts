import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';
import { sampleText } from '../test-support/sample.ts';
import { spawnSync } from 'node:child_process';

test('SAMPLE reporter suppresses the full stream on a blocked diagnostic or empty run', () => {
  for (const diagnostic of [true,false]) {
    const script = [
      "import report from './tools/private-reporter.mjs'",
      "const message = ['routing','openstreetmap','de'].join('.')",
      "const event = {type:'test:diagnostic',data:{nesting:0,message}}",
      'for await (const line of report('+(diagnostic?'[event]':'[]')+')) process.stdout.write(line)'
    ].join('\n');
    const run = spawnSync(process.execPath,['--input-type=module'],{input:script,encoding:'utf8'});
    assert.equal(run.status,1,'unsafe or missing output must fail closed');
    assert.ok(run.stdout === 'Privacy check failed. Test output withheld.\n');
    assert.ok(run.stderr === '');
  }
});

test('SAMPLE reject broken pointer, detached identity, missing observation, malformed fields and time reversal', () => {
  const raw = JSON.parse(sampleText);
  const m = raw.metro, b = raw.intercity;
  const reject = (patch: object, reason: string) => bad(core.parseSample({...raw,...patch}),reason);
  reject({aliases:[]},'sample_alias');
  reject({aliases:[{...raw.aliases[0],pointer:'/other'},...raw.aliases.slice(1)]},'sample_alias');
  reject({metro:{...m,extra:0}},'sample_metro');
  reject({metro:{...m,departure:m.arrival}},'sample_time');
  reject({metro:{...m,arrival:'18:00:00'}},'sample_time');
  reject({intercity:{...b,identity:m.identity}},'sample_identity');
  reject({intercity:{...b,displayedSeatsUnverified:null}},'sample_intercity');
  reject({intercity:{...b,fare:null}},'sample_fare');
  reject({intercity:{...b,listing:102600}},'sample_time');
  reject({intercity:{...b,observedAt:null}},'sample_observation');
  reject({intercity:{...b,observedAt:{epochSeconds:1.5}}},'sample_observation');
  reject({onward:[{...raw.onward[0],alias:0},...raw.onward.slice(1)]},'sample_alias');
});

test('D06 first-mile underflow, missed metro and impossible terminal connection cannot produce a journey', () => {
  const raw = JSON.parse(sampleText);
  function altered(patch: object) {
    return must(core.parseSample({...raw,walks:{...raw.walks,...patch}}));
  }
  bad(core.plan(altered({start:86400})),'underflow');
  bad(core.plan(altered({start:18})),'missed_feeder');
  bad(core.plan(altered({metro:86400})),'missed_intercity');
  bad(core.plan(sample,null,'other'),'arrival_sources');
  const schedule = {day:sample.day,seconds:'103020'};
  const out = {day:sample.dropDay,seconds:'17700'};
  bad(core.assessConnection(altered({transfer:901}),schedule,'days:1111111',out,
    {...out,seconds:'19148'}),'transfer_walk_exceeds_allowance');
  assert.equal(must(core.assessConnection(sample,schedule,'days:1111111',out,
    {...out,seconds:'100000'})).reason,'invalid');
});

test('D07 a valid scenario supplies a hypothesis when neither schedule participates', () => {
  const result = must(core.plan(sample,'04:30','none'));
  assert.equal(result.arrival.mode,'scenario');
  assert.equal(result.arrival.listing,null);
  assert.equal(result.arrival.timetable,null);
  assert.equal(result.arrival.disagreement,null);
  assert.equal(result.arrival.planning?.evidence.source,'scenario:edit');
  assert.equal(result.primary?.alias,'sample:onward_00');
  assert.equal(must(core.plan(sample,null,'none')).status,'unresolved_arrival');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';
import { wire } from '../test-support/assertions.ts';
import { create, lock, replace, send } from '../test-support/commands.ts';
import { bus, walk, time } from '../test-support/legs.ts';
import { c, verified } from '../test-support/identities.ts';

test('R16 every untouched leg field survives creation, another replacement, another lock and JSON', () => {
  const d = 'place:synthetic_d';
  const second = {...bus(),id:'leg:synthetic_later',from:c,to:d,
    identity:{...verified(c,d),trip:'trip:synthetic_later'},departure:time('105000'),arrival:time('109000')};
  for (const tracked of [bus(),{...bus(),seller:'seller:synthetic_agent'}]) {
    const one = send(core.newSession(),create([tracked,walk(),second]));
    const two = send(one.session,replace(1,'request:synthetic_other',{...walk(),provider:'label:synthetic_other'}));
    const three = send(two.session,lock(2,'request:synthetic_elsewhere',second.id));
    for (const [i,state] of [one,two,three].entries()) {
      const current = state.response.currentJourney;
      assert.ok(current && state.response.outcome === 'applied');
      assert.equal(current.revision,i+1);
      assert.deepEqual(wire(current.legs[0]),tracked);
      const restored = must(core.parseJourney(wire(current)));
      assert.deepEqual(wire(restored.legs[0]),tracked);
      assert.equal(restored.revision,i+1);
      assert.equal(restored.legs[1]?.provider,i === 0 ? 'label:synthetic_walk' : 'label:synthetic_other');
      assert.equal(Boolean(restored.legs[2]?.lock),i === 2);
      assert.deepEqual(restored,current);
    }
    assert.equal(three.response.currentJourney?.legs[0],one.response.currentJourney?.legs[0]);
  }
});

test('A05-core pinned overnight service and both recommendations across the one-second boundary', () => {
  const built = must(core.assembleSample(sample,'journey:sample','request:sample'));
  const leg = built.journey.legs[3];
  assert.ok(leg?.departure && leg.arrival);
  assert.equal(leg.departure.value.day,'2026-12-16');
  assert.equal(leg.arrival.value.day,'2026-12-16');
  assert.equal(core.formatElapsed(leg.arrival.value.seconds),'28:37:00');
  assert.deepEqual(must(core.renderService(leg.arrival.value)),
    {day:'2026-12-17',hour:4,minute:37,second:0,dayOffset:1,label:'next day'});
  for (const [edit,departure,gate] of [['04:30:00','04:45:00','05:12:00'],['04:30:01','04:55:00','05:22:00'],
    ['04:37:00','04:55:00','05:22:00'],[null,'04:55:00','05:22:00']] as const) {
    const result = must(core.plan(sample,edit));
    assert.ok(result.primary);
    assert.equal(result.allowance.value.toJSON(),'900');
    assert.equal(result.primary.route,'KBS-3A');
    assert.equal(core.formatElapsed(result.primary.departure.value.seconds),departure);
    assert.equal(core.formatElapsed(result.primary.gate.value.seconds),gate);
  }
});

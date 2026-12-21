import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listContinuations, simulateDelays } from '../src/index.ts';
import { checkRecord, must, recorded, sample } from '../test-support/evidence.ts';
import { conditions } from '../test-support/screening.ts';

const { journey } = recorded;
test('R25 zero delay uses the full conditioned timetable and matches the one-second miss here', () => {
  const before = must(listContinuations(journey, sample));
  const result = must(listContinuations(journey, sample, { conditions }));
  assert.equal(before.best?.departure.seconds, '17700');
  assert.equal(result.ready.seconds, '104262');
  assert.equal(result.slackSeconds, '-162');
  assert.equal(result.best?.departure.seconds, '18000');
  assert.equal(result.best?.route, '356-M');
  assert.equal(result.best?.gateArrival.seconds, '19577');
  assert.equal(result.alternatives[0]?.departure.seconds, '18300');
  assert.equal(result.alternatives.length, 39);
  const second = must(simulateDelays(journey, sample, { conditions, fragilityThresholdSeconds: 0 }))[1];
  const offset = second?.adjusted?.results[0];
  assert.deepEqual(result.best, { ...offset?.continuation, gateArrival: offset?.gateArrival });
  checkRecord(result);
});
test('R25 exact readiness holds at zero even when one second later misses, and exhaustion stays missing', () => {
  const edge = must(listContinuations(journey, sample, { edit: '04:30:00' }));
  assert.equal(edge.best?.departure.seconds, '17100');
  assert.equal(edge.slackSeconds, '0');
  assert.equal(must(listContinuations(journey, sample, { edit:'05:00:00', conditions })).best?.departure.seconds, '19500');
  for (const edit of ['08:00:00','08:00:01']) {
    const none = must(listContinuations(journey, sample, { edit, conditions }));
    assert.equal(none.best,null);
    assert.deepEqual(none.alternatives,[]);
    assert.equal(none.code,'missing_continuation');
  }
  assert.deepEqual(listContinuations(journey,sample,{conditions:[{}]}), {ok:false,error:'unsupported_condition'});
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSeconds, plan, renderService, seconds } from '@doorfare/core';
import type { PlanResult, ServiceInstant } from '@doorfare/core';
import {
  continuationCodes, defaultDelayOffsets, defaultFragility, delayKinds, simulateDelays, transferRecords
} from '../src/index.ts';
import { checkRecord, must, recorded, sample } from '../test-support/evidence.ts';
import { conditions } from '../test-support/screening.ts';

const { journey } = recorded;
const defaults = { fragilityThresholdSeconds: defaultFragility.seconds };
const run = (edit: string | null, offsets: number[], threshold = 0) =>
  must(simulateDelays(journey, sample, { edit, offsets, fragilityThresholdSeconds: threshold }));
function second(edit: string | null, offsets: number[], threshold = 0) {
  const row = run(edit, offsets, threshold)[1];
  assert.ok(row);
  return row.original;
}
const shift = (t: ServiceInstant, n: number) => addSeconds(t, must(seconds(n)));
function wall(t: ServiceInstant) {
  const { day, hour, minute, second } = must(renderService(t));
  assert.equal(day, sample.dropDay);
  return [hour, minute, second].map(n => String(n).padStart(2, '0')).join(':');
}

test('R25 recorded transfers keep the selected bus until the exact first break', () => {
  const matrix = must(simulateDelays(journey, sample, defaults));
  const [metro, bus] = matrix;
  assert.ok(metro && bus);
  assert.deepEqual(matrix.map(t => t.transferId),
    ['leg:metro>leg:intercity', 'leg:intercity>leg:onward']);
  assert.deepEqual(defaultDelayOffsets, [1, 300, 900, 1800]);
  assert.equal(defaultFragility.label, 'assumed');
  assert.ok(matrix.every(t => t.adjusted === null));
  assert.equal(metro.original.slackSeconds, '3574');
  assert.equal(metro.original.firstBreakSeconds, '3575');
  assert.equal(metro.original.firstTestedBreakSeconds, null);
  assert.equal(metro.original.fragile, false);
  assert.deepEqual(metro.original.results.map(r => r.slackSeconds), ['3573','3274','2674','1774']);
  for (const r of metro.original.results) {
    assert.equal(r.kind, 'holds');
    assert.equal(r.code, 'not_needed');
    assert.equal(r.gateDelaySeconds, '0');
    assert.equal(r.gateArrival?.seconds, '19320');
  }
  // 04:55 - 04:37 - 900 = 180. The gate baseline is 05:22 (19320 seconds).
  // Each later bus adds its own stop arrival plus the unchanged 172 second final walk.
  assert.deepEqual([bus.original.slackSeconds, bus.original.firstBreakSeconds,
    bus.original.firstTestedBreakSeconds, bus.original.fragile], ['180','181',300,true]);
  assert.deepEqual(bus.original.results.map(r => [r.delaySeconds,r.slackSeconds,r.kind,
    r.continuation?.route ?? null,r.continuation?.departure.seconds ?? null,r.gateArrival?.seconds,r.gateDelaySeconds]), [
    [1,'179','holds',null,null,'19320','0'],
    [300,'-120','breaks','356-M','18000','19577','257'],
    [900,'-720','breaks','KBS-3C','18600','20221','901'],
    [1800,'-1620','breaks','346-C','19500','20865','1545']
  ]);
  checkRecord(matrix);
});

test('R25 exact equality, plus one, zero slack, fragility threshold and offset order', () => {
  for (const edit of ['04:30:00','05:00:00']) {
    const row = second(edit, [1]);
    assert.deepEqual([row.slackSeconds,row.firstBreakSeconds,row.fragile,row.results[0]?.kind],
      ['0','1',true,'breaks']);
  }
  const edge = second('04:30:01', [900, 599, 600, 1], 599);
  assert.equal(edge.fragile, true);
  assert.equal(second('04:30:01',[1],598).fragile, false);
  assert.equal(edge.firstBreakSeconds, '600');
  assert.equal(edge.firstTestedBreakSeconds, 600);
  assert.deepEqual(edge.results.map(r => [r.delaySeconds,r.kind,r.slackSeconds]), [
    [900,'breaks','-301'],[599,'holds','0'],[600,'breaks','-1'],[1,'holds','598']
  ]);
  assert.deepEqual(second(null,[180,181]).results.map(r => r.slackSeconds), ['0','-1']);
});

test('R25 metro break has no replacement and cannot shift an independent downstream calculation', () => {
  const [metro, bus] = run(null, [3574,3575]);
  assert.ok(metro && bus);
  assert.deepEqual(metro.original.results.map(r => [r.code,r.slackSeconds,r.gateDelaySeconds]),
    [['not_needed','0','0'],['missing_continuation','-1',null]]);
  assert.equal(bus.original.results[1]?.slackSeconds, '-3395');
  assert.equal(bus.original.results[1]?.code, 'found');
});

test('R25 no baseline selection and exhaustion of the retained sample keep unknowns explicit', () => {
  const none = second('08:00:01',[1,300]);
  assert.deepEqual([none.status,none.slackSeconds,none.firstBreakSeconds], ['missing_continuation',null,'0']);
  const late = second('08:00:00',[1,86400]);
  for (const r of [...none.results,...late.results]) {
    assert.deepEqual([r.kind,r.code,r.continuation,r.gateArrival,r.gateDelaySeconds],
      ['breaks','missing_continuation',null,null,null]);
  }
  assert.equal(late.results[1]?.slackSeconds,'-86400');
  assert.equal(none.results[0]?.slackSeconds,null);
});

test('R25 paired conditions consume 342 seconds once and search beyond the original backup', () => {
  const options = { ...defaults, conditions };
  const [metro, bus] = must(simulateDelays(journey, sample, options));
  assert.ok(metro?.adjusted && bus?.adjusted);
  assert.equal(metro.adjusted.firstBreakSeconds,'3421');
  assert.equal(metro.adjusted.slackSeconds,'3420');
  assert.equal(bus.original.firstBreakSeconds,'181');
  assert.equal(bus.adjusted.allowanceSeconds,'1242');
  assert.equal(bus.adjusted.slackSeconds,'-162');
  assert.equal(bus.adjusted.status,'broken');
  assert.equal(bus.adjusted.firstBreakSeconds,'0');
  assert.deepEqual(bus.adjusted.results.map(r => [r.slackSeconds, r.continuation?.departure.seconds,
    r.gateArrival?.seconds, r.gateDelaySeconds]), [
    ['-163','18000','19577','257'],['-462','18300','19920','600'],
    ['-1062','18900','20305','985'],['-1962','19800','21205','1885']
  ]);
  const row = must(simulateDelays(journey, sample, { ...options, edit:'04:30:01', offsets:[257,258] }))[1];
  assert.equal(row?.adjusted?.firstBreakSeconds,'258'); // 600 - 342
  assert.deepEqual(row?.adjusted?.results.map(r => r.kind),['holds','breaks']);
  const end = must(simulateDelays(journey, sample, { ...options, edit:'08:00:00' }))[1];
  assert.ok(end?.adjusted?.results.every(r => r.code === 'missing_continuation'));
});

test('R25 planner agrees on each held selection, replacement and gate across 400 seeded delays', () => {
  let seed = 130025;
  for (const edit of [null,'04:30:00','04:30:01','05:00:00','07:59:59']) {
    const view = must(plan(sample, edit));
    const input = view.arrival.planning?.value, selected = view.primary;
    assert.ok(input && selected);
    // Zero is the baseline, not an offset. Include both ends of the 0..7200 range.
    const same = must(plan(sample, wall(shift(input,0)))).primary;
    assert.equal(same?.alias, selected.alias);
    const offsets = new Set([1,300,900,1800,7200]);
    while (offsets.size < 80) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      offsets.add(1 + seed % 7200);
    }
    const row = second(edit,[...offsets]);
    assert.equal(row.results.length,80);
    assert.ok(row.slackSeconds !== null);
    const slack = Number(row.slackSeconds);
    assert.equal(row.firstBreakSeconds,String(slack+1));
    for (const r of row.results) {
      const next: PlanResult['primary'] = must(plan(sample, wall(shift(input,r.delaySeconds)))).primary;
      const held = r.kind === 'holds';
      assert.equal(held, r.delaySeconds <= slack);
      assert.equal(r.slackSeconds,String(slack - r.delaySeconds));
      assert.equal(held, next?.alias === selected.alias);
      assert.ok(delayKinds.includes(r.kind) && continuationCodes.includes(r.code));
      if (!next) {
        assert.equal(r.code,'missing_continuation');
        assert.equal(r.gateArrival,null);
        continue;
      }
      assert.ok(r.gateArrival);
      assert.equal(r.gateArrival.day,next.gate.value.day);
      assert.equal(r.gateArrival.seconds,next.gate.value.seconds.toJSON());
      assert.equal(r.gateDelaySeconds,String(Number(next.gate.value.seconds.toJSON()) - Number(selected.gate.value.seconds.toJSON())));
      if (held) assert.equal(r.continuation,null);
      else {
        assert.ok(r.continuation);
        assert.equal(r.code,'found');
        assert.equal(sample.onward[r.continuation.optionId - 1]?.identity.reference,next.alias);
        assert.equal(r.continuation.route,next.route);
        assert.equal(r.continuation.departure.seconds,next.departure.value.seconds.toJSON());
      }
    }
  }
});

test('R25 invalid offsets, threshold and conditions are rejected explicitly', () => {
  for (const [offsets, error] of [
    [[0], 'offset_not_positive'], [[-1], 'offset_not_positive'], [[1.5], 'offset_not_integer'],
    [[NaN], 'offset_not_integer'], [[2 ** 53], 'offset_not_integer'], [[1,2,1], 'duplicate_offset']
  ] as const) assert.deepEqual(simulateDelays(journey,sample,{ ...defaults, offsets }), { ok:false,error });
  for (const fragilityThresholdSeconds of [NaN,-1,-0,0.5])
    assert.deepEqual(simulateDelays(journey,sample,{ fragilityThresholdSeconds }),{ ok:false,error:'invalid_threshold' });
  assert.deepEqual(simulateDelays(journey,sample,{ ...defaults,conditions:[{ kind:'other' }] }),
    { ok:false,error:'unsupported_condition' });
  assert.deepEqual(simulateDelays(journey,sample,{ ...defaults,edit:'25:00:00' }), plan(sample,'25:00:00'));
});

test('R25 simulation preserves inputs and Task 9 records, returns frozen public JSON in caller order', () => {
  const options = { ...defaults, offsets:[7200,1,2], conditions:structuredClone(conditions) };
  const records = must(transferRecords(journey,sample));
  const before = JSON.stringify([journey,records,options]);
  const result = must(simulateDelays(journey,sample,options));
  assert.deepEqual(result,must(simulateDelays(journey,sample,options)));
  assert.deepEqual(records,must(transferRecords(journey,sample)));
  assert.equal(JSON.stringify([journey,records,options]),before);
  assert.equal(Object.isFrozen(options.offsets),false);
  assert.deepEqual(result[1]?.adjusted?.results.map(r=>r.delaySeconds),[7200,1,2]);
  checkRecord(records);
  checkRecord(result);
});

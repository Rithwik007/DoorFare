import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adjustTransfers, assumedTransferRules as rules, transferRecords } from '../src/index.ts';
import { checkRecord, must, recorded, sample } from '../test-support/evidence.ts';

const rows = must(transferRecords(recorded.journey, sample));
const luggage = { kind: 'luggage', label: 'carried' };
const rain = { kind: 'weather', label: 'rain' };
const night = { kind: 'late_night', enabled: true };
const pace = (n: number, d: number) => ({ kind: 'pace', multiplier: [n, d] });
const combined = [luggage, rain, night, pace(11, 10)];

function run(inputs: readonly unknown[], source = rows) {
  return must(adjustTransfers(source, inputs, rules));
}

function onward(inputs: readonly unknown[], source = rows) {
  const result = run(inputs, source)[1];
  assert.ok(result);
  return result;
}

function unchanged(inputs: readonly unknown[], reason: string) {
  const results = run(inputs);
  assert.deepEqual(results.map(result => result.original), rows);
  for (const row of results) {
    assert.equal(row.reason, reason);
    assert.equal(row.adjustedWalkSeconds, row.original.walk.seconds);
    assert.equal(row.adjustedAllowanceSeconds, row.original.allowance.seconds);
    assert.equal(row.adjustedSlackSeconds, row.original.slackSeconds);
    assert.equal(row.feasible, row.original.feasible);
    assert.equal(row.deltaSeconds, '0');
    assert.equal(row.evidence, null);
    assert.equal(row.changes.length, inputs.length);
    assert.ok(row.changes.every(change => change.deltaSeconds === '0'));
  }
  checkRecord(results);
}

test('R27 no_conditions preserves every Task 9 field without inferring late night', () => {
  unchanged([], 'no_conditions');
  assert.deepEqual(run(combined, []), []);
});

test('R27 applied shows each supplied rule alone and distinguishes neutral inputs from absence', () => {
  for (const [condition, id, walk, delta] of [
    [luggage, 'luggage_carried', 538, 79], [rain, 'weather_rain', 587, 128],
    [{ kind: 'weather', label: 'heat' }, 'weather_heat', 538, 64],
    [night, 'late_night_on', 489, 60], [pace(11, 10), 'pace', 538, 49],
    [{ kind: 'luggage', label: 'none' }, 'luggage_none', 489, 0],
    [{ kind: 'weather', label: 'dry' }, 'weather_dry', 489, 0],
    [{ kind: 'late_night', enabled: false }, 'late_night_off', 489, 0],
    [pace(1, 1), 'pace', 489, 0]
  ] as const) {
    const row = onward([condition]);
    assert.equal(row.reason, 'applied');
    assert.equal(row.adjustedWalkSeconds, String(walk));
    assert.equal(row.deltaSeconds, String(delta));
    assert.equal(row.adjustedAllowanceSeconds, String(900 + delta));
    assert.equal(row.changes[0]?.ruleId, id);
    assert.equal(row.changes[0]?.label, 'assumed');
    assert.deepEqual(row.evidence, { basis: 'estimated', source: 'assumed', version: 1, age: null });
  }
});

test('R36 pace replaces 489 inside 900 exactly once and rounds any fraction upward', () => {
  const row = onward([pace(11, 10)]);
  assert.equal(row.adjustedAllowanceSeconds, '949'); // 900 - 489 + ceil(537.9)
  assert.deepEqual(row.changes[0]?.multiplier, [11, 10]);
  const m = Number.MAX_SAFE_INTEGER;
  assert.equal(onward([pace(m, m - 1)]).adjustedWalkSeconds, '490');
});

test('R36 04:37 pace boundary includes equality and rejects one second beyond', () => {
  // 180 seconds spare. ceil(489 * p) <= 489 + 180 = 669 iff p <= 669/489 = 223/163.
  // Add one to the numerator on the 489 axis for a 670 second walk.
  for (const [p, walk, slack, ok] of [
    [pace(223, 163), '669', '0', true], [pace(670, 489), '670', '-1', false]
  ] as const) {
    const row = onward([p]);
    assert.equal(row.original.slackSeconds, '180');
    assert.equal(row.adjustedWalkSeconds, walk);
    assert.equal(row.adjustedSlackSeconds, slack);
    assert.equal(row.feasible, ok);
  }
});

test('R27 combined rules check the selected departure in all five scenarios, including no selection', () => {
  // 489 * 11/10 * 6/5 * 11/10 = 710.028. Round once to 711 and add 411 + 120.
  for (const [edit, before, after] of [
    ['04:30:00', '0', '-342'], ['04:30:01', '599', '257'], ['04:37:00', '180', '-162'],
    ['05:00:00', '0', '-342'], ['08:00:01', null, null]
  ] as const) {
    const source = must(transferRecords(recorded.journey, sample, edit));
    const row = onward(combined, source);
    assert.equal(row.original.slackSeconds, before);
    assert.equal(row.adjustedWalkSeconds, '711');
    assert.equal(row.adjustedAllowanceSeconds, '1242');
    assert.equal(row.deltaSeconds, '342');
    assert.equal(row.adjustedSlackSeconds, after);
    assert.equal(row.feasible, after === '257');
    if (before === '0') {
      const one = onward([pace(490, 489)], source);
      assert.equal(one.adjustedSlackSeconds, '-1');
      assert.equal(one.feasible, false);
    }
    if (before === '599') assert.equal(row.original.lastMissed?.slackSeconds, '-1');
    if (before === null) assert.equal(row.original.departure, null);
  }
});

test('R27 terminal slack is positive but the reporting cutoff stays unknown', () => {
  const row = run(combined)[0];
  assert.ok(row);
  assert.equal(row.original.walk.seconds, '74');
  assert.equal(row.original.slackSeconds, '3574');
  assert.equal(row.adjustedWalkSeconds, '108');
  assert.equal(row.adjustedAllowanceSeconds, '228');
  assert.equal(row.adjustedSlackSeconds, '3420');
  assert.equal(row.feasible, true);
  assert.equal(row.reportingCutoff, 'unknown');
});

test('R27 aggregate caps apply to the walk product and extra buffer only, using supplied rules', () => {
  const custom = { ...rules, version: 2, maxAddedBufferSeconds: 90 };
  const row = must(adjustTransfers(rows, [luggage, rain, night, pace(3, 2)], custom))[1];
  assert.ok(row);
  assert.equal(row.evidence?.version, 2);
  assert.equal(row.adjustedWalkSeconds, '734'); // ceil(489 * 3/2)
  assert.equal(row.adjustedAllowanceSeconds, '1235'); // 734 + 411 + 90
  assert.deepEqual(row.changes.map(c => c.deltaSeconds), ['79', '138', '30', '88']);
  const entries = { ...rules.entries, weather_rain: { ...rules.entries.weather_rain, bufferSeconds: 12 } };
  assert.equal(must(adjustTransfers(rows, [rain], { ...rules, entries }))[1]?.deltaSeconds, '110');
});

test('R27 unsupported_condition rejects the set and never echoes arbitrary input', () => {
  for (const input of [{ kind: 'weather', label: 'sample:private' }, { kind: 'unknown' },
    { kind: 'luggage', label: 'other' }, { kind: 'late_night', enabled: 'yes' }, null]) {
    unchanged([input, pace(11, 10)], 'unsupported_condition');
  }
  const changes = onward([luggage, { kind: 'weather', label: 'unknown' }]).changes;
  assert.equal(changes[1]?.ruleId, null);
  assert.equal(changes[1]?.issue, 'unsupported_condition');
});

test('R27 duplicate_condition rejects a repeated kind even with different labels', () => {
  const inputs = [night, rain, { kind: 'weather', label: 'heat' }];
  unchanged(inputs, 'duplicate_condition');
  assert.deepEqual(run(inputs), run(inputs.toReversed()));
});

test('R36 out_of_range rejects invalid fractions, excessive pace and invalid rule data', () => {
  for (const p of [pace(151, 100), pace(1, 0), pace(2, -1), pace(1.5, 1),
    pace(Infinity, 1), pace(2 ** 53, 1), { kind: 'pace', multiplier: [1] }]) {
    unchanged([p, rain], 'out_of_range');
  }
  for (const bufferSeconds of [121, 0.5, NaN]) {
    const entries = { ...rules.entries, weather_rain: { ...rules.entries.weather_rain, bufferSeconds } };
    const result = must(adjustTransfers(rows, [rain], { ...rules, entries }));
    assert.ok(result.every(row => row.reason === 'out_of_range' && row.deltaSeconds === '0'));
  }
});

test('R36 lowers_allowance rejects a faster pace even when another rule would offset it', () => {
  unchanged([night, pace(99, 100)], 'lowers_allowance');
  const entries = { ...rules.entries, late_night_on: { ...rules.entries.late_night_on, bufferSeconds: -1 } };
  const row = must(adjustTransfers(rows, [night], { ...rules, entries }))[1];
  assert.equal(row?.reason, 'lowers_allowance');
  assert.equal(row?.deltaSeconds, '0');
});

function orders<T>(xs: readonly T[]): T[][] {
  return xs.length === 0 ? [[]] : xs.flatMap((x, i) =>
    orders(xs.filter((_, j) => j !== i)).map(suffix => [x, ...suffix]));
}

test('R27 all 24 orders agree, records are frozen JSON and caller inputs remain untouched', () => {
  const inputs = structuredClone(combined);
  const before = JSON.stringify([rows, inputs, rules]);
  const result = run(inputs);
  const variants = orders(inputs);
  assert.equal(variants.length, 24);
  for (const order of variants) assert.deepEqual(run(order), result);
  checkRecord(result);
  assert.equal(JSON.stringify([rows, inputs, rules]), before);
  assert.equal(Object.isFrozen(inputs), false);
  const caller = pace(5, 4);
  const changes = onward([caller]).changes;
  caller.multiplier[0] = 2;
  assert.deepEqual(changes[0]?.multiplier, [5, 4]);
});

test('R27 seeded 500 sets preserve exact slack, sign, delta sums, monotonicity and order', () => {
  let seed = 110027;
  const pick = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * limit);
  };
  for (let i = 0; i < 500; i++) {
    const d = pick(500) + 1, n = d + pick(Math.floor(d / 2) + 1);
    const candidates = [luggage, pick(2) ? rain : { kind: 'weather', label: 'heat' }, night, pace(n, d)];
    const conditions = candidates.filter(() => pick(3) > 0);
    const result = run(conditions);
    assert.deepEqual(result, run(conditions.toReversed()));
    for (const [index, row] of result.entries()) {
      const before = Number(row.original.slackSeconds), after = Number(row.adjustedSlackSeconds);
      const delta = Number(row.deltaSeconds);
      assert.equal(row.reason, conditions.length ? 'applied' : 'no_conditions');
      assert.ok(delta >= 0);
      assert.equal(after, before - delta);
      assert.equal(row.feasible, after >= 0);
      assert.equal(row.changes.reduce((sum, c) => sum + Number(c.deltaSeconds), 0), delta);
      assert.equal(Number(row.adjustedAllowanceSeconds) - Number(row.original.allowance.seconds), delta);
      for (let j = 0; j < conditions.length; j++) {
        const fewer = run(conditions.filter((_, k) => k !== j))[index];
        assert.ok(fewer && Number(fewer.adjustedSlackSeconds) >= after);
      }
    }
  }
});

test('R36 out_of_range keeps invalid signed zero out of JSON and checks supplied bounds', () => {
  unchanged([pace(-0, 1)], 'out_of_range');
  const inverted = { ...rules, minPace: rules.maxPace, maxPace: rules.minPace };
  assert.equal(must(adjustTransfers(rows, [pace(1, 1)], inverted))[1]?.reason, 'out_of_range');
  const entries = { ...rules.entries, late_night_on: { ...rules.entries.late_night_on, multiplier: rules.maxPace } };
  assert.equal(must(adjustTransfers(rows, [night], { ...rules, entries }))[1]?.reason, 'out_of_range');
});

test('R27 malformed transfer arithmetic returns an input error without inventing slack', () => {
  const row = rows[1];
  assert.ok(row?.departure);
  for (const bad of [
    { ...row, allowance: { ...row.allowance, seconds: '488' } },
    { ...row, arrival: { ...row.arrival, seconds: '-1' } },
    { ...row, departure: { ...row.departure, seconds: 'unknown' } }
  ]) {
    assert.deepEqual(adjustTransfers([bad], combined, rules), { ok: false, error: 'invalid_transfer' });
  }
});

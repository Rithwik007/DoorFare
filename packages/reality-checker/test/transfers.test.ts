import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as core from '@doorfare/core';
import { transferRecords } from '../src/index.ts';

function must<T>(result: core.Result<T, string>): T {
  if (!result.ok) assert.fail(result.error);
  return result.value;
}

const sample = must(core.parseSample(JSON.parse(
  readFileSync(new URL('../../../sample/doorfare-sample.json', import.meta.url), 'utf8')
)));
const { journey } = must(core.assembleSample(sample, 'journey:transfer', 'request:recorded'));
const recorded = JSON.stringify(journey);
const check = (edit: string | null = null) => must(transferRecords(journey, sample, edit));

function label(reading: core.Labelled<core.ServiceInstant | core.Seconds>) {
  const { basis, source } = reading.evidence;
  return { basis, source: core.sourceName(source), age: null };
}

function time(reading: core.Labelled<core.ServiceInstant>) {
  return { day: reading.value.day, seconds: reading.value.seconds.toJSON(), ...label(reading) };
}

function duration(reading: core.Reading<core.Seconds>) {
  return { seconds: reading.value.toJSON(), ...label(reading) };
}

// Independent check against core's public planner facts, including the last rejected departure.
function expected(view: core.PlanResult) {
  const { first, intercityDeparture, allowance, transferWalk } = view;
  const { arrival, primary, missed } = core.explainPlan(sample, view).connection.facts;
  assert.ok(arrival);
  return [
    {
      id: 'leg:metro>leg:intercity', fromLegId: 'leg:metro', toLegId: 'leg:intercity',
      arrival: time(first.metroArrival), departure: time(intercityDeparture),
      walk: duration(first.postWalk), allowance: duration(first.postWalk),
      slackSeconds: '3574', feasible: core.canTransfer(first.metroArrival.value, first.postWalk.value, intercityDeparture.value), lastMissed: null
    },
    {
      id: 'leg:intercity>leg:onward', fromLegId: 'leg:intercity', toLegId: 'leg:onward',
      arrival: time(arrival), departure: primary ? time(primary.departure) : null,
      walk: duration(transferWalk), allowance: duration(allowance),
      slackSeconds: primary?.slack?.toJSON() ?? null, feasible: view.status === 'recommended',
      lastMissed: missed ? {
        departure: time(missed.departure), slackSeconds: '-' + missed.shortBy.value.toJSON(), feasible: false
      } : null
    }
  ];
}

test('CHECKER recorded journey has two boarded changes in order and counts each walk once', () => {
  const rows = check();
  assert.deepEqual(rows, expected(must(core.plan(sample))));
  // Metro 16:29:12 = 59352. Intercity 17:30 = 63000. 63000 - 59352 - 74 = 3574.
  // Intercity 28:37 = 103020. Onward 04:55 = 86400 + 17700 = 104100.
  // The 489 s transfer walk is inside 900 s. 104100 - 103020 - 900 = 180.
  assert.deepEqual(rows.map(r => [r.walk.seconds, r.allowance.seconds, r.slackSeconds]),
    [['74', '74', '3574'], ['489', '900', '180']]);
  assert.deepEqual(rows.map(r => r.id), ['leg:metro>leg:intercity', 'leg:intercity>leg:onward']);
});

test('CHECKER preserves 28:37 on the original service day and aligns the next day', () => {
  const row = check()[1];
  assert.ok(row?.departure);
  assert.deepEqual([row.arrival.day, row.arrival.seconds, row.departure.day, row.departure.seconds],
    ['2026-12-16', '103020', '2026-12-17', '17700']);
  const edited = check('04:37:00')[1];
  assert.ok(edited);
  assert.deepEqual([edited.arrival.day, edited.arrival.seconds], ['2026-12-17', '16620']);
  assert.equal(edited.slackSeconds, row.slackSeconds);
  assert.notEqual(edited.arrival.source, row.arrival.source);
});

for (const edit of ['04:30:00', '04:30:01', '04:37:00', '05:00:00', '08:00:01']) {
  test('CHECKER all fields match core for ' + edit, () => {
    const view = must(core.plan(sample, edit));
    const rows = check(edit);
    assert.deepEqual(rows, expected(view));
    assert.deepEqual(check(edit), rows);
    assert.equal(JSON.stringify(journey), recorded);
  });
}

test('CHECKER equality catches the bus, a second later it is missed by exactly one second', () => {
  const exact = check('04:30:00')[1], late = check('04:30:01')[1];
  assert.ok(exact?.departure && late?.lastMissed);
  assert.deepEqual([exact.slackSeconds, exact.feasible], ['0', true]);
  assert.deepEqual(late.lastMissed, { departure: exact.departure, slackSeconds: '-1', feasible: false });
  assert.deepEqual([late.departure?.seconds, late.slackSeconds, late.feasible], ['17700', '599', true]);
});

test('CHECKER no feasible bus leaves selected departure and slack absent', () => {
  const row = check('08:00:01')[1];
  assert.ok(row);
  assert.deepEqual([row.departure, row.slackSeconds, row.feasible], [null, null, false]);
  assert.equal(row.lastMissed?.slackSeconds, '-1');
});

test('CHECKER frozen JSON contains only public labels and no coordinate fields', () => {
  function inspect(value: unknown) {
    if (typeof value !== 'object' || value === null) return;
    assert.ok(Object.isFrozen(value));
    for (const [key, child] of Object.entries(value)) {
      assert.doesNotMatch(key, /lat(itude)?|lng|lon(gitude)?|coord|position|geometry|point|location|tripRef|alias/i);
      inspect(child);
    }
  }
  for (const rows of [check(), check('04:30:01'), check('08:00:01')]) {
    inspect(rows);
    const json = JSON.stringify(rows);
    assert.doesNotMatch(json, /sample:|scenario:|policy:|operator:|journey:|request:/);
    assert.deepEqual(JSON.parse(json), rows);
    const row = rows[1];
    assert.ok(row);
    assert.throws(() => Object.assign(row, { feasible: !row.feasible }), TypeError);
    assert.throws(() => Object.assign(row.arrival, { seconds: '0' }), TypeError);
  }
});

function subset(start: number, end: number) {
  return must(core.parseJourney(JSON.parse(JSON.stringify({ ...journey, legs: journey.legs.slice(start, end) }))));
}

test('CHECKER empty, walk-only and single boarded journeys have no transfers', () => {
  assert.deepEqual(must(transferRecords({ legs: [] }, sample)), []);
  for (const sub of [subset(0, 1), subset(1, 2), subset(0, 3)]) {
    assert.deepEqual(must(transferRecords(sub, sample)), []);
  }
});

test('CHECKER finds pairs by journey order, including either subjourney in isolation', () => {
  const rows = check();
  assert.deepEqual(must(transferRecords(subset(1, 4), sample)), [rows[0]]);
  assert.deepEqual(must(transferRecords(subset(3, 6), sample)), [rows[1]]);
});

test('CHECKER rejects an invalid edit or a journey detached from the sample', () => {
  assert.deepEqual(transferRecords(journey, sample, '24:00:00'), core.plan(sample, '24:00:00'));
  const legs = journey.legs.map(leg => leg.mode === 'local_bus' ? { ...leg, departure: null } : leg);
  const other = must(core.parseJourney(JSON.parse(JSON.stringify({ ...journey, legs }))));
  assert.deepEqual(transferRecords(other, sample, '04:30:00'), { ok: false, error: 'journey_mismatch' });
});

test('CHECKER seeded arrivals agree with planner eligibility, signed slack and rejection evidence', () => {
  const seed = 0x900d;
  let state = seed;
  for (let i = 0; i < 320; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    // Alternate full-day draws with draws around retained departures.
    const sec = i % 2 ? state % 86400 : 4 * 3600 + state % (5 * 3600);
    const edit = core.formatElapsed(must(core.seconds(sec)));
    const context = 'seed ' + seed + ', step ' + i + ', edit ' + edit;
    const view = must(core.plan(sample, edit));
    const rows = check(edit);
    const facts = core.explainPlan(sample, view).connection.facts;
    assert.equal(rows.length, 2, context);
    assert.equal(rows[1]?.feasible, view.status === 'recommended', context);
    assert.equal(rows[1]?.slackSeconds, facts.primary?.slack?.toJSON() ?? null, context);
    for (const row of rows) {
      const input = must(core.parseService({ day: row.arrival.day, seconds: row.arrival.seconds }));
      const allowance = must(core.parseSeconds(row.allowance.seconds));
      for (const candidate of [row, row.lastMissed]) {
        if (!candidate) continue;
        const { departure, feasible, slackSeconds } = candidate;
        if (!departure) {
          assert.deepEqual([slackSeconds, feasible], [null, false], context);
          continue;
        }
        const output = must(core.parseService({ day: departure.day, seconds: departure.seconds }));
        assert.equal(feasible, core.canTransfer(input, allowance, output), context);
        assert.ok(slackSeconds !== null, context);
        const axis = core.align(input, output);
        const gap = BigInt(axis.right.toJSON()) - BigInt(axis.left.toJSON()) - BigInt(row.allowance.seconds);
        assert.equal(slackSeconds, gap.toString(), context);
        assert.equal(feasible, gap >= 0n, context);
      }
    }
  }
});

test('CHECKER equal times cannot substitute a different core service identity', () => {
  const different = must(core.plan(sample, '04:30:00')).primary;
  assert.ok(different);
  const legs = journey.legs.map(leg => leg.mode === 'local_bus' ? { ...leg, identity: different.identity } : leg);
  const other = must(core.parseJourney(JSON.parse(JSON.stringify({ ...journey, legs }))));
  const result = transferRecords(other, sample, '04:30:00');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'journey_mismatch');
});

test('CHECKER a missing terminal walk time or a different boarded pattern cannot inherit allowances', () => {
  const variants = [
    journey.legs.map(leg => leg.id === 'leg:walk_metro' ? { ...leg, arrival: null } : leg),
    journey.legs.map(leg => leg.mode === 'metro' ? { ...leg, mode: 'local_bus' } : leg),
    journey.legs.map(leg => leg.mode === 'intercity_bus' ? { ...leg, mode: 'walk', identity: null,
      provider: 'label:walk' } : leg)
  ];
  for (const legs of variants) {
    const other = must(core.parseJourney(JSON.parse(JSON.stringify({ ...journey, legs }))));
    assert.deepEqual(transferRecords(other, sample), { ok: false, error: 'journey_mismatch' });
  }
});

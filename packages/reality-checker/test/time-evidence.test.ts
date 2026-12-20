import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '@doorfare/core';
import { evidenceReasons, resolveRecordedArrival, resolveTime } from '../src/index.ts';
import { checkRecord, must, sample } from '../test-support/evidence.ts';

const day = '2000-02-29';
const sec = (n: number) => must(core.seconds(n));

// Build readings with public core parsers. No fabricated core instances.
function reading(count: number, key: string, age: number | null = null, date = day) {
  const label = must(core.parseLabelled({
    value: { day: date, seconds: String(count) },
    evidence: { basis: 'scheduled', source: 'policy:synthetic_' + key, observedAt: null }
  }, core.parseService));
  return Object.freeze({ ...label, age: age === null ? null : sec(age) });
}

const first = reading(3600, 'a', 60), second = reading(3660, 'b', 61);
const third = reading(3640, 'c');
const pair = [first, second];

test('R28 disagreement_conservative_bound uses later arrival and earlier departure', () => {
  const arrival = must(resolveTime('arrival', pair));
  const departure = must(resolveTime('departure', pair));
  assert.deepEqual(arrival.bound, { day, seconds: '3660' });
  assert.deepEqual(departure.bound, { day, seconds: '3600' });
  for (const result of [arrival, departure]) {
    assert.equal(result.reason, 'disagreement_conservative_bound');
    assert.equal(result.disagreementSeconds, '60');
    assert.ok(result.readings.every(r => r.used && r.ageStatus === 'known'));
  }
});

test('R28 sources_agree compares equivalent instants from different native days', () => {
  const a = reading(86401, 'a'), b = reading(1, 'b', null, '2000-03-01');
  const result = must(resolveTime('arrival', [a, b]));
  assert.equal(result.reason, 'sources_agree');
  assert.equal(result.disagreementSeconds, '0');
  assert.deepEqual(result, must(resolveTime('arrival', [b, a])));
  assert.deepEqual(result.readings.map(r => r.day), [day, '2000-03-01']);
});

test('R28 single_source preserves a flagged unknown age even with a maximum', () => {
  const result = must(resolveTime('departure', [third], sec(0)));
  assert.equal(result.reason, 'single_source');
  assert.equal(result.bound?.seconds, '3640');
  assert.equal(result.disagreementSeconds, '0');
  assert.deepEqual(result.readings.map(r => [r.ageSeconds, r.ageStatus, r.used]), [[null, 'unknown', true]]);
});

test('R28 no_evidence withholds absent terminal cutoff and all-stale bounds', () => {
  assert.equal(must(core.firstMile(sample)).reportingCutoff, 'unknown');
  for (const readings of [[], pair]) {
    const result = must(resolveTime('departure', readings, sec(59)));
    assert.equal(result.reason, 'no_evidence');
    assert.equal(result.bound, null);
    assert.equal(result.disagreementSeconds, null);
    assert.equal(result.readings.length, readings.length);
    assert.ok(result.readings.every(r => !r.used && r.ageStatus === 'stale'));
  }
});

test('R28 inclusive maximum keeps exactly 60 seconds and excludes 61 from both extremes', () => {
  const result = must(resolveTime('arrival', pair, sec(60)));
  assert.equal(result.reason, 'single_source');
  assert.equal(result.bound?.seconds, '3600');
  assert.deepEqual(result.readings.map(r => [r.ageSeconds, r.ageStatus, r.used]),
    [['60', 'known', true], ['61', 'stale', false]]);
  const zero = must(resolveTime('arrival', [reading(1, 'epoch', 0)], sec(0)));
  assert.equal(zero.readings[0]?.ageSeconds, '0');
  assert.equal(zero.readings[0]?.used, true);
});

test('R28 recorded comparison agrees with resolveArrival and keeps 28:37 on its service day', () => {
  const input = must(core.resolveArrival(sample));
  assert.ok(input.listing && input.timetable && input.planning && input.disagreement);
  const result = must(resolveRecordedArrival(sample));
  assert.deepEqual(result, must(resolveTime('arrival', [input.timetable, input.listing])));
  assert.deepEqual(result.bound, { day: '2026-12-16', seconds: '103020' });
  assert.equal(result.bound?.seconds, input.planning.value.seconds.toJSON());
  assert.equal(result.disagreementSeconds, input.disagreement.difference.value.toJSON());
  assert.equal(result.disagreementSeconds, '420');
  assert.deepEqual(result.readings.map(r => [r.source, r.seconds, r.basis, r.ageStatus]),
    [['operator listing', '102600', 'scheduled', 'unknown'], ['static timetable', '103020', 'scheduled', 'unknown']]);
  const wall = must(core.renderService(must(core.parseService(result.bound))));
  assert.deepEqual([wall.day, wall.hour, wall.minute], ['2026-12-17', 4, 37]);
  const observed = sample.intercity.observedAt;
  const evaluated = must(resolveRecordedArrival(sample, observed, sec(0)));
  assert.deepEqual(evaluated.readings.map(r => r.ageSeconds), ['0', null]);
  assert.equal(evaluated.readings[0]?.observedAtEpochSeconds, observed.epochSeconds);
  checkRecord(result);
});

test('R28 all six orders agree, preserve the input, freeze outputs and retain huge gaps exactly', () => {
  const list = [first, second, third];
  const before = JSON.stringify(list);
  for (const kind of ['arrival', 'departure'] as const) {
    const expected = must(resolveTime(kind, list));
    for (const a of list) for (const b of list) for (const c of list) {
      if (a === b || b === c || c === a) continue;
      assert.deepEqual(must(resolveTime(kind, [a, b, c])), expected);
    }
    checkRecord(expected);
    assert.throws(() => Object.assign(expected.readings[0] ?? {}, { used: false }), TypeError);
  }
  assert.equal(JSON.stringify(list), before);
  const huge = must(core.parseService({ day, seconds: '999999999999999999999999999' }));
  assert.equal(must(resolveTime('arrival', [{ ...second, value: huge }, reading(0, 'a')])).disagreementSeconds,
    '999999999999999999999999999');
});

test('R28 invalid_time_input rejects scenario evidence and invalid event kinds or ages', () => {
  const edited = must(core.resolveArrival(sample, '04:30:00')).planning;
  assert.ok(edited);
  const invalid = { ok: false, error: 'invalid_time_input' };
  assert.deepEqual(resolveTime('arrival', [edited]), invalid);
  // @ts-expect-error a JavaScript caller might supply a third kind
  assert.deepEqual(resolveTime('boarding', pair), invalid);
  // @ts-expect-error durations are validated core seconds
  assert.deepEqual(resolveTime('arrival', pair, -1), invalid);
  // @ts-expect-error a missing age must be explicit null
  assert.deepEqual(resolveTime('arrival', [{ ...first, age: undefined }]), invalid);
  // @ts-expect-error a detached sample has no core authority
  assert.deepEqual(resolveRecordedArrival({ ...sample }), invalid);
});

test('R28 all time reasons have a producing input', () => {
  const reasons = [[], [first], [first, reading(3600, 'other')], pair].map(rows =>
    must(resolveTime('arrival', rows)).reason);
  assert.deepEqual([...new Set(reasons)].sort(), [...evidenceReasons.time].sort());
});

test('R28 seeded extremes, permutation, non-stale gap and interior invariance for 400 cases', () => {
  const seed = 0x1028;
  let state = seed;
  function draw(limit: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % limit;
  }
  for (let i = 0; i < 400; i++) {
    const max = draw(80);
    const rows = Array.from({ length: 1 + draw(7) }, (_, k) => {
      const age = draw(5) === 0 ? null : draw(90);
      const offset = draw(2), seconds = draw(110000);
      return { aligned: offset * 86400 + seconds, age,
        input: reading(seconds, 's' + k, age, offset ? '2000-03-01' : day) };
    });
    const inputs = rows.map(r => r.input);
    const used = rows.filter(r => r.age === null || r.age <= max).map(r => r.aligned);
    const context = 'seed ' + seed + ' step ' + i;
    for (const kind of ['arrival', 'departure'] as const) {
      const result = must(resolveTime(kind, inputs, sec(max)));
      assert.deepEqual(result, must(resolveTime(kind, [...inputs].reverse(), sec(max))), context);
      assert.equal(result.readings.filter(r => r.used).length, used.length, context);
      if (!used.length) {
        assert.equal(result.reason, 'no_evidence', context);
        assert.equal(result.bound, null, context);
        assert.equal(result.disagreementSeconds, null, context);
        continue;
      }
      const low = Math.min(...used), high = Math.max(...used);
      const expected = kind === 'arrival' ? high : low;
      assert.ok(result.bound, context);
      const actual = Number(result.bound.seconds) + (result.bound.day === day ? 0 : 86400);
      assert.equal(actual, expected, context);
      assert.equal(result.disagreementSeconds, String(high - low), context);
      if (high - low > 1) {
        const extra = reading(low + 1, 'middle', 0);
        const changed = must(resolveTime(kind, [...inputs, extra], sec(max)));
        assert.deepEqual(changed.bound, result.bound, context);
        assert.equal(changed.disagreementSeconds, result.disagreementSeconds, context);
      }
    }
  }
});

test('R28 equal duplicate source never supplies independent corroboration', () => {
  const result = must(resolveTime('arrival', [second, second]));
  assert.equal(result.reason, 'single_source');
  assert.equal(result.disagreementSeconds, '0');
  assert.equal(result.readings.length, 2);
  const limit = must(core.parseSeconds('9007199254740993'));
  const old = { ...first, age: must(core.parseSeconds('9007199254740994')) };
  const kept = { ...second, age: limit };
  const filtered = must(resolveTime('departure', [old, kept], limit));
  assert.deepEqual(filtered.bound, { day, seconds: '3660' });
  assert.equal(filtered.readings[0]?.ageStatus, 'stale');
});

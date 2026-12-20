import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand, parseJourney, parseService } from '@doorfare/core';
import type { Journey, Leg } from '@doorfare/core';
import {
  screenCandidates, constraintNames, feasibilityReasons, feasibilityVerdicts, scoreBands, defaultRequired
} from '../src/index.ts';
import type { ScreenCandidate, ScreeningPolicy, Constraint } from '../src/index.ts';
import { checkRecord, must, recorded } from '../test-support/evidence.ts';
import { conditions, option } from '../test-support/screening.ts';

const base = option();
const onward = 'leg:intercity>leg:onward';
const instant = (seconds: string, day = '2026-12-16') => must(parseService({ day, seconds }));
const cutoff = instant('59426'); // 59352 + 74
const priced = { budgetCapPaise: 104500 };
const all = { terminalCutoff: cutoff, deadline: instant('105720'), ...priced, maxChanges: 2, maxSingleWalkSeconds: 489 };
const single = { id: 'single', journey: base.journey, transfers: base.transfers };

function screen(candidate: ScreenCandidate = base, policy: ScreeningPolicy = {}) {
  const result = must(screenCandidates([candidate], policy))[0];
  assert.ok(result);
  return result;
}

function find(result: ReturnType<typeof screen>, constraint: Constraint, leg?: string) {
  const item = result.checks.find(c => c.constraint === constraint && (!leg || c.legIds.some(id => id === leg)));
  assert.ok(item, constraint);
  return item;
}

function change(journey: Journey, update: (leg: Leg) => unknown): Journey {
  return must(parseJourney(JSON.parse(JSON.stringify({ ...journey, legs: journey.legs.map(update) }))));
}

test('R26 recorded option with no supplied limits needs only terminal evidence', () => {
  const row = screen();
  assert.equal(row.verdict, 'needs_evidence');
  assert.equal(row.score, 60);
  assert.deepEqual(row.counts, { run: 6, passed: 5, failed: 0, unknown: 1 });
  assert.deepEqual(row.missingEvidence, ['terminal_cutoff/leg:intercity']);
  assert.deepEqual(row.blocking, []);
  assert.equal(find(row, 'locks_preserved').facts.lockedCount, 0);
  assert.equal(find(row, 'locks_preserved').reason, 'no_locks');
  const times = find(row, 'time_evidence', 'leg:onward');
  assert.equal(times.status, 'pass');
  assert.equal(times.severity, 'required');
  assert.equal(times.advisory, true);
  assert.equal(times.facts.arrival?.disagreementSeconds, '420');
  assert.deepEqual(times.facts.arrival?.bound, { day: '2026-12-16', seconds: '103020' });
  assert.equal(times.facts.departure?.reason, 'single_source');
  assert.equal(find(row, 'transfers_feasible', 'leg:onward').facts.slackSeconds, '180');
  assert.equal(find(row, 'terminal_cutoff').status, 'unknown');
  assert.deepEqual(defaultRequired, ['transfers_feasible','locks_preserved','time_evidence','terminal_cutoff']);
  checkRecord(row);
});

test('R26 recorded plus five fixed selections with and without conditions retain their own timing', () => {
  for (const [edit, slack, adjusted] of [
    [null, '180', '-162'], ['04:30:00', '0', '-342'], ['04:30:01', '599', '257'],
    ['04:37:00', '180', '-162'], ['05:00:00', '0', '-342'], ['08:00:01', null, null]
  ] as const) {
    const candidate = option(edit);
    for (const enabled of [false, true]) {
      const result = screen(candidate, enabled ? { conditions } : {});
      const expected = enabled ? adjusted : slack;
      const blocked = expected === null || expected.startsWith('-');
      const timing = find(result, 'transfers_feasible', 'leg:onward');
      assert.equal(timing.facts.slackSeconds, expected);
      assert.equal(timing.facts.deltaSeconds, enabled ? '342' : '0');
      assert.equal(timing.status, blocked ? 'fail' : 'pass');
      assert.equal(result.verdict, blocked ? 'blocked' : 'needs_evidence');
      assert.equal(result.score, blocked ? 25 : 60);
      assert.deepEqual(result.blocking, blocked ? [timing.id] : []);
      assert.equal(find(result, 'time_evidence', 'leg:onward').facts.arrival?.disagreementSeconds, '420');
      if (expected === null) {
        assert.equal(timing.reason, 'missing_continuation');
        assert.ok(result.missingEvidence.includes('time_evidence/' + onward));
      }
      checkRecord(result);
    }
  }
});

test('R26 one second beyond the transfer boundary vetoes despite every other check passing', () => {
  const checked = (n: number) => screen(single, {
    ...all, terminalCutoff: instant('63000'), maxSingleWalkSeconds: 670,
    conditions: [{ kind: 'pace', multiplier: [n, 489] }]
  });
  const exact = checked(669), short = checked(670);
  assert.equal(find(exact, 'transfers_feasible', 'leg:onward').facts.slackSeconds, '0');
  assert.deepEqual([exact.verdict, exact.score], ['admissible', 100]);
  assert.equal(find(short, 'transfers_feasible', 'leg:onward').facts.slackSeconds, '-1');
  assert.deepEqual(short.counts, { run: 10, passed: 9, failed: 1, unknown: 0 });
  assert.equal(short.verdict, 'blocked');
  assert.ok(short.score <= scoreBands.blocked);
  assert.deepEqual(short.blocking, ['transfers_feasible/' + onward]);
});

test('R26 earlier departure and later arrival actually constrain the transfer, missing readings withhold it', () => {
  const leg = base.journey.legs.find(l => l.id === 'leg:onward');
  const inbound = base.journey.legs.find(l => l.id === 'leg:intercity');
  assert.ok(leg?.departure && inbound?.arrival);
  const dep = { ...leg.departure, age: null }, arr = { ...inbound.arrival, age: null };
  const early = { ...dep, value: instant('17519', '2026-12-17') };
  const late = { ...arr, value: instant('103201') };
  for (const evidence of [{ departure: [dep, early] }, { arrival: [late, arr] }]) {
    const row = screen({ ...single, readings: { [onward]: evidence } });
    const time = find(row, 'time_evidence', 'leg:onward');
    assert.equal(time.reason, 'disagreement_conservative_bound');
    assert.equal(time.status, 'pass');
    assert.equal(find(row, 'transfers_feasible', 'leg:onward').facts.slackSeconds, '-1');
    assert.equal(row.verdict, 'blocked');
  }
  for (const missing of [{ arrival: [] }, { departure: [] }]) {
    const row = screen({ ...base, readings: { [onward]: missing } }, all);
    assert.equal(find(row, 'time_evidence', 'leg:onward').reason, 'no_evidence');
    assert.equal(find(row, 'transfers_feasible', 'leg:onward').status, 'unknown');
    assert.equal(row.verdict, 'needs_evidence');
    assert.ok(row.score <= scoreBands.needsEvidence);
  }
});

test('R26 terminal reporting compares adjusted readiness, fails one second late and stays unknown without evidence', () => {
  assert.equal(find(screen(base, all), 'terminal_cutoff').status, 'pass');
  const miss = screen(base, { terminalCutoff: instant('59425') });
  assert.equal(find(miss, 'terminal_cutoff').status, 'fail');
  assert.equal(miss.verdict, 'needs_evidence');
  const rain = screen(base, { terminalCutoff: cutoff, conditions: [conditions[1]] });
  assert.equal(find(rain, 'terminal_cutoff').status, 'fail');
  const missing = screen(single, { ...all, terminalCutoff: null });
  assert.equal(missing.counts.unknown, 1);
  assert.equal(missing.verdict, 'needs_evidence');
  assert.ok(missing.score <= scoreBands.needsEvidence);
});

test('R26 default required rules can be relaxed to advisory without weakening hard constraints', () => {
  assert.equal(screen(base, all).verdict, 'admissible_with_advisories');
  assert.equal(screen(base, all).score, 90);
  const relaxed = screen(base, { required: [] });
  assert.equal(find(relaxed, 'terminal_cutoff').severity, 'advisory');
  assert.equal(relaxed.verdict, 'admissible_with_advisories');
  assert.equal(relaxed.score, 83);
  assert.equal(screen(single, { required: [], maxChanges: 1 }).verdict, 'blocked');
});

test('R26 deadline includes the gate, equality on aligned days passes, missing gate is unknown', () => {
  assert.equal(find(screen(base, all), 'deadline').status, 'pass');
  assert.equal(find(screen(base, { deadline: instant('105719') }), 'deadline').status, 'fail');
  assert.equal(find(screen(option('04:30:00'), { deadline: instant('18720','2026-12-17') }), 'deadline').status, 'pass');
  assert.equal(find(screen(option('08:00:01'), all), 'deadline').status, 'unknown');
  const journey = change(single.journey, l => l.id === 'leg:walk_end' ? { ...l, arrival: null } : l);
  assert.equal(find(screen({ ...single, journey }, all), 'deadline').status, 'unknown');
});

test('R26 budget equality passes, one paise over fails and a subtotal is always unknown', () => {
  const price = find(screen(base, priced), 'budget_cap');
  assert.equal(price.status, 'pass');
  assert.equal(price.facts.ledger?.evidenceQuality, 'indicative_only');
  assert.equal(price.facts.ledger?.status, 'complete');
  assert.equal(find(screen(base, { budgetCapPaise: 104499 }), 'budget_cap').status, 'fail');
  const journey = change(base.journey, l => l.id === 'leg:onward'
    ? { ...l, cost: { ...l.cost, basis: 'missing', amount: { kind: 'missing' } } } : l);
  for (const budgetCapPaise of [0, 200000]) {
    const row = screen({ ...base, journey }, { ...all, budgetCapPaise, required: [] });
    assert.equal(find(row, 'budget_cap').status, 'unknown');
    assert.equal(row.verdict, 'needs_evidence');
    assert.deepEqual(row.missingEvidence, ['budget_cap']);
  }
});

test('R26 estimated ranges straddling a cap remain uncertain', () => {
  const journey = change(base.journey, l => l.id === 'leg:onward'
    ? { ...l, cost: { ...l.cost, basis: 'estimated', amount: { kind: 'estimated', low: 3000, high: 4000 } } } : l);
  for (const [budgetCapPaise, status] of [[103999, 'fail'], [104000, 'unknown'], [105000, 'pass']] as const)
    assert.equal(find(screen({ ...base, journey }, { budgetCapPaise }), 'budget_cap').status, status);
});

test('R26 max changes counts boarded pairs, longest single walk uses durations and adjustments', () => {
  const exact = screen(base, all);
  assert.equal(find(exact, 'max_changes').facts.changeCount, 2);
  assert.equal(find(exact, 'max_changes').status, 'pass');
  assert.equal(find(exact, 'max_single_walk').status, 'pass');
  const miss = screen(base, { maxChanges: 1, maxSingleWalkSeconds: 488 });
  assert.deepEqual(miss.blocking, ['max_changes','max_single_walk']);
  const slower = screen(base, { ...all, conditions });
  assert.equal(find(slower, 'max_single_walk').facts.walkSeconds, '711');
  assert.equal(find(slower, 'max_single_walk').status, 'fail');
  const journey = change(base.journey, l => l.id === 'leg:walk_start' ? { ...l, departure: null } : l);
  assert.equal(find(screen({ ...single, journey }, all), 'max_single_walk').status, 'unknown');
});

test('R26 unsupported conditions withhold dependent checks instead of silently passing baseline', () => {
  const row = screen(base, { ...all, conditions: [{ kind: 'weather', label: 'unknown' }] });
  assert.equal(row.verdict, 'needs_evidence');
  assert.equal(find(row, 'transfers_feasible').reason, 'unsupported_condition');
  assert.equal(find(row, 'max_single_walk').status, 'unknown');
  assert.equal(find(row, 'terminal_cutoff').status, 'unknown');
});

function locked() {
  const action = must(applyCommand(recorded.session, {
    journeyId: base.journey.id, requestId: 'request:lock', op: 'lockLeg',
    expectedRevision: 1, legId: 'leg:intercity',
    reservation: { state: 'user_says_booked', source: 'policy:synthetic_booking', observedAt: null }
  }));
  const journey = action.response.currentJourney;
  assert.ok(journey && action.response.outcome === 'applied');
  return journey;
}

test('R26 committed lock survives an independent parse, and no baseline cannot verify it', () => {
  const lockBaseline = locked();
  const candidate = { ...base, journey: change(lockBaseline, l => l) };
  assert.equal(find(screen(candidate, { lockBaseline }), 'locks_preserved').reason, 'lock_preserved');
  assert.equal(find(screen(candidate), 'locks_preserved').status, 'unknown');
  assert.equal(find(screen(base, { lockBaseline }), 'locks_preserved').reason, 'lock_changed');
  assert.equal(find(screen(candidate, { lockBaseline: base.journey }), 'locks_preserved').status, 'fail');
});

test('R26 core-valid changes to departure plus snapshot, fare, arrival or service cannot rewrite a commitment', () => {
  const lockBaseline = locked();
  const before = JSON.stringify(lockBaseline);
  const changes = [
    (l: Leg) => ({ ...l, departure: { ...l.departure, value: instant('63001') },
      lock: { ...l.lock, departure: instant('63001') } }),
    (l: Leg) => ({ ...l, cost: { ...l.cost, amount: { kind: 'exact', paise: 97001 } } }),
    (l: Leg) => ({ ...l, arrival: { ...l.arrival, value: instant('103019') } }),
    (l: Leg) => ({ ...l, identity: { ...l.identity, reference: 'sample:other_service' },
      lock: { ...l.lock, identity: 'sample:other_service' } })
  ];
  for (const alter of changes) {
    const journey = change(lockBaseline, l => l.id === 'leg:intercity' ? alter(l) : l);
    const row = screen({ ...base, journey }, { ...all, lockBaseline });
    assert.equal(row.verdict, 'blocked');
    const lock = find(row, 'locks_preserved');
    assert.deepEqual(lock.legIds, ['leg:intercity']);
    assert.equal(lock.reason, 'lock_changed');
    assert.ok(row.blocking.includes(lock.id));
    checkRecord(row);
  }
  assert.equal(JSON.stringify(lockBaseline), before);
});

test('R26 a candidate omitting the locked leg fails even if it has no locks of its own', () => {
  const lockBaseline = locked();
  const journey = must(parseJourney(JSON.parse(JSON.stringify({ ...base.journey, legs: base.journey.legs.slice(0,3) }))));
  const missing = screen({ id: 'partial', journey, transfers: [] }, { lockBaseline });
  assert.equal(missing.verdict, 'blocked');
  assert.equal(find(missing, 'locks_preserved').reason, 'lock_missing');
  assert.deepEqual(missing.blocking, ['locks_preserved/leg:intercity']);
});

test('R26 empty checks and empty list cannot imply admissibility', () => {
  assert.deepEqual(must(screenCandidates([])), []);
  const row = screen({ id: 'empty', journey: null, transfers: [] });
  assert.deepEqual([row.verdict, row.score, row.checks], ['no_checks', 0, []]);
  assert.deepEqual(row.counts, { run: 0, passed: 0, failed: 0, unknown: 0 });
  checkRecord(row);
});

test('R26 batch order, frozen JSON, no private data, no mutation and no hidden conflicts', () => {
  const options = [{ ...option('08:00:01'), id: 'second' }, { ...base, id: 'first' }];
  const policy = { ...all, maxChanges: 0, budgetCapPaise: 0, maxSingleWalkSeconds: 0, conditions };
  const before = JSON.stringify([options, policy]);
  const result = must(screenCandidates(options, policy));
  assert.deepEqual(result.map(r => r.candidateId), ['second','first']);
  assert.ok(result.every(r => r.blocking.length >= 4));
  assert.equal(JSON.stringify([options, policy]), before);
  assert.equal(Object.isFrozen(options), false);
  checkRecord(result);
  assert.throws(() => Object.assign(result[0]?.checks[0]?.facts ?? {}, { value: 0 }), TypeError);
});

test('R26 bad limits, private candidate IDs and repeated candidate IDs are rejected', () => {
  for (const policy of [{ budgetCapPaise: -1 }, { maxChanges: 1.1 }, { maxSingleWalkSeconds: -0 }])
    assert.equal(screenCandidates([base], policy).ok, false);
  assert.equal(screenCandidates([{ ...base, id: 'sample:private' }]).ok, false);
  assert.equal(screenCandidates([base, base]).ok, false);
  assert.equal(screenCandidates([{ ...base, transfers: [] }]).ok, false);
});

test('R26 seeded screens are stable under input order and veto high scores on failure or missing evidence', () => {
  let seed = 1226;
  function pick() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >= 0x80000000;
  }
  const options = [single, base, option('04:30:00'), option('08:00:01')];
  for (let i = 0; i < 400; i++) {
    const candidate = options[i % options.length];
    assert.ok(candidate);
    const required = defaultRequired.filter(() => pick());
    const maxChanges = pick() ? 2 : 1, budgetCapPaise = pick() ? 104500 : 0;
    const terminalCutoff = pick() ? cutoff : null, inputs = pick() ? conditions : [];
    const row = screen(candidate, { required, conditions: inputs, terminalCutoff, maxChanges, budgetCapPaise });
    assert.deepEqual(row, screen(candidate, {
      budgetCapPaise, maxChanges, terminalCutoff, conditions: inputs.toReversed(), required: required.toReversed()
    }));
    const { checks, counts, verdict, score } = row;
    assert.ok(feasibilityVerdicts.includes(verdict));
    assert.ok(checks.every(c => constraintNames.includes(c.constraint) && feasibilityReasons.includes(c.reason)));
    assert.equal(new Set(checks.map(c => c.id)).size, counts.run);
    assert.equal(counts.run, counts.passed + counts.failed + counts.unknown);
    for (const [status, field] of [['pass','passed'],['fail','failed'],['unknown','unknown']] as const)
      assert.equal(counts[field], checks.filter(c => c.status === status).length);
    const veto = checks.some(c => c.severity === 'hard' && c.status === 'fail');
    const gap = checks.some(c => c.severity !== 'advisory' && c.status !== 'pass');
    const advisory = checks.some(c => c.advisory || c.status !== 'pass');
    assert.equal(verdict, veto ? 'blocked' : gap ? 'needs_evidence'
      : advisory ? 'admissible_with_advisories' : 'admissible');
    assert.ok(Number.isInteger(score) && score >= 0 && score <= 100);
    if (score >= scoreBands.high) assert.ok(!veto && !gap);
    if (score === 100) assert.equal(verdict, 'admissible');
  }
});

test('R26 scenario transfers require their own matching plan and never become time evidence', () => {
  const earlier = option('04:30:00');
  assert.equal(screenCandidates([{ ...single, transfers: earlier.transfers }]).ok, false);
  assert.equal(screenCandidates([{ ...earlier, view: base.view }]).ok, false);
  assert.equal(screenCandidates([{ ...earlier, view: option('04:30:01').view }]).ok, false);
  assert.equal(screenCandidates([{ ...base, readings: { other: { arrival: [] } } }]).ok, false);
  const row = screen(earlier);
  const timing = find(row, 'transfers_feasible', 'leg:onward');
  assert.equal(timing.facts.scenario, true);
  assert.equal(timing.facts.usedArrival?.seconds, '16200');
  assert.equal(find(row, 'time_evidence', 'leg:onward').facts.arrival?.bound?.seconds, '103020');
});

test('R26 a different selected onward service cannot inherit a lock from the recorded journey', () => {
  const action = must(applyCommand(recorded.session, {
    journeyId: base.journey.id, requestId: 'request:onward', op: 'lockLeg',
    expectedRevision: 1, legId: 'leg:onward',
    reservation: { state: 'ticket_imported', source: 'policy:synthetic_booking', observedAt: null }
  }));
  const lockBaseline = action.response.currentJourney;
  assert.ok(lockBaseline && action.response.outcome === 'applied');
  for (const [edit, expected] of [['04:30:00', 'fail'], ['04:37:00', 'pass'], ['08:00:01', 'fail']] as const) {
    const row = screen({ ...option(edit), journey: lockBaseline }, { lockBaseline });
    const lock = find(row, 'locks_preserved', 'leg:onward');
    assert.equal(lock.status, expected);
    if (expected === 'fail') assert.ok(row.blocking.includes(lock.id));
  }
});

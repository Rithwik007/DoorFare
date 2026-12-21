import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseJourney, parseService } from '@doorfare/core';
import { feasibilityReasons, scoreBands, screenCandidates } from '../src/index.ts';
import { summarise } from '../src/score.ts';
import { checkRecord, must } from '../test-support/evidence.ts';
import { conditions, option } from '../test-support/screening.ts';

const base = option();
const terminal = 'terminal_cutoff/leg:intercity';
const accept = (checkId: string) => ({ journeyId: base.journey.id, checkId });
const agreed = { ...base, acknowledgements: [accept(terminal)] };

test('R26 acknowledgement is explicit, scoped, still unknown and never a pass', () => {
  const results = must(screenCandidates([agreed, { ...base, id: 'other' }]));
  const [row, untouched] = results;
  assert.ok(row && untouched);
  assert.deepEqual([untouched.verdict, untouched.score, untouched.acknowledgedUnknowns], ['needs_evidence', 60, []]);
  assert.deepEqual([row.verdict, row.score], ['admissible_with_advisories', 83]);
  assert.deepEqual(row.counts, untouched.counts);
  assert.deepEqual(row.acknowledgedUnknowns, [terminal]);
  assert.deepEqual(row.missingEvidence, []);
  const item = row.checks.find(c => c.id === terminal);
  assert.ok(item && item.advisory && item.facts.cutoff === null);
  assert.deepEqual([item.status, item.reason], ['unknown','acknowledged_unknown']);
  assert.ok(feasibilityReasons.includes(item.reason));
  checkRecord(results);
  const pass = row.checks.find(c => c.status === 'pass' && !c.advisory);
  assert.ok(pass);
  const many = Array.from({ length: 200 }, (_, i) => ({ ...pass, id: 'extra_' + i }));
  assert.equal(summarise('limit', [item, ...many]).score, scoreBands.advisories);
});

test('R26 acknowledgement cannot conceal another unknown or a failed transfer', () => {
  const [broken] = must(screenCandidates([agreed], { conditions }));
  assert.equal(broken?.verdict, 'blocked');
  const key = 'leg:intercity>leg:onward';
  const [gap] = must(screenCandidates([{ ...agreed, readings: { [key]: { arrival: [] } } }]));
  assert.equal(gap?.verdict, 'needs_evidence');
  assert.deepEqual(gap?.missingEvidence, ['time_evidence/' + key, 'transfers_feasible/' + key]);
  assert.deepEqual(gap?.acknowledgedUnknowns, [terminal]);
});

test('R26 acknowledgement rejects another journey, a check that did not run and repeated consent', () => {
  const journey = must(parseJourney(JSON.parse(JSON.stringify({ ...base.journey, id: 'journey:other' }))));
  assert.deepEqual(screenCandidates([{ ...agreed, journey }]), { ok: false, error: 'acknowledgement_wrong_journey' });
  assert.deepEqual(screenCandidates([{ ...base, acknowledgements: [accept('deadline/leg:walk_end')] }]),
    { ok: false, error: 'acknowledgement_check_not_run' });
  assert.deepEqual(screenCandidates([{ ...base, acknowledgements: [accept(terminal), accept(terminal)] }]),
    { ok: false, error: 'acknowledgement_duplicate' });
});

test('R26 acknowledgement rejects both known outcomes and non-required checks', () => {
  for (const seconds of ['59425', '59426']) {
    const terminalCutoff = must(parseService({ day: '2026-12-16', seconds }));
    assert.deepEqual(screenCandidates([agreed], { terminalCutoff }), { ok: false, error: 'acknowledgement_not_unknown' });
  }
  assert.deepEqual(screenCandidates([agreed], { required: [] }), { ok: false, error: 'acknowledgement_not_required' });
});

test('R26 acknowledgement cannot waive an unpriced budget or any hard unknown', () => {
  const legs = base.journey.legs.map(l => l.id === 'leg:onward'
    ? { ...l, cost: { ...l.cost, basis: 'missing', amount: { kind: 'missing' } } } : l);
  const journey = must(parseJourney(JSON.parse(JSON.stringify({ ...base.journey, legs }))));
  const policy = { budgetCapPaise: 200000 };
  const [row] = must(screenCandidates([{ ...agreed, journey }], policy));
  assert.deepEqual(row?.missingEvidence, ['budget_cap']);
  assert.equal(row?.verdict, 'needs_evidence');
  assert.deepEqual(screenCandidates([{ ...base, journey, acknowledgements: [accept('budget_cap')] }], policy),
    { ok: false, error: 'acknowledgement_not_required' });
});

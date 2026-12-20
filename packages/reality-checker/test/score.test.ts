import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarise } from '../src/score.ts';
import { screenCandidates, scoreBands, type Check } from '../src/index.ts';
import { must } from '../test-support/evidence.ts';
import { option } from '../test-support/screening.ts';

test('R26 score is independent of check order and non-increasing for added failures and unknowns', () => {
  const [result] = must(screenCandidates([option()], { maxChanges: 0, budgetCapPaise: 0 }));
  assert.ok(result);
  const failure = result.checks.find(c => c.status === 'fail');
  const gap = result.checks.find(c => c.status === 'unknown');
  const passed = result.checks.find(c => c.status === 'pass' && !c.advisory);
  assert.ok(failure && gap && passed);
  let seed = 120012;
  const pick = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % limit;
  };
  for (let i = 0; i < 500; i++) {
    const checks: Check[] = Array.from({ length: 1 + pick(40) }, (_, j) => {
      const draw = pick(12);
      return { ...(draw === 0 ? failure : draw === 1 ? gap : passed), id: 'rule_' + j };
    });
    const row = summarise('test', checks);
    assert.deepEqual(row, summarise('test', checks.toReversed()));
    for (const addition of [failure, gap]) {
      const next = summarise('test', [...checks, addition]);
      assert.ok(next.score <= row.score && next.score < scoreBands.high);
    }
  }
  const many = Array.from({ length: 200 }, (_, j) => ({ ...passed, id: 'ok_' + j }));
  assert.equal(summarise('test', [...many, failure]).score, scoreBands.blocked);
  assert.equal(summarise('test', [...many, gap]).score, scoreBands.needsEvidence);
});

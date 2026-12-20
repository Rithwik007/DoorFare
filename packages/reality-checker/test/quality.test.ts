import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseComponent } from '@doorfare/core';
import { fareLedger } from '../src/index.ts';
import { sumPrices } from '../src/ledger.ts';
import { must, recorded } from '../test-support/evidence.ts';

test('R29 guard pairs complete fare coverage with indicative_only in the recorded ledger', () => {
  const ledger = must(fareLedger(recorded.journey, recorded.fares));
  assert.equal(ledger.status, 'complete');
  assert.equal(ledger.verifiedTotalPaise, null);
  assert.equal(ledger.evidenceQuality, 'indicative_only');
});

test('R29 guard checks proof presence independently of the numeric amount or coverage', () => {
  const component = { name: 'Synthetic', source: 'policy:synthetic', basis: 'published' };
  const items = [0, 1, 2].map(paise => must(parseComponent({ ...component, amount: { kind: 'exact', paise } })));
  const estimate = must(parseComponent({ ...component, basis: 'estimated', amount: { kind: 'estimated', low: 1, high: 2 } }));
  assert.equal(must(sumPrices({ verified: [], indicative: [], estimates: [estimate] })).evidenceQuality, 'indicative_only');
  const quality = (count: number) => must(sumPrices({
    verified: items.slice(0, count), indicative: items.slice(count), estimates: []
  })).evidenceQuality;
  // Only this internal arithmetic test supplies preclassified groups.
  assert.equal(quality(0), 'indicative_only');
  assert.equal(quality(1), 'mixed');
  assert.equal(quality(items.length), 'verified_only');
  assert.equal(must(sumPrices({ verified: [], indicative: [], estimates: [] })).evidenceQuality, 'indicative_only');
});

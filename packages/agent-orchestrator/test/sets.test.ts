import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReasonCode, Basis, Mode, ReservationState, Tracking, Plan, Progress, PlanResult } from '@doorfare/core';
import { coreSets, sets } from '../src/index.ts';

// A deleted or added member makes this test project fail to compile.
type Public = { ReasonCode: ReasonCode; Basis: Basis; Mode: Mode; ReservationState: ReservationState; Tracking: Tracking; Plan: Plan; Progress: Progress; PlanResult: PlanResult['status'] };
type Exact<K extends keyof Public> = [Public[K], typeof coreSets[K][number]] extends
  [typeof coreSets[K][number], Public[K]] ? true : false;
const exhaustive: { [K in keyof Public]: Exact<K> } = {
  ReasonCode: true, Basis: true, Mode: true, ReservationState: true, Tracking: true, Plan: true, Progress: true, PlanResult: true
};
test('R24 every generated core set exactly matches its exported union', () => {
  assert.deepEqual(Object.keys(exhaustive),Object.keys(coreSets));
  assert.deepEqual(sets.explanation.options,coreSets.ReasonCode);
  assert.equal(sets.explanation.safeParse('not_a_code').success,false);
});

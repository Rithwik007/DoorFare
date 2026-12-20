import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assembleSample, parseSample } from '@doorfare/core';
import type { Result } from '@doorfare/core';

export function must<T>(result: Result<T, string>): T {
  if (!result.ok) assert.fail(result.error);
  return result.value;
}

export const sample = must(parseSample(JSON.parse(
  readFileSync(new URL('../../../sample/doorfare-sample.json', import.meta.url), 'utf8')
)));
export const recorded = must(assembleSample(sample, 'journey:evidence', 'request:recorded'));

export function checkRecord(record: object) {
  function frozen(value: unknown) {
    if (value === null || typeof value !== 'object') return;
    assert.ok(Object.isFrozen(value));
    for (const [key, child] of Object.entries(value)) {
      assert.doesNotMatch(key, /lat(itude)?|lng|lon(gitude)?|coord|position|geometry|point|location|tripRef|alias/i);
      frozen(child);
    }
  }
  frozen(record);
  const text = JSON.stringify(record);
  assert.doesNotMatch(text, /sample:|scenario:|policy:|operator:|journey:|request:/);
  assert.deepEqual(JSON.parse(text), record);
}

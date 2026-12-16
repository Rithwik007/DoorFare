import assert from 'node:assert/strict';

export function value(result) {
  assert.equal(result.ok, true, result.error);
  return result.value;
}

export function rejects(result, code) {
  assert.deepEqual(result, {ok:false, error:code});
}

export const wire = x => JSON.parse(JSON.stringify(x));

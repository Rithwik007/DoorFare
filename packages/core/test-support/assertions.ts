import assert from 'node:assert/strict';
import type { Result } from '../src/index.ts';

export function must<T>(result: Result<T, string>): T {
  if (!result.ok) assert.fail(result.error);
  return result.value;
}

export function bad(result: Result<unknown, string>, code: string): void {
  assert.deepEqual(result, { ok: false, error: code });
}

export function wire(input: unknown): unknown {
  return JSON.parse(JSON.stringify(input));
}

export function frozen(input: unknown): void {
  if (input === null || typeof input !== 'object') return;
  assert.ok(Object.isFrozen(input));
  for (const key of Reflect.ownKeys(input)) frozen(Object.getOwnPropertyDescriptor(input, key)?.value);
}

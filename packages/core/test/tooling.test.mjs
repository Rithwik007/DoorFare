import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toolingReady } from '../src/index.ts';

test('core smoke: Node runs the TypeScript entry point', () => {
  assert.equal(toolingReady, true);
});

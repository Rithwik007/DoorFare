import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, frozen, must, wire } from '../test-support/assertions.ts';
import { a, b, c, day, verified, incomplete } from '../test-support/identities.ts';

test('R16 complete identity preserves the native overnight day and repeated stops', () => {
  const input = { ...verified(), stops: [a, b, a, b], board: 2, alight: 3 };
  const service = must(core.parseVerified(input));
  input.stops.reverse();
  frozen(service);
  assert.deepEqual(service.stops, [a, b, a, b]);
  assert.deepEqual(must(core.parseVerified(wire(service))), service);
  const arrival = must(core.parseService({ day: service.day, seconds: '103020' }));
  assert.equal(must(core.renderService(arrival)).day, '2000-03-01');
  assert.equal(service.day, day);
});

test('R16 verified identity rejects each missing field individually', () => {
  for (const field of Object.keys(verified()).filter(k => k !== 'kind')) {
    const partial = Object.fromEntries(Object.entries(verified()).filter(([name]) => name !== field));
    bad(core.parseVerified(partial), 'missing_' + field);
  }
  for (const badInput of [null, 17, { serviceNumber: 'synthetic' }, { label: 'synthetic' }, { ...verified(), seller: 'seller:synthetic' }])
    bad(core.parseVerified(badInput), 'verified_shape');
  for (const field of ['route', 'trip', 'direction', 'operator'])
    bad(core.parseVerified({ ...verified(), [field]: 'unqualified' }), 'id_namespace');
  bad(core.parseVerified({ ...verified(), day: '2100-02-29' }), 'invalid_day');
});

test('R16 zero-based boarding and alighting must exist in order', () => {
  for (const stops of [null, [], [a], new Array(2)]) bad(core.parseVerified({ ...verified(), stops }), 'stop_sequence');
  bad(core.parseVerified({ ...verified(), stops: [a, ''] }), 'id_empty');
  for (const index of [-1, -0, 0.4, 2, '0', null, NaN]) {
    bad(core.parseVerified({ ...verified(), board: index }), 'board_position');
    bad(core.parseVerified({ ...verified(), alight: index }), 'alight_position');
  }
  for (const board of [0, 1]) bad(core.parseVerified({ ...verified(), board, alight: 0 }), 'stop_order');
});

test('R16 canonical key includes every field and the ordered loop indices', () => {
  const original = { ...verified(), stops: [a, b, a, b], alight: 3 };
  const key = (raw: unknown) => must(core.identityKey(must(core.parseVerified(raw))));
  assert.equal(key(original), key(Object.fromEntries(Object.entries(original).reverse())));
  const changes = [
    { day: '2000-03-01' }, { trip: 'trip:synthetic_2' }, { operator: 'operator:synthetic_2' },
    { route: 'route:synthetic_2' }, { direction: 'direction:synthetic_in' }, { stops: [a, a, b, b] },
    { board: 2 }, { alight: 1 }, { stops: [a, b, c, b] }
  ];
  for (const patch of changes) assert.notEqual(key(original), key({ ...original, ...patch }));
  assert.equal(must(core.verifiedKey(must(core.parseVerified(original)))), key(original));
});

test('R16 replay references are never accepted as verified services', () => {
  const row = must(core.parseIncomplete(incomplete()));
  frozen(row);
  assert.deepEqual(must(core.parseIncomplete(wire(row))), row);
  // @ts-expect-error The verified-only API excludes incomplete references.
  bad(core.verifiedKey(row), 'incomplete_identity');
  bad(core.parseVerified(row), 'incomplete_identity');
  for (const extra of [{ direction:'direction:synthetic' }, { stops:[a,b] }, { board:0 }, { alight:1 }])
    bad(core.parseIncomplete({ ...row, ...extra }), 'incomplete_shape');
  for (const absent of [null, [], ['trip','trip'], ['label'], ['kind'], [1]])
    bad(core.parseIncomplete({ ...row, absent }), 'absent_fields');
  for (const reference of ['policy:synthetic_row','scenario:edit','synthetic'])
    bad(core.parseIncomplete({ ...row, reference }), 'id_namespace');
  const key = must(core.identityKey(row));
  for (const patch of [{ reference:'sample:synthetic_other' }, { absent:['route'] }])
    assert.notEqual(key, must(core.identityKey(must(core.parseIncomplete({ ...row, ...patch })))));
});

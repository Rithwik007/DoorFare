import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, must } from '../test-support/assertions.ts';

test('R16 identifiers have distinct namespaces and static types', () => {
  const journey = must(core.parseJourneyId('journey:synthetic_j'));
  const leg = must(core.parseLegId('leg:synthetic_l'));
  const request = must(core.parseRequestId('request:synthetic_r'));
  const place = must(core.parsePlaceKey('place:synthetic_s'));
  assert.equal(journey, 'journey:synthetic_j');
  bad(core.parseJourneyId(leg), 'id_namespace');
  bad(core.parseLegId(request), 'id_namespace');
  bad(core.parseRequestId(place), 'id_namespace');
  // @ts-expect-error A leg ID is not a journey ID.
  const wrong: core.JourneyId = leg;
  assert.equal(wrong, leg);
});

test('R16 identifier boundaries reject case, unicode, free text and trailing whitespace', () => {
  for (const [prefix, parse] of [
    ['journey:', core.parseJourneyId], ['leg:', core.parseLegId],
    ['request:', core.parseRequestId], ['place:', core.parsePlaceKey]
  ] as const) {
    const run = (input: unknown): core.Result<string,string> => parse(input);
    for (const v of [undefined, null, 1, {}, true]) bad(run(v), 'id_type');
    for (const v of ['', prefix]) bad(run(v), 'id_empty');
    for (const slug of ['x','a'.repeat(64),'synthetic_name-4']) assert.equal(must(run(prefix+slug)), prefix+slug);
    bad(run(prefix+'a'.repeat(65)), 'id_length');
    for (const slug of ['A','α','а','a\n','a ',' b','a b','x@y','a/b','a:b','a.b','1','_x','a,1'])
      bad(run(prefix+slug), 'id_characters');
    bad(run('https://example.invalid'), 'id_namespace');
  }
  assert.equal(must(core.parsePlaceKey('sample:synthetic_row')), 'sample:synthetic_row');
  bad(core.parsePlaceKey('policy:synthetic_row'), 'id_namespace');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';

test('D05 weekday anchors span Gregorian leap centuries and year limits', () => {
  for (const [day,name] of Object.entries({
    '0001-01-01':'Monday','1970-01-01':'Thursday','2000-01-01':'Saturday',
    '2000-02-29':'Tuesday','2024-02-29':'Thursday','2100-03-01':'Monday',
    '2026-12-16':'Wednesday','2026-12-17':'Thursday','9999-12-31':'Friday'
  })) assert.equal(must(core.weekday(must(core.parseDay(day)))),name);
  bad(core.weekday('2100-02-29'),'invalid_day');
});

test('D05 calendar accepts all 42 Thursday rows only under both possible mask orientations', () => {
  for (const row of sample.onward) assert.equal(must(core.checkCalendar(row.day,row.mask)),true);
  for (const [day,mask] of [
    ['2026-12-19','days:1111111'],['2026-12-17','days:0001000'],['2026-12-17','days:0000100'],
    ['2026-12-17','days:0000000'],['2026-12-17','days:11111111'],[null,null],['2026-12-17',1]
  ]) bad(core.checkCalendar(day,mask),'calendar_unverified');
});

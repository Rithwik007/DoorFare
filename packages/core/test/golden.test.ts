import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

for (const [file,input] of [['default',null],['0430','04:30:00']] as const) {
  test('EXPLAIN full golden text for '+file, () => {
    const text = core.renderReplay(must(core.replayView(sample,input)));
    const expected = readFileSync(join(import.meta.dirname,'../test-support/golden',file+'.txt'),'utf8');
    assert.equal(text+'\n',expected.replaceAll('\r\n','\n'));
  });
}

test('EXPLAIN five rendered table rows reproduce the retained second-level outcomes', () => {
  for (const [edit,...expected] of [
    ['04:30:00','04:30','04:45','04:45','KBS-3A at 04:45','05:12','KBS-3A at 04:55'],
    ['04:30:01','04:30:01','04:45:01','04:55','KBS-3A at 04:55','05:22','356-M at 05:00'],
    ['04:37:00','04:37','04:52','04:55','KBS-3A at 04:55','05:22','356-M at 05:00'],
    ['05:00:00','05:00','05:15','05:15','347-C KBS-LMG-CKBR at 05:15','05:38:25','352-B at 05:20'],
    ['08:00:01','08:00:01','08:15:01','—','—','—','—']
  ]) {
    const text = core.renderReplay(must(core.replayView(sample,edit)));
    const rows = text.split('\n').filter(l => /^\d\d:\d\d.* \| /.test(l));
    assert.equal(rows.length,2);
    assert.deepEqual(rows[1]?.replace(/  \[.*$/,'').split(' | '),expected);
  }
});

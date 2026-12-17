import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, frozen, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';

test('D06 zero slack at the leave-by second, independent station and post-metro walks', () => {
  const view = must(core.firstMile(sample));
  frozen(view);
  assert.equal(view.leaveBy.value.day, sample.day);
  assert.equal(core.formatElapsed(view.leaveBy.value.seconds),'16:00:00');
  assert.equal(view.streetWalk.value.toJSON(),'17');
  assert.equal(view.entry.value.toJSON(),'900');
  assert.equal(core.formatElapsed(view.metroDeparture.value.seconds),'16:15:17');
  assert.equal(core.formatElapsed(view.metroArrival.value.seconds),'16:29:12');
  assert.equal(view.postWalk.value.toJSON(),'74');
  assert.equal(core.formatElapsed(view.terminal.value.seconds),'16:30:26');
  assert.equal(view.slack?.value.toJSON(),'0');
  assert.ok(view.zeroSlack && !view.missedFeeder);
  assert.equal(view.reportingCutoff,'unknown');
  assert.equal(view.terminal.evidence.basis,'estimated');
  assert.equal(view.terminal.age,null);
  assert.equal(must(core.firstMile(sample,'15:59:59')).slack?.value.toJSON(),'1');
  const late = must(core.firstMile(sample,'16:00:01'));
  assert.ok(late.missedFeeder && !late.zeroSlack);
  assert.equal(late.slack,null);
  bad(core.firstMile(sample,'16:00:60'),'second_range');
});

test('D07 the later schedule wins, with the listing timestamp and 420 seconds of disagreement', () => {
  const view = must(core.resolveArrival(sample));
  frozen(view);
  assert.equal(view.mode,'comparison');
  assert.equal(view.planning,view.timetable);
  assert.equal(view.disagreement?.earlier,view.listing);
  assert.equal(view.disagreement?.later,view.timetable);
  assert.equal(view.disagreement?.difference.value.toJSON(),'420');
  assert.deepEqual(view.listing?.evidence,{basis:'scheduled',source:'sample:listing_8207',
    observedAt:sample.intercity.observedAt});
  assert.equal(view.listing?.age,null);
  assert.equal(view.timetable?.evidence.observedAt,null);
  assert.equal(view.timetable?.value.day,sample.day);
  assert.equal(view.timetable?.value.seconds.toJSON(),'103020');
});

test('D07 one approved record, no records and no implied approval', () => {
  for (const source of ['listing','timetable'] as const) {
    const view = must(core.resolveArrival(sample,null,source));
    assert.equal(view.mode,'single_source');
    assert.equal(view.planning,view[source]);
    assert.equal(view.disagreement,null);
  }
  const none = must(core.resolveArrival(sample,null,'none'));
  assert.equal(none.planning,null);
  assert.equal(none.mode,'unresolved');
  bad(core.resolveArrival(sample,null,'unmatched'),'arrival_sources');
});

test('D07 scenario keeps both records intact, validates seconds and resets to comparison', () => {
  const before = must(core.resolveArrival(sample));
  for (const edit of ['00:00:00','04:30','23:59:59']) {
    const view = must(core.resolveArrival(sample,edit));
    assert.equal(view.mode,'scenario');
    assert.equal(view.planning?.value.day,sample.dropDay);
    assert.equal(view.planning?.age,null);
    assert.deepEqual(view.planning?.evidence,{basis:'estimated',source:'scenario:edit',observedAt:null});
    assert.deepEqual(view.listing,before.listing);
    assert.deepEqual(view.timetable,before.timetable);
    assert.deepEqual(view.disagreement,before.disagreement);
    bad(core.resolveArrival(sample,'24:00'),'hour_range');
    assert.deepEqual(view.planning?.value,must(core.parseEdit(sample.dropDay,edit)));
  }
  assert.deepEqual(must(core.resolveArrival(sample)),before);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, frozen, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';

function time(t: core.Reading<core.ServiceInstant>|undefined|null) {
  if (!t) return null;
  const {hour,minute,second} = must(core.renderService(t.value));
  return [hour,minute,second].map(i => String(i).padStart(2,'0')).join(':');
}

const cases = [
  ['04:30:00','04:45:00','KBS-3A','04:45:00','05:12:00','KBS-3A','04:55:00'],
  ['04:30:01','04:45:01','KBS-3A','04:55:00','05:22:00','356-M','05:00:00'],
  ['04:37:00','04:52:00','KBS-3A','04:55:00','05:22:00','356-M','05:00:00'],
  ['05:00:00','05:15:00','347-C KBS-LMG-CKBR','05:15:00','05:38:25','352-B','05:20:00'],
  ['08:00:01','08:15:01',null,null,null,null,null]
] as const;

for (const [edit,ready,route,departure,gate,backup,next] of cases) {
  test('A01-core retained comparison at '+edit, () => {
    const result = must(core.plan(sample,edit));
    frozen(result);
    assert.equal(result.status,route ? 'recommended':'no_feasible');
    assert.equal(time(result.ready),ready);
    assert.equal(time(result.earliest?.departure),departure);
    assert.equal(result.primary?.route ?? null,route);
    assert.equal(time(result.primary?.departure),departure);
    assert.equal(time(result.primary?.gate),gate);
    assert.equal(result.backup?.route ?? null,backup);
    assert.equal(time(result.backup?.departure),next);
    assert.equal(result.label,'Private schedule replay · boarding unverified');
    assert.deepEqual(result.unverified,['reporting_cutoff','boarding_rights','accessible_path','seat_availability','terminal_cutoff']);
    if (!route) {
      assert.equal(result.outcome,'No feasible onward bus in this sample');
      assert.equal(result.rejections.length,42);
      assert.equal(time(result.blocking?.latest),'08:15:00');
      assert.equal(time(result.blocking?.ready),ready);
    } else {
      assert.equal(result.primary?.identity.kind,'incomplete');
      assert.equal(result.primary?.changes,1);
      assert.equal(result.primary?.gate.evidence.basis,'estimated');
      assert.equal(result.primary?.gate.age,null);
      assert.equal(result.primary?.departure.evidence.basis,'scheduled');
      assert.equal(result.primary?.fare.component.basis,'published');
      assert.equal(result.primary?.total.basis,'indicative-mixed');
    }
  });
}

test('A05-core default, reset, unresolved arrival, invalid edit and stop difference', () => {
  const original = must(core.plan(sample));
  assert.equal(time(original.arrival.planning),'04:37:00');
  assert.equal(original.arrival.disagreement?.difference.value.toJSON(),'420');
  assert.equal(time(original.primary?.departure),'04:55:00');
  assert.equal(time(original.primary?.stop),'05:19:08');
  const listing = must(core.plan(sample,null,'listing'));
  assert.equal(time(listing.primary?.stop),'05:09:08');
  const previous = JSON.stringify(listing);
  bad(core.plan(sample,'04:30:60'),'second_range');
  assert.equal(JSON.stringify(listing),previous);
  assert.deepEqual(must(core.plan(sample)),original);
  const unresolved = must(core.plan(sample,null,'none'));
  assert.equal(unresolved.status,'unresolved_arrival');
  assert.equal(unresolved.ready,null);
  assert.equal(unresolved.primary,null);
  assert.deepEqual(unresolved.rejections,[]);
  assert.deepEqual(unresolved.unverified,original.unverified);
});

test('D05 transfer budget includes the walk and rejection records the exact deficit', () => {
  const view = must(core.plan(sample,'04:30:01'));
  assert.equal(view.allowance.value.toJSON(),'900');
  assert.equal(view.transferWalk.value.toJSON(),'489');
  assert.equal(view.finalWalk.value.toJSON(),'172');
  const miss = view.rejections[0];
  assert.ok(miss && miss.reason === 'too_early');
  assert.equal(miss.alias,'sample:onward_00');
  assert.equal(miss.shortBy.value.toJSON(),'1');
  const last = must(core.plan(sample,'08:00:00'));
  assert.equal(time(last.primary?.departure),'08:15:00');
  assert.equal(last.backup,null);
  assert.equal(last.backupOutcome,'No backup in this sample');
});

test('A01-core create validates seven connected legs, three distinct fares and overnight evidence', () => {
  const built = must(core.assembleSample(sample,'journey:sample','request:sample'));
  frozen(built);
  assert.equal(built.session.receipts.length,1);
  assert.equal(built.session.receipts[0]?.outcome.outcome,'applied');
  assert.equal(built.journey.revision,1);
  assert.deepEqual(built.journey.legs.map(l => l.mode),
    ['walk','metro','walk','intercity_bus','walk','local_bus','walk']);
  for (const [i,leg] of built.journey.legs.entries()) {
    if (i) assert.equal(leg.from,built.journey.legs[i-1]?.to);
    assert.equal(leg.cost === null,leg.mode === 'walk');
    assert.equal(leg.reservation.state,'unknown');
    assert.notEqual(leg.departure?.evidence.source,'scenario:edit');
    assert.notEqual(leg.arrival?.evidence.source,'scenario:edit');
  }
  const intercity = built.journey.legs[3];
  assert.ok(intercity?.arrival && intercity.departure);
  assert.equal(intercity.arrival.value.day,sample.day);
  assert.equal(intercity.departure.value.day,sample.day);
  assert.equal(must(core.renderService(intercity.arrival.value)).day,sample.dropDay);
  assert.equal(core.formatElapsed(intercity.arrival.value.seconds),'28:37:00');
  assert.equal(built.journey.legs.at(-1)?.to,sample.places.gate);
  assert.equal(built.total.kind,'complete');
  assert.equal(built.total.basis,'indicative-mixed');
  assert.deepEqual(built.total.amount,{kind:'exact',paise:104500});
  assert.deepEqual(built.total.components.map(c => [c.basis,c.amount.kind === 'exact' && c.amount.paise]),
    [['published',4000],['observed',97000],['published',3500]]);
  assert.deepEqual(built.fares[1]?.observedAt,sample.intercity.observedAt);
  assert.deepEqual(must(core.journeyTotal(built.journey)),built.total);
  bad(core.assembleSample(sample,'invalid','request:sample'),'id_namespace');
});

test('D05 candidate checks refuse a wrong calendar and malformed or reversed times', () => {
  const day = sample.dropDay;
  const arrival = {day,seconds:'16200'}, depart = {day,seconds:'17100'}, stop = {day,seconds:'18548'};
  const check = (mask: unknown, a: unknown,b: unknown) => core.assessConnection(sample,arrival,mask,a,b);
  assert.equal(must(check('days:1111100',depart,stop)).reason,'eligible');
  assert.equal(must(check('days:0001000',depart,stop)).reason,'calendar_unverified');
  assert.equal(must(check('days:1111111',{...depart,day:'2026-12-19'},stop)).reason,'calendar_unverified');
  assert.equal(must(check('days:1111111',null,stop)).reason,'invalid');
  assert.equal(must(check('days:1111111',stop,depart)).reason,'invalid');
  assert.equal(must(check('days:1111111',depart,{...stop,day:sample.day})).reason,'invalid');
});

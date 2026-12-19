import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { frozen, must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';

const plan = (edit: string|null = null, sources = 'both') => must(core.plan(sample,edit,sources));
const base = plan();
const explain = (edit: string|null = null, sources = 'both') => core.explainPlan(sample,plan(edit,sources),base);

const golden = [
  ['04:30:00','earliest_feasible_chosen','0',undefined,
    'Arriving at 04:30 leaves you ready at 04:45, so the 04:45 bus gets you to the gate soonest.'],
  ['04:30:01','bus_too_early','599','1',
    'Arriving at 04:30:01 leaves you ready at 04:45:01, so the 04:45 bus is one second too early and the 04:55 bus gets you to the gate soonest.'],
  ['04:37:00','bus_too_early','180','420',
    'Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest.'],
  ['05:00:00','bus_too_early','0','300',
    'Arriving at 05:00 leaves you ready at 05:15, so the 05:10 bus is too early and the 05:15 bus gets you to the gate soonest.'],
  ['08:00:01','no_feasible_option',undefined,'1',
    'No feasible onward bus in this sample. You would be ready at 08:15:01; the latest retained departure is 08:15:00, 1 second too early. This does not mean services have ended.']
] as const;

for (const [edit,code,slack,short,text] of golden) {
  test('EXPLAIN structured connection and exact sentence for '+edit, () => {
    const input = plan(edit);
    const result = core.explainPlan(sample,input);
    frozen(result);
    const line = result.connection;
    assert.equal(line.code,code);
    assert.equal(line.text,text);
    assert.equal(core.explainConnection(sample,input),text);
    assert.equal(line.facts.arrival?.evidence.source,'scenario:edit');
    assert.deepEqual(line.facts.ready,input.ready);
    assert.deepEqual(line.facts.allowance,input.allowance);
    assert.equal(line.facts.primary?.tripRef,input.primary?.alias);
    assert.equal(line.facts.primary?.slack?.toJSON(),slack);
    assert.equal(line.facts.missed?.shortBy.value.toJSON(),short);
    if (line.facts.missed) {
      const miss = line.facts.missed;
      assert.ok(input.rejections.some(r => r.alias === miss.tripRef && r.reason === 'too_early'));
      assert.equal(miss.departure.evidence.source,miss.tripRef);
    }
    assert.equal(result.comparison,null);
  });
}

test('EXPLAIN facts preserve service day, evidence, gate delta and paise in JSON', () => {
  const original = explain();
  const edited = explain('04:30:00');
  const saved = JSON.parse(JSON.stringify(original));
  assert.equal(saved.sources.code,'source_disagreement_later_wins');
  assert.equal(saved.sources.facts.disagreement.difference.value,'420');
  assert.equal(saved.connection.facts.arrival.evidence.source,'sample:static_8207');
  assert.deepEqual(saved.connection.facts.arrival.value,{day:sample.day,seconds:'103020'});
  assert.equal(saved.connection.facts.primary.slack,'180');
  assert.equal(saved.connection.facts.primary.tripRef,base.primary?.alias);
  assert.equal(saved.fare.facts.amount.paise,104500);
  assert.equal(saved.fare.facts.components.length,3);
  assert.equal(edited.comparison?.facts.difference.toJSON(),'600');
  assert.equal(edited.backup?.facts.backup?.tripRef,base.primary?.alias);
  assert.deepEqual(edited.sources.facts.listing,original.sources.facts.listing);
  assert.deepEqual(edited.sources.facts.timetable,original.sources.facts.timetable);
  assert.equal(explain('08:00:01').fare,null);
  assert.doesNotMatch(JSON.stringify(must(core.replayView(sample))),/sample:|scenario:|policy:/);
});

test('EXPLAIN fixed templates take only facts and code, ignoring any previous text', () => {
  const {connection} = explain('04:30:01');
  const {code,facts} = connection;
  assert.ok(facts.missed);
  const before = JSON.stringify(facts);
  assert.equal(core.renderExplanation({code,facts}),connection.text);
  const changed = {...facts,missed:{...facts.missed,
    shortBy:{...facts.missed.shortBy,value:must(core.seconds(2))}}};
  const stale = {...connection,facts:changed};
  assert.equal(core.renderExplanation(stale),connection.text.replace('one second','2 seconds'));
  assert.equal(JSON.stringify(facts),before);
  assert.deepEqual(explain('04:30:01').connection,connection);
});

test('EXPLAIN every reason has a reachable template and renders from its facts alone', () => {
  const early = plan('04:30');
  assert.ok(early.backup);
  const faster = {...early.backup,gate:{...early.backup.gate,value:must(core.parseEdit(sample.dropDay,'05:11'))}};
  const inversion = core.explainPlan(sample,{...early,primary:faster});
  const cases = [explain(),explain('04:30'),explain(null,'listing'),explain(null,'none'),
    explain('08:00'),explain('08:00:01'),inversion];
  const expected = {
    source_disagreement_later_wins:true, scenario_arrival:true, single_source:true, arrival_unavailable:true,
    earliest_feasible_chosen:true, bus_too_early:true, later_departure_chosen:true,
    no_feasible_option:true, connection_unknown:true, gate_comparison:true,
    backup_available:true, no_backup:true, fare_summary:true, invalid_arrival:true
  } satisfies Record<core.ReasonCode,true>;
  const seen = new Set<core.ReasonCode>();
  for (const item of [...cases.flatMap(v => Object.values(v)),core.explainArrivalError('hour_range')]) {
    if (!item) continue;
    assert.ok(item.text.length);
    assert.equal(core.renderExplanation(item),item.text);
    seen.add(item.code);
  }
  assert.deepEqual([...seen].sort(),Object.keys(expected).sort());
});

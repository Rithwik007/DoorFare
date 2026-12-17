import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { must } from '../test-support/assertions.ts';
import { sample } from '../test-support/sample.ts';

const view = (edit: string|null = null, sources = 'both') => must(core.plan(sample,edit,sources));
const original = view(), early = view('04:30');
const connection = (edit: string|null) => core.explainConnection(sample,view(edit));

test('EXPLAIN compare the two observed schedules and keep the edited input separate', () => {
  assert.equal(core.explainSources(original),
    'The operator listing shows 04:30 at Kempegowda; the static timetable shows 04:37. They differ by 7 minutes, so planning uses the later time, 04:37.');
  assert.equal(core.explainSources(early),
    'You entered 04:30 as your arrival. The recorded times (04:30 listing, 04:37 timetable) are unchanged.');
  assert.equal(core.explainSources(view(null,'listing')),'Only the operator listing is available. Planning uses 04:30.');
  assert.equal(core.explainSources(view(null,'timetable')),'Only the static timetable is available. Planning uses 04:37.');
  assert.equal(core.explainSources(view(null,'none')),'No approved arrival time is available at Kempegowda.');
  assert.equal(core.explainSources(view('04:30','none')),'You entered 04:30 as your arrival. No approved arrival time is available at Kempegowda.');
  assert.equal(core.explainSources(view(null)),core.explainSources(original));
});

test('EXPLAIN an inclusive transfer, the latest miss, and the last retained departure', () => {
  assert.equal(connection(null),'Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest.');
  assert.equal(connection('04:30'),'Arriving at 04:30 leaves you ready at 04:45, so the 04:45 bus gets you to the gate soonest.');
  assert.equal(connection('04:30:01'),'Arriving at 04:30:01 leaves you ready at 04:45:01, so the 04:45 bus is one second too early and the 04:55 bus gets you to the gate soonest.');
  assert.equal(connection('04:31'),'Arriving at 04:31 leaves you ready at 04:46, so the 04:45 bus is 1 minute too early and the 04:55 bus gets you to the gate soonest.');
  assert.equal(connection('05:00'),'Arriving at 05:00 leaves you ready at 05:15, so the 05:10 bus is too early and the 05:15 bus gets you to the gate soonest.');
  assert.equal(connection('08:00:01'),'No feasible onward bus in this sample. You would be ready at 08:15:01; the latest retained departure is 08:15:00, 1 second too early. This does not mean services have ended.');
  assert.equal(core.explainConnection(sample,view(null,'none')),'Without an arrival time, the onward connection is unknown.');
  assert.ok(connection('23:59:59').includes('00:14:59 next day'));
});

test('EXPLAIN a later departure can reach the gate earlier', () => {
  assert.ok(early.primary && early.backup);
  const later = {...early.backup,gate:{...early.backup.gate,value:must(core.parseEdit(sample.dropDay,'05:11'))}};
  const result = {...early,primary:later};
  assert.equal(core.explainConnection(sample,result),
    'Arriving at 04:30 leaves you ready at 04:45, so the 04:55 bus gets you to the gate soonest. The 04:45 bus leaves first but reaches the gate at 05:12 instead of 05:11.');
});

test('EXPLAIN the computed gate difference in both directions, unchanged trips and backups', () => {
  assert.equal(core.comparePlans(original,early),
    'Compared with arriving at 04:37, arriving at 04:30 gets you to Gate 1 10 minutes earlier (05:12 instead of 05:22), because the 04:45 bus becomes catchable.');
  assert.equal(core.comparePlans(early,original),
    'Compared with arriving at 04:30, arriving at 04:37 gets you to Gate 1 10 minutes later (05:22 instead of 05:12), because the 04:45 bus is now too early.');
  assert.equal(core.comparePlans(original,view('04:30:01')),
    'Both arrivals lead to the same estimated Gate 1 time of 05:22.');
  assert.equal(core.comparePlans(original,view('08:00:01')),null);
  assert.equal(core.explainBackup(early),'If you miss it: the next best is the 04:55 KBS-3A, gate about 05:22');
  assert.equal(core.explainBackup(view('08:00')),'No backup in this sample');
});

test('EXPLAIN every planner source has a human name and all durations keep whole seconds', () => {
  const found = new Set<string>();
  function collect(value: unknown) {
    if (!value || typeof value !== 'object') return;
    for (const [k,v] of Object.entries(value)) {
      if (k === 'source' && typeof v === 'string') found.add(v);
      else collect(v);
    }
  }
  collect(original);
  collect(early);
  for (const row of sample.onward) collect(view(core.formatElapsed(must(core.subtractSeconds(row.departure,sample.allowance)).seconds)));
  assert.ok(found.has('scenario:edit') && found.has('sample:onward_41'));
  for (const key of found) assert.ok(core.sourceName(key),'missing human source');
  assert.equal(core.sourceName('sample:other'),null);
  for (const [n,word] of [[0,'zero seconds'],[1,'one second'],[59,'59 seconds'],[60,'1 minute'],
    [61,'1 minute one second'],[420,'7 minutes'],[489,'8 minutes 9 seconds'],[3600,'60 minutes']] as const)
    assert.equal(core.durationText(must(core.seconds(n))),word);
});

test('EXPLAIN fares use integer paise and incomplete prices always say subtotal', () => {
  assert.ok(original.primary);
  const total = original.primary.total;
  assert.equal(core.fareEquation(total),'4,000 + 97,000 + 3,500 = 104,500 paise (₹1,045 indicative)');
  const missing = {name:'Synthetic',source:'sample:synthetic',basis:'missing',amount:{kind:'missing'}};
  assert.equal(core.fareEquation(must(core.sumComponents([total.components[0],missing]))),
    '4,000 + unknown = subtotal 4,000 paise (₹40 indicative)');
  assert.equal(core.fareEquation(must(core.sumComponents([missing]))),'Fare unknown. No subtotal is available.');
});

test('EXPLAIN invalid arrival edits keep the last valid calculation', () => {
  for (const [code,text] of Object.entries({
    edit_format:'Enter an arrival as HH:MM or HH:MM:SS.',hour_range:'Use an hour from 00 to 23.',
    minute_range:'Use minutes from 00 to 59.',second_range:'Use seconds from 00 to 59.'
  })) assert.equal(core.arrivalError(code),text+' The last valid result is kept.');
});

test('EXPLAIN replay covers the full trip with public labels and the comparison', () => {
  const report = must(core.replayView(sample));
  const text = core.renderReplay(report);
  assert.ok(text.startsWith('Private schedule replay · boarding unverified'));
  for (const part of ['reporting cut-off','boarding rights','accessible path','seat availability','terminal cut-off',
    '16:00','16:15:17','16:29:12','16:30:26','17:30','8 minutes 9 seconds','2 minutes 52 seconds',
    'CHRIST Central Campus Gate 1','No checkout total is known.',core.comparePlans(original,early)])
    assert.ok(part && text.includes(part));
  assert.doesNotMatch(JSON.stringify(report),/sample:|scenario:|policy:|days:|displayedSeats|selected_options|\b30 seats\b|[a-f0-9]{40}/);
  for (const line of text.split('\n').filter(l => /\d\d:\d\d|₹|\d+ (?:seconds|minutes)/.test(l))) {
    assert.match(line,/age unknown/);
    assert.match(line,/estimated|observed|scheduled|published/);
  }
});

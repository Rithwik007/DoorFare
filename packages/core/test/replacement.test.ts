import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { bad, must } from '../test-support/assertions.ts';
import { create, lock, send, started } from '../test-support/commands.ts';
import { bus, exact, journeyId, time, walk } from '../test-support/legs.ts';

// Decision 0014: one atomic set of reviewed replacements, and an explicit activation command.
// Fixture journey: bus 16:40:00 → 28:37:00 (leg:synthetic_bus), then a walk (leg:synthetic_walk).
const later = () => ({...bus(), departure:time('61000'), arrival:time('104020'), cost:exact(12)});
const timedWalk = (dep:string, arr:string) => ({...walk(), departure:time(dep), arrival:time(arr)});
const replaceLegs = (revision:number, replacements:unknown, requestId = 'request:synthetic_set') =>
  ({op:'replaceLegs', journeyId, requestId, expectedRevision:revision, replacements});
const activate = (revision:number, requestId = 'request:synthetic_activate') => ({op:'activate', journeyId, requestId, expectedRevision:revision});
const both = () => [{legId:'leg:synthetic_bus', replacement:later()}, {legId:'leg:synthetic_walk', replacement:timedWalk('104020','104320')}];

test('R30 a set of replacements applies as one revision, with one receipt', () => {
  const r = send(started(), replaceLegs(1, both()));
  assert.equal(r.response.outcome, 'applied');
  assert.equal(r.response.resultRevision, 2);
  assert.equal(r.session.receipts.length, 2);
  const j = r.response.currentJourney;
  assert.ok(j);
  assert.deepEqual(j.legs.map(l => [l.id, l.departure?.value.seconds.toJSON() ?? null]),
    [['leg:synthetic_bus','61000'],['leg:synthetic_walk','104020']]);
  // Total: 12 paise for the new bus; the walk has no cost.
  assert.deepEqual(JSON.parse(JSON.stringify(must(core.journeyTotal(j)).amount)), {kind:'exact', paise:12});
});

test('R30 a locked member rejects the whole set and changes nothing, byte for byte', () => {
  const locked = send(started(), lock(1)).session;
  const before = JSON.stringify(locked.journeys);
  const r = send(locked, replaceLegs(2, both()));
  assert.deepEqual([r.response.outcome, r.response.reason], ['rejected', 'locked_leg']);
  assert.equal(JSON.stringify(r.session.journeys), before);
  // Replacing only the unlocked walk is allowed and leaves the locked bus identical.
  const ok = send(locked, replaceLegs(2, [{legId:'leg:synthetic_walk', replacement:timedWalk('103020','103320')}], 'request:walk_only'));
  assert.equal(ok.response.outcome, 'applied');
  assert.equal(JSON.stringify(ok.response.currentJourney?.legs[0]), JSON.stringify(locked.journeys[0]?.legs[0]));
});

test('R17 a replacement set is refused when empty, too large, duplicated, stale or not fresh', () => {
  const s = started();
  for (const [replacements, code] of [
    [[], 'replacement_set'], ['x', 'replacement_set'],
    [Array.from({length:9}, () => ({legId:'leg:synthetic_walk', replacement:walk()})), 'replacement_set'],
    [[both()[1], both()[1]], 'duplicate_replacement'],
    [[{legId:'leg:synthetic_missing', replacement:walk()}], 'leg_not_found'],
    [[{legId:'leg:synthetic_walk', replacement:bus()}], 'replacement_id'],
    [[{legId:'leg:synthetic_walk', replacement:{...walk(), progress:'onboard'}}], 'fresh_leg_required']
  ] as const) {
    const r = send(s, replaceLegs(1, replacements));
    assert.deepEqual([r.response.outcome, r.response.reason], ['rejected', code], code);
    assert.equal(r.session.journeys[0]?.revision, 1);
  }
  assert.equal(send(s, replaceLegs(0, both())).response.reason, 'revision_conflict');
  assert.equal(send(s, {...replaceLegs(1, both()), extra:true}).response.reason, 'command_shape');
});

test('R17 a retried replacement set replays its receipt; reusing the request id for another set conflicts', () => {
  const first = send(started(), replaceLegs(1, both()));
  const again = send(first.session, replaceLegs(1, both()));
  assert.deepEqual([again.response.replay, again.response.resultRevision, again.session.receipts.length], [true, 2, 2]);
  const other = send(first.session, replaceLegs(1, [both()[1]]));
  assert.equal(other.response.reason, 'request_id_conflict');
});

test('R30 previewing a set writes nothing and reports every changed leg and the totals', () => {
  const s = started();
  const p = must(core.previewReplacements(s, {journeyId, replacements:both()}));
  assert.equal(p.baseRevision, 1);
  assert.deepEqual(p.changes.map(c => [c.legId, c.departure.after?.seconds.toJSON() ?? null]),
    [['leg:synthetic_bus','61000'],['leg:synthetic_walk','104020']]);
  assert.deepEqual(JSON.parse(JSON.stringify([p.before.amount, p.after.amount])), [{kind:'exact', paise:11}, {kind:'exact', paise:12}]);
  assert.equal(s.receipts.length, 1, 'a preview never writes');
  const locked = send(s, lock(1)).session;
  const blocked = core.previewReplacements(locked, {journeyId, replacements:both()});
  assert.deepEqual(blocked, {ok:false, error:'locked_leg', legId:'leg:synthetic_bus', lockedAffected:true});
  bad(core.previewReplacements(s, {journeyId, replacements:[]}), 'replacement_set');
});

test('R07 activation is an explicit command: draft becomes active once, then further activation is refused', () => {
  const s = started();
  assert.equal(s.journeys[0]?.plan, 'draft');
  const on = send(s, activate(1));
  assert.deepEqual([on.response.outcome, on.response.currentJourney?.plan, on.response.resultRevision], ['applied', 'active', 2]);
  // Legs and locks are untouched by activation.
  assert.equal(JSON.stringify(on.response.currentJourney?.legs), JSON.stringify(s.journeys[0]?.legs));
  const twice = send(on.session, activate(2, 'request:again'));
  assert.deepEqual([twice.response.outcome, twice.response.reason], ['rejected', 'plan_state']);
  // An active journey can still take a reviewed recovery set.
  assert.equal(send(on.session, replaceLegs(2, both())).response.outcome, 'applied');
  assert.equal(send(core.newSession(), activate(0)).response.reason, 'revision_conflict');
});

test('core exports the clock formatter the canvas needs', () => {
  assert.equal(core.clockText({day:must(core.parseDay('2026-12-16')), seconds:must(core.parseSeconds('103020'))}, '2026-12-17'), '04:37');
});

test('R30 a set is judged as a whole: members that are only valid together apply together', () => {
  // Bus 16:40 → 28:37, then a walk 28:37 → 28:42. Moving the bus alone to 28:57 would overlap the walk.
  const s = send(core.newSession(), create([bus(), timedWalk('103020','103320')])).session;
  const alone = send(s, {op:'replaceLeg', journeyId, requestId:'request:bus_only', expectedRevision:1, legId:'leg:synthetic_bus', replacement:later()});
  assert.deepEqual([alone.response.outcome, alone.response.reason], ['rejected', 'journey_order']);
  const together = send(s, replaceLegs(1, both()));
  assert.equal(together.response.outcome, 'applied');
  assert.ok(core.previewReplacements(s, {journeyId, replacements:both()}).ok);
});

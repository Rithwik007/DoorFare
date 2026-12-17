import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newSession } from '../src/index.ts';
import { frozen } from '../test-support/assertions.ts';
import { create, lock, replace, send } from '../test-support/commands.ts';
import { bus, walk, time } from '../test-support/legs.ts';
import { incomplete } from '../test-support/identities.ts';

function generator(seed:number) {
  let state = seed;
  return (n:number) => {
    state = (Math.imul(1664525,state) + 1013904223) >>> 0;
    return Math.floor(state * n / 4294967296);
  };
}

function exercise(seed:number) {
  const next = generator(seed);
  let current = newSession();
  const history: unknown[] = [];
  const successes: { cmd: unknown; revision: number }[] = [];
  const first = create([next(2) ? bus() : { ...bus(),identity:incomplete() },walk()]);
  for (let i=0; i<18; i++) {
    const prior = current.journeys[0];
    const revision = prior?.revision ?? 0;
    const id = 'request:synthetic_' + i;
    const choice = next(9);
    const changed = { ...walk(), arrival:time(String(110000 + next(50))) };
    const cmd = i === 0 ? first
      : choice === 0 ? history[next(history.length)]
      : choice === 1 ? replace(revision-1,id)
      : choice === 2 ? replace(revision+1,id)
      : choice === 3 ? lock(revision,id)
      : choice === 4 ? replace(revision,id,bus(),bus().id)
      : choice === 5 ? replace(revision,first.requestId,changed)
      : choice === 6 ? lock(revision,id,walk().id)
      : choice === 7 ? replace(revision,id,{...walk(),from:'place:synthetic_gap'})
      : replace(revision,id,changed);
    history.push(cmd);
    try {
      const bytes = JSON.stringify(current);
      const {session,response} = send(current,cmd);
      assert.equal(JSON.stringify(current),bytes);
      assert.ok(Object.isFrozen(session) && Object.isFrozen(session.receipts) && Object.isFrozen(session.journeys));
      const applied = response.outcome === 'applied' && !response.replay;
      assert.equal(response.currentRevision,revision + Number(applied));
      const journey = session.journeys[0];
      assert.ok(journey);
      assert.equal(response.currentJourney,journey);
      assert.equal(journey.revision,response.currentRevision);
      if (applied) {
        assert.equal(response.resultRevision,journey.revision);
        successes.push({cmd,revision:journey.revision});
      } else assert.equal(journey,prior);
      for (const [index,leg] of (prior?.legs ?? []).entries()) {
        if (leg.lock) assert.equal(journey.legs[index],leg);
      }
      for (const [index,receipt] of current.receipts.entries())
        assert.equal(session.receipts[index],receipt);
      const unique = new Set(session.receipts.map(r=>r.requestId));
      assert.equal(unique.size,session.receipts.length);
      assert.equal(session.receipts.length,current.receipts.length +
        Number(!response.replay && response.reason !== 'request_id_conflict'));
      for (const accepted of successes) {
        const check = send(session,accepted.cmd);
        assert.equal(check.session,session);
        assert.equal(check.response.replay,true);
        assert.equal(check.response.outcome,'applied');
        assert.equal(check.response.resultRevision,accepted.revision);
        assert.equal(check.response.currentRevision,journey.revision);
      }
      current=session;
      if (i === 17) frozen(current);
    } catch (cause) {
      // Each shorter prefix already passed all assertions, including all prior replays.
      throw new Error('seed='+seed+' shortest failing prefix='+JSON.stringify(history),{cause});
    }
  }
}

test('R17 stateful invariants across 500 seeded sequences with retries, locks and conflicting edits', () => {
  for (let seed=0xD1200;seed<0xD1200+500;seed++) exercise(seed);
});

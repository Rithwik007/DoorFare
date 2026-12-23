import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createMemory, emptyMemoryPort, localRegistry, openSqliteRepository, parseSample } from '@doorfare/agent-orchestrator';
import type { Provider } from '@doorfare/agent-orchestrator';
import { createApp } from '../src/app.ts';

// Task 22 · Milestone 3 acceptance replay. One traveller session goes through every write the
// product has (save, lock, re-plan after a late bus, start trip). Then the process "restarts"
// with the model refused and memory switched off, and finally with the store removed. Exact
// records must come back; supplied-input facts must not change; nothing may touch the network.

const parsed = parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8')));
if (!parsed.ok) throw new Error('sample');
const sample = parsed.value;
type Body = Record<string,unknown>;
const json = (r:{body:unknown}) => r.body as Body;
let n = 0;
const ids = () => 'acceptance'+String(++n).padStart(10,'0');

test('A08 A10 A11 M3 acceptance: exact restore after restart, provider denied, memory off, store removed, zero network',async()=>{
  const realFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = (async () => { attempts++; throw new Error('network refused in acceptance test'); }) as typeof fetch;
  const denied:Provider = {id:'denied',propose:async () => { throw new Error('provider denied'); }} as unknown as Provider;
  const dir = mkdtempSync(join(tmpdir(),'doorfare-acceptance-'));
  try {
    const path = join(dir,'state.db');
    const repo1 = openSqliteRepository(path);
    const {localRules} = await import('@doorfare/agent-orchestrator');
    const app1 = createApp({sample,newId:ids,providerLabel:'local',provider:localRules,repository:repo1});
    const s = json(await app1.handle('POST','/api/session',{}));
    const baseline = s.view as Body;
    const save = ((json(await app1.handle('POST','/api/say',{id:s.id,message:'Save this journey'})).turn as Body).pending as Body);
    await app1.handle('POST','/api/confirm',{id:s.id,approval:save.approval});
    const lock = ((json(await app1.handle('POST','/api/book',{id:s.id,mode:'intercity_bus'})).turn as Body).pending as Body);
    await app1.handle('POST','/api/confirm',{id:s.id,approval:lock.approval});
    const late = json(await app1.handle('POST','/api/recover',{id:s.id,delayMinutes:10}));
    const option = ((late.recovery as Body).options as Body[])[0];
    // A refusal on the way: an unknown approval never reaches core, so nothing is sent or stored.
    const refused = json(await app1.handle('POST','/api/recover/confirm',{id:s.id,approval:'f'.repeat(64)}));
    assert.equal((refused.outcome as Body).code,'no_pending_approval');
    await app1.handle('POST','/api/recover/confirm',{id:s.id,approval:option?.approval});
    const final = json(await app1.handle('POST','/api/activate',{id:s.id}));
    assert.deepEqual([(final.view as Body).revision,(final.view as Body).active,((final.view as Body).recovered as Body).service],[4,true,'KBS-3A']);
    const stored = repo1.load('session:'+String(s.id));
    assert.deepEqual(stored.map(e => [e.outcome,e.replay]),[['applied',false],['applied',false],['applied',false],['applied',false]]);
    repo1.close();

    // Restart 1: a new process, the model refused, memory switched off. The record comes back exactly.
    const repo2 = openSqliteRepository(path);
    const memory = createMemory(emptyMemoryPort,localRegistry(),() => 'bank_unused_000');
    const app2 = createApp({sample,newId:ids,providerLabel:'denied',provider:() => denied,repository:repo2,memory,memoryLabel:'off'});
    const back = json(await app2.handle('POST','/api/session',{resume:s.id}));
    assert.equal(back.resumed,true);
    assert.deepEqual(back.view,final.view);
    assert.deepEqual(repo2.load('session:'+String(s.id)),stored);
    // A question still gets the checked local answer; the denied model is never needed for facts.
    const asked = json(await app2.handle('POST','/api/say',{id:s.id,message:'When do I leave?'}));
    assert.ok(typeof (asked.turn as Body).text === 'string' && ((asked.turn as Body).text as string).length > 0);
    assert.equal(json(await app2.handle('POST','/api/memory',{owner:'m_acceptance0000000001'})).note,'No memory used');
    // Retrying the start-trip tap after the restart replays; nothing new is written.
    const again = json(await app2.handle('POST','/api/activate',{id:s.id}));
    assert.deepEqual([(again.outcome as Body).status,(again.view as Body).revision],['replayed',4]);
    repo2.close();

    // Restart 2: the store is gone. The saved session cannot come back, and nothing is invented:
    // a fresh session shows exactly the same supplied-input facts as the first one did.
    rmSync(path,{force:true}); rmSync(path+'-wal',{force:true}); rmSync(path+'-shm',{force:true});
    const app3 = createApp({sample,newId:ids,providerLabel:'denied',provider:() => denied});
    const fresh = json(await app3.handle('POST','/api/session',{resume:s.id}));
    assert.equal(fresh.resumed,false);
    assert.deepEqual(fresh.view,baseline);
    assert.equal(attempts,0,'no network attempt anywhere');
  } finally {
    globalThis.fetch = realFetch;
    rmSync(dir,{recursive:true,force:true});
  }
});

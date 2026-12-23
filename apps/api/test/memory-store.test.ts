import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createMemory, localMemoryPort } from '@doorfare/agent-orchestrator';
import { fileRegistry, keyedBank, keyedRegistry } from '../src/memory-store.ts';

// Decision 0033: a deployment without a persistent disk loses memory-owners.json when it sleeps.
// With a server secret the bank alias is derived from the owner id, so the same remote bank is
// found again after the browser re-sends consent.
const secret = 'test-secret-'.padEnd(40,'x');
const owner = 'm_ownerOwnerOwnerOwner01';

test('keyed bank aliases are stable, opaque and valid Hindsight bank ids', () => {
  const a = keyedBank(secret,owner);
  assert.equal(a, keyedBank(secret,owner));
  assert.notEqual(a, keyedBank(secret,'m_ownerOwnerOwnerOwner02'));
  assert.notEqual(a, keyedBank(secret.replace('x','y'),owner));
  assert.match(a, /^b_[A-Za-z0-9_-]{24}$/);
  assert.ok(!a.includes(owner));
  assert.throws(() => keyedRegistry(fileRegistry(join(tmpdir(),'unused.json')),'short'), /memory_secret_short/);
});

test('preferences survive the host losing its registry file once consent is re-sent', async () => {
  const remote = localMemoryPort();              // stands in for Hindsight Cloud, which keeps its data
  const dirA = mkdtempSync(join(tmpdir(),'df-mem-a-'));
  const dirB = mkdtempSync(join(tmpdir(),'df-mem-b-'));
  try {
    const before = createMemory(remote, keyedRegistry(fileRegistry(join(dirA,'owners.json')),secret), () => 'b_randomRandom01');
    assert.deepEqual(before.setConsent(owner,true), {ok:true});
    assert.deepEqual(await before.write(owner,'walking_speed','slower'), {ok:true});
    // Fresh host, empty folder: the registry is gone.
    const after = createMemory(remote, keyedRegistry(fileRegistry(join(dirB,'owners.json')),secret), () => 'b_randomRandom02');
    assert.equal((await after.read(owner)).used, false);        // no consent record yet: nothing read
    assert.deepEqual(after.setConsent(owner,true), {ok:true});  // the device re-sends the traveller's choice
    const back = await after.read(owner);
    assert.equal(back.note, 'From memory');
    assert.deepEqual(back.preferences, {walking_speed:'slower'});
    // Forget still empties the remote bank.
    assert.deepEqual(await after.forget(owner), {ok:true});
    assert.deepEqual(JSON.parse(remote.snapshot()), {});
  } finally { rmSync(dirA,{recursive:true,force:true}); rmSync(dirB,{recursive:true,force:true}); }
});

test('without a secret a lost registry means a new random bank (the old behaviour)', async () => {
  const remote = localMemoryPort();
  const dir = mkdtempSync(join(tmpdir(),'df-mem-c-'));
  try {
    const a = createMemory(remote, fileRegistry(join(dir,'a.json')), () => 'b_randomRandom01');
    a.setConsent(owner,true); await a.write(owner,'walking_speed','slower');
    const b = createMemory(remote, fileRegistry(join(dir,'b.json')), () => 'b_randomRandom02');
    b.setConsent(owner,true);
    assert.deepEqual((await b.read(owner)).preferences, {});
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('an unwritable state folder never throws from the registry (live Render crash, decision 0034)', () => {
  // On Render the container user could not create data/state; the throw escaped the request
  // handler and killed the process. The registry keeps working in memory instead.
  const dir = mkdtempSync(join(tmpdir(),'df-mem-ro-'));
  try {
    const blocker = join(dir,'file');
    writeFileSync(blocker,'x');
    const reg = fileRegistry(join(blocker,'state','owners.json'));   // parent is a file: mkdir fails on every OS
    const record = {bank:'b_bankBankBankBank01',consent:true,pendingDeletion:false};
    assert.doesNotThrow(() => reg.set(owner,record));
    assert.equal(reg.get(owner)?.bank,'b_bankBankBankBank01');
    assert.doesNotThrow(() => reg.remove(owner));
    assert.equal(reg.get(owner),undefined);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

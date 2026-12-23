import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { localMemoryPort, localRegistry } from '@doorfare/agent-orchestrator';
import type { MemoryItem, MemoryPort, OwnerRecord, OwnerRegistry } from '@doorfare/agent-orchestrator';

// File persistence for the local memory store and the private owner-to-bank registry.
// One JSON file each, written atomically (temporary file, then rename). The files live in the
// ignored data folder and hold only opaque ids, consent flags and the closed preference labels.

function load<T>(path:string, empty:T):T {
  if (!existsSync(path)) return empty;
  try {
    const parsed = JSON.parse(readFileSync(path,'utf8')) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as T : empty;
  } catch { return empty; }
}
function save(path:string, text:string) {
  mkdirSync(dirname(path),{recursive:true});
  const tmp = path+'.tmp';
  writeFileSync(tmp,text,'utf8');
  renameSync(tmp,path);
}

function trySave(path:string, text:string) { try { save(path,text); } catch { /* stays in memory */ } }

export function fileRegistry(path:string):OwnerRegistry {
  const inner = localRegistry(load<Record<string,OwnerRecord>>(path,{}));
  return Object.freeze({
    get:inner.get,
    // Best effort: an unwritable state folder must not take the server down (decision 0034). The
    // registry keeps working in memory; with DOORFARE_MEMORY_SECRET the browser's re-sent consent restores it.
    set(owner:string, record:OwnerRecord) { inner.set(owner,record); trySave(path,inner.snapshot()); },
    remove(owner:string) { inner.remove(owner); trySave(path,inner.snapshot()); }
  });
}

export function fileMemoryPort(path:string):MemoryPort {
  const inner = localMemoryPort(load<Record<string,Record<string,MemoryItem>>>(path,{}));
  return Object.freeze({
    async retain(bank:string, item:MemoryItem) { await inner.retain(bank,item); save(path,inner.snapshot()); },
    recall:inner.recall,
    async deleteBank(bank:string) { await inner.deleteBank(bank); save(path,inner.snapshot()); }
  });
}

// Keyed bank aliases (decision 0033). With a server secret, the bank alias is an HMAC of the owner
// id instead of a random value, so a host that loses its files (a free deployment that sleeps)
// finds the same bank again once the browser re-sends its consent. The memory service sees only
// the alias; the owner id never leaves this host, and the alias cannot be reversed without the secret.
export const keyedBank = (secret:string, owner:string) =>
  'b_'+createHmac('sha256',secret).update('doorfare-memory-bank\u0000'+owner).digest().subarray(0,18).toString('base64url');

export function keyedRegistry(inner:OwnerRegistry, secret:string):OwnerRegistry {
  if (secret.length < 32) throw new Error('memory_secret_short');
  return Object.freeze({
    get:inner.get,
    set(owner:string, record:OwnerRecord) { inner.set(owner,Object.freeze({...record,bank:keyedBank(secret,owner)})); },
    remove:inner.remove
  });
}

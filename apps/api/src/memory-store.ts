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

export function fileRegistry(path:string):OwnerRegistry {
  const inner = localRegistry(load<Record<string,OwnerRecord>>(path,{}));
  return Object.freeze({
    get:inner.get,
    set(owner:string, record:OwnerRecord) { inner.set(owner,record); save(path,inner.snapshot()); },
    remove(owner:string) { inner.remove(owner); save(path,inner.snapshot()); }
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

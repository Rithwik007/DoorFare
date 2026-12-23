// Experiential memory behind a port (decisions 0011 and 0028).
//
// Memory may hold exactly two traveller preferences, each a closed label: the transfer buffer
// (standard or extra) and the walking pace (standard or slower). Nothing else is retained:
// no journeys, stops, times, fares, tickets or free text. What a memory service returns is
// untrusted; only an exact key and value pair from the closed list, carrying this owner's bank
// alias, is accepted. Any failure, refusal, conflict or missing consent gives "No memory used".
// Memory never computes anything: a recalled label only preselects an option the traveller sees
// and can change, and the planner then runs on that option as if the traveller had chosen it.

export const preferenceValues = Object.freeze({
  transfer_buffer: Object.freeze(['standard','extra'] as const),
  walking_speed: Object.freeze(['standard','slower'] as const)
});
export type PreferenceKey = keyof typeof preferenceValues;
export type Preferences = Readonly<{
  transfer_buffer?: (typeof preferenceValues.transfer_buffer)[number];
  walking_speed?: (typeof preferenceValues.walking_speed)[number];
}>;

// Fixed sentences: the only text a memory service (and any model inside it) ever receives.
const sentences:Readonly<Record<PreferenceKey,Readonly<Record<string,string>>>> = Object.freeze({
  transfer_buffer: Object.freeze({standard:'The traveller prefers the standard transfer buffer.',
    extra:'The traveller prefers an extra transfer buffer.'}),
  walking_speed: Object.freeze({standard:'The traveller walks at a standard pace.',
    slower:'The traveller prefers plans that assume a slower walking pace.'})
});

// One retained item, shaped like a Hindsight retain item. `document` makes a later write of the
// same key replace the earlier one.
export type MemoryItem = Readonly<{content:string; document:string; metadata:Readonly<Record<string,string>>}>;

// The port. Adapters: the local store below, or a Hindsight client in the API host.
// `recall` returns untrusted data in the Hindsight recall shape ({results:[{metadata}]}).
export type MemoryPort = Readonly<{
  retain(bank:string, item:MemoryItem):Promise<void>;
  recall(bank:string):Promise<unknown>;
  deleteBank(bank:string):Promise<void>;
}>;

// The private owner-to-bank mapping, consent and deletion status, kept locally.
export type OwnerRecord = Readonly<{bank:string; consent:boolean; pendingDeletion:boolean}>;
export type OwnerRegistry = Readonly<{
  get(owner:string):OwnerRecord|undefined;
  set(owner:string, record:OwnerRecord):void;
  remove(owner:string):void;
}>;

export type MemoryState = Readonly<{
  consent:boolean; used:boolean; note:'From memory'|'No memory used'; preferences:Preferences;
}>;
export type MemoryError = 'unknown_owner'|'no_consent'|'invalid_preference'|'memory_unavailable'|'deletion_pending';

const isRecord = (x:unknown):x is Record<string,unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const ownerPattern = /^[A-Za-z0-9_-]{16,64}$/;
export const validOwner = (owner:unknown):owner is string => typeof owner === 'string' && ownerPattern.test(owner);

export function validPreference(key:unknown, value:unknown):key is PreferenceKey {
  if (typeof key !== 'string' || !Object.hasOwn(preferenceValues,key)) return false;
  return (preferenceValues[key as PreferenceKey] as readonly string[]).includes(value as string);
}

// Accept only exact (key, value) pairs for this bank from a recall result. Extra metadata keys,
// prose, numbers, foreign banks and unknown values are ignored; two different values for one key
// cancel each other (fail closed).
export function readRecall(bank:string, raw:unknown):Preferences {
  const found = new Map<PreferenceKey,string|null>();
  const results = isRecord(raw) && Array.isArray(raw.results) ? raw.results : [];
  for (const r of results.slice(0,50)) {
    if (!isRecord(r) || !isRecord(r.metadata)) continue;
    const m = r.metadata, keys = Object.keys(m).sort().join(',');
    if (keys !== 'doorfare_bank,doorfare_key,doorfare_value' || m.doorfare_bank !== bank) continue;
    const key = m.doorfare_key, value = m.doorfare_value;
    if (!validPreference(key,value)) continue;
    const prior = found.get(key);
    found.set(key, prior === undefined || prior === value ? value as string : null);
  }
  const out:Record<string,string> = {};
  for (const [k,v] of found) if (v !== null) out[k] = v;
  return Object.freeze(out) as Preferences;
}

const noMemory = (consent:boolean):MemoryState =>
  Object.freeze({consent,used:false,note:'No memory used',preferences:Object.freeze({})});

export type Memory = ReturnType<typeof createMemory>;

// `newBank` makes a fresh random alias; it must carry no identifying data.
export function createMemory(port:MemoryPort, registry:OwnerRegistry, newBank:() => string) {
  return Object.freeze({
    async read(owner:string):Promise<MemoryState> {
      const rec = registry.get(owner);
      if (!rec || !rec.consent || rec.pendingDeletion) return noMemory(rec?.consent ?? false);
      try {
        const preferences = readRecall(rec.bank, await port.recall(rec.bank));
        return Object.keys(preferences).length
          ? Object.freeze({consent:true,used:true,note:'From memory',preferences})
          : noMemory(true);
      } catch { return noMemory(true); }
    },

    // Switching memory on creates a bank alias; switching it off stops reads and writes but keeps
    // what was stored until the traveller asks for deletion.
    setConsent(owner:string, consent:boolean):{ok:true}|{ok:false;error:MemoryError} {
      const rec = registry.get(owner);
      if (rec?.pendingDeletion) return {ok:false,error:'deletion_pending'};
      registry.set(owner, Object.freeze({bank:rec?.bank ?? newBank(),consent,pendingDeletion:false}));
      return {ok:true};
    },

    async write(owner:string, key:unknown, value:unknown):Promise<{ok:true}|{ok:false;error:MemoryError}> {
      if (!validPreference(key,value)) return {ok:false,error:'invalid_preference'};
      const rec = registry.get(owner);
      if (!rec) return {ok:false,error:'unknown_owner'};
      if (rec.pendingDeletion) return {ok:false,error:'deletion_pending'};
      if (!rec.consent) return {ok:false,error:'no_consent'};
      const text = sentences[key][value as string];
      if (!text) return {ok:false,error:'invalid_preference'};
      try {
        await port.retain(rec.bank, Object.freeze({content:text,document:'doorfare-'+key,
          metadata:Object.freeze({doorfare_bank:rec.bank,doorfare_key:key,doorfare_value:value as string})}));
        return {ok:true};
      } catch { return {ok:false,error:'memory_unavailable'}; }
    },

    // Delete the whole bank, check it is empty, then drop the local mapping. Until both succeed a
    // pending-deletion marker stays, and nothing is read or written.
    async forget(owner:string):Promise<{ok:true}|{ok:false;error:MemoryError}> {
      const rec = registry.get(owner);
      if (!rec) return {ok:true};
      registry.set(owner, Object.freeze({...rec,consent:false,pendingDeletion:true}));
      try {
        await port.deleteBank(rec.bank);
        const left = readRecall(rec.bank, await port.recall(rec.bank));
        if (Object.keys(left).length) return {ok:false,error:'deletion_pending'};
        registry.remove(owner);
        return {ok:true};
      } catch { return {ok:false,error:'deletion_pending'}; }
    }
  });
}

// Local store adapter: keeps retained items in a plain object (JSON-serialisable) and answers
// recall in the Hindsight result shape, so the same strict reader is used for both.
export function localMemoryPort(store:Record<string,Record<string,MemoryItem>> = {}):MemoryPort & {snapshot():string} {
  return Object.freeze({
    async retain(bank:string, item:MemoryItem) {
      const docs = Object.hasOwn(store,bank) ? store[bank] as Record<string,MemoryItem> : (store[bank] = {});
      docs[item.document] = item;
    },
    async recall(bank:string) {
      const docs = Object.hasOwn(store,bank) ? store[bank] as Record<string,MemoryItem> : {};
      return {results:Object.values(docs).map(d => ({text:d.content,metadata:{...d.metadata}}))};
    },
    async deleteBank(bank:string) { delete store[bank]; },
    snapshot:() => JSON.stringify(store)
  });
}

export function localRegistry(records:Record<string,OwnerRecord> = {}):OwnerRegistry & {snapshot():string} {
  return Object.freeze({
    get:(owner:string) => Object.hasOwn(records,owner) ? records[owner] : undefined,
    set:(owner:string, record:OwnerRecord) => { records[owner] = record; },
    remove:(owner:string) => { delete records[owner]; },
    snapshot:() => JSON.stringify(records)
  });
}

// Memory switched off for the whole host: nothing is stored and every read says "No memory used".
export const emptyMemoryPort:MemoryPort = Object.freeze({
  async retain() { throw new Error('memory_disabled'); },
  async recall() { return {results:[]}; },
  async deleteBank() {}
});

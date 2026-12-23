import { createHash } from 'node:crypto';
import { applyCommand, newSession } from '@doorfare/core';
import type { Response, Session } from '@doorfare/core';

// Durable hard state by ordered command replay (Tasks 17 and 18, decision 0013).
//
// Core sessions cannot be hydrated from JSON on purpose. A stream therefore stores every
// command that reached core's applyCommand, in order, with the outcome core gave and a
// fingerprint of the whole session (journeys, locks and receipts) after it. Restoring replays
// the commands into a fresh session and requires the same outcome and the same fingerprint at
// every step. Rejected commands are stored too: their receipts are part of the history (D12).

export type Entry = Readonly<{
  seq:number;
  command:unknown;            // the exact input given to applyCommand
  approval:string|null;       // the one-use approval it consumed, if any (for retries after restart)
  outcome:'applied'|'rejected';
  reason:string;
  replay:boolean;
  resultRevision:number|null;
  fingerprint:string;         // sha256 of the session's journeys and receipts after this command
}>;
export type StoreError = 'conflict'|'corrupted_history'|'invalid_stream'|'store_unavailable';
export class StoreFailure extends Error {
  readonly code:StoreError;
  constructor(code:StoreError) { super(code); this.code = code; }
}

// A repository holds one ordered list of entries per stream. `append` must fail with
// `conflict` unless `entry.seq` is exactly one past the last stored entry.
export type Repository = Readonly<{
  load(stream:string):readonly Entry[];
  append(stream:string, entry:Entry):void;
  close?():void;
}>;

const streamPattern = /^[A-Za-z0-9:_-]{8,160}$/;
export const validStream = (s:unknown):s is string => typeof s === 'string' && streamPattern.test(s);

export function fingerprint(session:Session):string {
  return createHash('sha256').update(JSON.stringify({journeys:session.journeys,receipts:session.receipts})).digest('hex');
}

// Apply one command and describe it as the next entry of a stream.
export function record(session:Session, command:unknown, approval:string|null, seq:number):
  Readonly<{ok:true; session:Session; response:Response; entry:Entry}|{ok:false;code:'invalid_session'}> {
  const sent = applyCommand(session,command);
  if (!sent.ok) return {ok:false,code:'invalid_session'};
  const {session:next, response} = sent.value;
  const entry:Entry = Object.freeze({seq,command:structuredClone(command),approval,outcome:response.outcome,reason:response.reason,
    replay:response.replay,resultRevision:response.resultRevision,fingerprint:fingerprint(next)});
  return {ok:true,session:next,response,entry};
}

// Rebuild a session from a stream. Any gap, reordering, changed outcome or changed fingerprint
// fails closed with `corrupted_history` and the step at which it diverged.
export function restore(entries:readonly Entry[]):
  Readonly<{ok:true; session:Session; approvals:readonly Readonly<{approval:string;command:unknown}>[]}|{ok:false;code:'corrupted_history';at:number}> {
  let session = newSession();
  const approvals:{approval:string;command:unknown}[] = [];
  for (const [i,e] of entries.entries()) {
    if (e.seq !== i+1) return {ok:false,code:'corrupted_history',at:i+1};
    const sent = applyCommand(session,e.command);
    if (!sent.ok) return {ok:false,code:'corrupted_history',at:e.seq};
    const r = sent.value.response;
    if (r.outcome !== e.outcome || r.reason !== e.reason || r.replay !== e.replay || r.resultRevision !== e.resultRevision
      || fingerprint(sent.value.session) !== e.fingerprint) return {ok:false,code:'corrupted_history',at:e.seq};
    session = sent.value.session;
    if (e.approval) approvals.push({approval:e.approval,command:e.command});
  }
  return {ok:true,session,approvals};
}

// Entries cross the storage boundary as JSON text. Reading checks every field's type.
export function encodeEntry(e:Entry):string { return JSON.stringify(e); }
export function decodeEntry(text:string):Entry {
  let v:unknown;
  try { v = JSON.parse(text); } catch { throw new StoreFailure('corrupted_history'); }
  if (!v || typeof v !== 'object') throw new StoreFailure('corrupted_history');
  const o = v as Record<string,unknown>;
  const keys = Object.keys(o).sort().join(',');
  if (keys !== 'approval,command,fingerprint,outcome,reason,replay,resultRevision,seq'
    || !Number.isSafeInteger(o.seq) || (o.outcome !== 'applied' && o.outcome !== 'rejected') || typeof o.reason !== 'string'
    || typeof o.replay !== 'boolean' || !(o.resultRevision === null || Number.isSafeInteger(o.resultRevision))
    || !(o.approval === null || typeof o.approval === 'string') || typeof o.fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(o.fingerprint))
    throw new StoreFailure('corrupted_history');
  return Object.freeze(o as Entry);
}

// In-memory adapter: the reference behaviour every durable adapter must match.
export function memoryRepository():Repository {
  const streams = new Map<string,string[]>();
  return Object.freeze({
    load(stream:string) {
      if (!validStream(stream)) throw new StoreFailure('invalid_stream');
      return (streams.get(stream) ?? []).map(decodeEntry);
    },
    append(stream:string, entry:Entry) {
      if (!validStream(stream)) throw new StoreFailure('invalid_stream');
      const list = streams.get(stream) ?? [];
      if (entry.seq !== list.length+1) throw new StoreFailure('conflict');
      streams.set(stream,[...list,encodeEntry(entry)]);
    }
  });
}


import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { decodeEntry, encodeEntry, StoreFailure, validStream } from './entries.ts';
import type { Entry, Repository } from './entries.ts';

// SQLite adapter on Node's bundled node:sqlite (decision 0013). Write-ahead log, full sync,
// one short IMMEDIATE transaction per append, prepared statements only. Each row carries a
// sha256 of its body so a changed or damaged row is detected on load; sequence numbers must run
// 1, 2, 3, ... with no gap. Any surprise fails closed.

const schema = `CREATE TABLE IF NOT EXISTS entries (
  stream TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, digest TEXT NOT NULL,
  PRIMARY KEY (stream, seq)) STRICT`;
const digest = (stream:string, seq:number, body:string) =>
  createHash('sha256').update(stream+'\n'+seq+'\n'+body).digest('hex');

export function openSqliteRepository(path:string):Repository & {close():void} {
  let db:DatabaseSync|undefined;
  try {
    db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    const check = db.prepare('PRAGMA quick_check').get() as {quick_check?:unknown}|undefined;
    if (check?.quick_check !== 'ok') throw new StoreFailure('corrupted_history');
    db.exec(schema);
  } catch (e) {
    try { db?.close(); } catch { /* not open */ }
    throw e instanceof StoreFailure ? e : new StoreFailure('store_unavailable');
  }
  const open = db;
  const select = open.prepare('SELECT seq, body, digest FROM entries WHERE stream = ? ORDER BY seq');
  const last = open.prepare('SELECT MAX(seq) AS seq FROM entries WHERE stream = ?');
  const insert = open.prepare('INSERT INTO entries (stream, seq, body, digest) VALUES (?, ?, ?, ?)');

  return Object.freeze({
    load(stream:string):readonly Entry[] {
      if (!validStream(stream)) throw new StoreFailure('invalid_stream');
      let rows:unknown[];
      try { rows = select.all(stream); } catch { throw new StoreFailure('store_unavailable'); }
      return rows.map((row,i) => {
        const r = row as {seq:unknown;body:unknown;digest:unknown};
        if (r.seq !== i+1 || typeof r.body !== 'string' || r.digest !== digest(stream,i+1,r.body)) throw new StoreFailure('corrupted_history');
        const e = decodeEntry(r.body);
        if (e.seq !== i+1) throw new StoreFailure('corrupted_history');
        return e;
      });
    },
    append(stream:string, entry:Entry) {
      if (!validStream(stream)) throw new StoreFailure('invalid_stream');
      const body = encodeEntry(entry);
      try { open.exec('BEGIN IMMEDIATE'); } catch { throw new StoreFailure('conflict'); }
      try {
        const top = (last.get(stream) as {seq:number|null}|undefined)?.seq ?? 0;
        if (entry.seq !== top+1) throw new StoreFailure('conflict');
        insert.run(stream,entry.seq,body,digest(stream,entry.seq,body));
        open.exec('COMMIT');
      } catch (e) {
        try { open.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw e instanceof StoreFailure ? e : new StoreFailure('conflict');
      }
    },
    close() { open.close(); }
  });
}

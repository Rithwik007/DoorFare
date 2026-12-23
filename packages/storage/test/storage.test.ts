import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { applyCommand, newSession } from '@doorfare/core';
import type { Session } from '@doorfare/core';
import { fingerprint, memoryRepository, openSqliteRepository, record, restore, StoreFailure } from '../src/index.ts';
import type { Entry, Repository } from '../src/index.ts';

// Synthetic legs in core's wire format. No real places, operators or times.
const day = '2000-02-29', source = 'sample:synthetic_row', operator = 'operator:synthetic_operator';
const [a,b,c] = ['place:synthetic_a','place:synthetic_b','place:synthetic_c'];
const unknown = {state:'unknown',source:'policy:unspecified',observedAt:null};
const walk = () => ({id:'leg:synthetic_walk',from:b,to:c,mode:'walk',provider:'label:synthetic_walk',departure:null,arrival:null,
  identity:null,cost:null,lock:null,reservation:{...unknown},progress:'upcoming',tracking:'timetable_only'});
const time = (seconds:string) => ({value:{day,seconds},evidence:{basis:'scheduled',source,observedAt:null}});
const bus = (dep = '60000', arr = '103020') => ({...walk(),id:'leg:synthetic_bus',from:a,to:b,mode:'intercity_bus',provider:operator,
  identity:{kind:'verified',operator,day,route:'route:synthetic_1',direction:'direction:synthetic_out',trip:'trip:synthetic_1',stops:[a,b],board:0,alight:1},
  departure:time(dep),arrival:time(arr),cost:{name:'synthetic_fare',basis:'published',source,amount:{kind:'exact',paise:11}}});
const journeyId = 'journey:synthetic_j';
const create = (requestId = 'request:synthetic_start') => ({op:'create',journeyId,requestId,expectedRevision:0,legs:[bus(),walk()]});
const lock = (revision:number, requestId = 'request:synthetic_lock') => ({op:'lockLeg',journeyId,requestId,expectedRevision:revision,
  legId:'leg:synthetic_bus',reservation:{state:'user_says_booked',source:'policy:synthetic_booking',observedAt:null}});
const replaceBus = (revision:number, requestId:string) => ({op:'replaceLeg',journeyId,requestId,expectedRevision:revision,
  legId:'leg:synthetic_bus',replacement:bus('61000','104020')});

// A history with every kind of receipt: applied, rejected before and after creation,
// an exact retry (replay), a conflicting reuse of a request id, a lock, and a refused change to the locked leg.
const history:readonly [unknown,string|null][] = [
  [replaceBus(1,'request:too_early'),null],      // rejected: no journey yet
  [create(),'approval-create'],                    // applied, revision 1
  [create(),'approval-create'],                    // exact retry: replayed receipt
  [{...create(),legs:[walk()]},null],              // same request id, different content: conflict
  [lock(1),'approval-lock'],                       // applied, revision 2
  [replaceBus(2,'request:locked_edit'),null],      // rejected: locked leg
  [{journeyId:'not a journey'},null]               // rejected before a journey is known
];
function build(repo:Repository, stream:string) {
  let session:Session = newSession();
  history.forEach(([command,approval],i) => {
    const r = record(session,command,approval,i+1);
    assert.ok(r.ok);
    repo.append(stream,r.entry);
    session = r.session;
  });
  return session;
}
const dirs:string[] = [];
const scratch = () => { const d = mkdtempSync(join(tmpdir(),'doorfare-store-')); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d,{recursive:true,force:true}); });

test('R17 R32 restore by ordered replay reproduces journeys, locks and every receipt exactly',()=>{
  const repo = memoryRepository();
  const live = build(repo,'owner_a:session_1');
  const entries = repo.load('owner_a:session_1');
  assert.deepEqual(entries.map(e => [e.outcome,e.reason,e.replay]),[
    ['rejected','revision_conflict',false],['applied','applied',false],['applied','applied',true],
    ['rejected','request_id_conflict',false],['applied','applied',false],['rejected','locked_leg',false],['rejected','id_namespace',false]]);
  const back = restore(entries);
  assert.ok(back.ok);
  assert.equal(fingerprint(back.session),fingerprint(live));
  assert.deepEqual(JSON.parse(JSON.stringify(back.session.journeys)),JSON.parse(JSON.stringify(live.journeys)));
  assert.deepEqual(JSON.parse(JSON.stringify(back.session.receipts)),JSON.parse(JSON.stringify(live.receipts)));
  assert.deepEqual(back.approvals.map(x => x.approval),['approval-create','approval-create','approval-lock']);
  // After restore, retrying the lock replays its receipt and writes nothing new.
  const again = applyCommand(back.session,lock(1));
  assert.ok(again.ok && again.value.response.replay && again.value.session.receipts.length === live.receipts.length);
  assert.deepEqual(repo.load('owner_a:session_2'),[]);
});

test('R17 a changed, missing or reordered entry fails closed at the step where it diverges',()=>{
  const repo = memoryRepository();
  build(repo,'owner_a:session_1');
  const entries = repo.load('owner_a:session_1');
  const tamper = (i:number, patch:Partial<Entry>) => entries.map((e,j) => j === i ? {...e,...patch} : e);
  assert.deepEqual(restore(tamper(4,{outcome:'rejected'})),{ok:false,code:'corrupted_history',at:5});
  assert.deepEqual(restore(tamper(1,{fingerprint:'0'.repeat(64)})),{ok:false,code:'corrupted_history',at:2});
  assert.deepEqual(restore(tamper(4,{command:lock(1,'request:other')})).ok,false);
  assert.deepEqual(restore([entries[0] as Entry,entries[2] as Entry]),{ok:false,code:'corrupted_history',at:2});
  assert.deepEqual(restore(entries.slice(0,3)).ok,true,'a prefix is a valid earlier state');
  assert.throws(() => repo.append('owner_a:session_1',entries[0] as Entry),(e:unknown) => e instanceof StoreFailure && e.code === 'conflict');
  assert.throws(() => repo.load('../etc'),(e:unknown) => e instanceof StoreFailure && e.code === 'invalid_stream');
});

test('R17 A11 SQLite: a restart restores the exact session; two writers cannot both append the same step',()=>{
  const path = join(scratch(),'state.db');
  const first = openSqliteRepository(path);
  const live = build(first,'owner_a:session_1');
  first.close();
  const reopened = openSqliteRepository(path);
  const back = restore(reopened.load('owner_a:session_1'));
  assert.ok(back.ok);
  assert.equal(fingerprint(back.session),fingerprint(live));
  // Two connections both read seven entries and race to write the eighth: exactly one wins.
  const other = openSqliteRepository(path);
  const next = record(back.session,replaceBus(2,'request:race'),null,8);
  assert.ok(next.ok);
  reopened.append('owner_a:session_1',next.entry);
  assert.throws(() => other.append('owner_a:session_1',next.entry),(e:unknown) => e instanceof StoreFailure && e.code === 'conflict');
  assert.equal(other.load('owner_a:session_1').length,8);
  reopened.close(); other.close();
});

test('R17 A11 SQLite: a process killed inside a write leaves the last committed state intact',()=>{
  const dir = scratch(), path = join(dir,'state.db');
  const repo = openSqliteRepository(path);
  build(repo,'owner_a:session_1');
  repo.close();
  // A child process opens the store, starts a write transaction, inserts a row and exits
  // without committing, as a crash or power cut would.
  const script = join(dir,'crash.mjs');
  writeFileSync(script,`import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
db.exec('BEGIN IMMEDIATE');
db.prepare('INSERT INTO entries (stream, seq, body, digest) VALUES (?, ?, ?, ?)').run('owner_a:session_1', 8, '{}', 'x');
process.exit(3);
`);
  const child = spawnSync(process.execPath,[script,path],{encoding:'utf8'});
  assert.equal(child.status,3);
  const after = openSqliteRepository(path);
  const entries = after.load('owner_a:session_1');
  assert.equal(entries.length,7,'the uncommitted row is gone');
  assert.ok(restore(entries).ok);
  after.close();
});

test('R17 A11 SQLite: an edited row or a damaged file is refused, never silently used',()=>{
  const dir = scratch(), path = join(dir,'state.db');
  const repo = openSqliteRepository(path);
  build(repo,'owner_a:session_1');
  repo.close();
  // Someone edits a stored outcome directly in the database.
  const raw = new DatabaseSync(path);
  raw.prepare("UPDATE entries SET body = replace(body, '\"locked_leg\"', '\"applied\"') WHERE seq = 6").run();
  raw.close();
  const edited = openSqliteRepository(path);
  assert.throws(() => edited.load('owner_a:session_1'),(e:unknown) => e instanceof StoreFailure && e.code === 'corrupted_history');
  edited.close();
  // A file that is not a database at all.
  const junk = join(dir,'junk.db');
  writeFileSync(junk,Buffer.from(readFileSync(path)).fill(0x41,0,512));
  assert.throws(() => openSqliteRepository(junk),(e:unknown) => e instanceof StoreFailure);
});

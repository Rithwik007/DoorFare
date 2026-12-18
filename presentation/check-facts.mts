import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url),'utf8'));
export const cases=[
['04:30:00','04:45:00','KBS-3A','04:45','05:12:00'],
['04:30:01','04:45:01','KBS-3A','04:55','05:22:00'],
['04:37:00','04:52:00','KBS-3A','04:55','05:22:00'],
['05:00:00','05:15:00','347-C KBS-LMG-CKBR','05:15','05:38:25'],
['08:00:01','08:15:01',null,null,null]];
export function verify(f){
 assert.deepEqual(f.cases.map(x=>[x.arrival,x.ready,x.bus,x.depart,x.gate]),cases);
 assert.equal(f.default.arrival,cases[2][0]);assert.equal(f.total,104500);
 assert.equal(f.legs.length,7);assert.equal(f.requirements.length,31);
 assert.equal(Object.values(f.tests).reduce((a,b)=>a+b,0),f.pass);
 assert.equal(f.seeds,500);assert.equal(f.onward,42);
 assert(f.pass>0&&f.rules.length>0);
}
if(import.meta.main){verify(read('facts.json'));console.log('PASS: five scenarios, default, total, journey, inventory and traceability')}
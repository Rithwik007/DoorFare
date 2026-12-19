import {F,read,data,save} from './env.mjs';
import {unsafe} from '../tools/privacy.mts';
import {deriveSample} from '../tools/derive-sample.mts';
import {parseSample} from '../packages/core/src/index.ts';
import {verify} from './check-facts.mts';
import ts from 'typescript';import fs from 'node:fs';import assert from 'node:assert/strict';
verify(F);
// Use the repository parser on the complete, verified input before making the private projection.
const raw=data('../sample/doorfare-sample.json');assert.deepEqual(raw,JSON.parse(deriveSample()));assert(parseSample(raw).ok);
const omit=(s,a,b)=>{assert(s.includes(a));return s.replace(a,b)};
delete raw.intercity.displayedSeatsUnverified;
delete raw.aliases;delete raw.places;delete raw.provenance;delete raw.metro.identity;delete raw.intercity.identity;
raw.onward=raw.onward.map(({alias,...row})=>({...row,index:Number(alias.split('_').at(-1))}));
const src='../packages/core/src/',modules=fs.readdirSync(src).filter(n=>n.endsWith('.ts')).sort();
let factories=[];
for(const file of modules){
 let code=read(src+file).replaceAll('\r','');
 // The browser receives no inventory. Specialise only the two input-schema modules for this projection.
 if(file==='sample.ts'){
 code=omit(code,",'displayedSeatsUnverified')\n    || !natural(raw.displayedSeatsUnverified)",")");
 code=omit(code,',displayedSeatsUnverified:raw.displayedSeatsUnverified','');
 }
 if(file==='sample-contract.ts')code=code.replace(/export const provenance = Object.freeze\(\{[^}]*\}\);/,'export const provenance = Object.freeze({projection:"private"});');
 const out=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,removeComments:true},reportDiagnostics:true});
 assert.equal(out.diagnostics.length,0);
 let body=out.outputText;
 for(const m of body.matchAll(/require\("([^"]+)"\)/g))assert(m[1].startsWith('./')&&modules.includes(m[1].slice(2)));
 assert(!/<\/script/i.test(body));
 save('build/'+file.slice(0,-3)+'.cjs',body);
 factories.push(JSON.stringify('./'+file)+':function(exports,require){\n'+body+'\n}');
}
function start(table,r){
 const cache=new Map();
 function get(id){if(!cache.has(id)){const exp={};cache.set(id,exp);table[id](exp,get)}return cache.get(id)}
 const core=get('./index.ts'), sc=get('./sample-contract.ts');
 Object.assign(r,{aliases:sc.aliases,places:sc.places,provenance:sc.provenance});
 r.metro.identity=sc.reference(sc.aliases[0].key).value;r.intercity.identity=sc.reference(sc.aliases[1].key).value;
 r.onward=r.onward.map(({index,...row})=>({...row,alias:sc.onwardKey(index)}));
 const parsed=core.parseSample(r);if(!parsed.ok)throw Error(parsed.error);
 const sample=parsed.value;
 const by=id=>document.getElementById(id),set=(id,t)=>by(id).textContent=t??'—';
 const full=t=>t?.length===5?t+':00':t;
 function show(value){
 const q=core.plan(sample,value);
 if(!q.ok){set('message',core.arrivalError(q.error));return}
 const view=core.replayView(sample,value).value,row=view.rows[value==null?0:1];
 set('message','');by('arrival').value=full(row.arrival);
 set('caseTime',full(row.arrival));set('ready',full(row.ready));set('bus',row.recommendedService);set('leave',row.departure);
 set('gate',full(row.estimatedGateArrival));set('reserve',row.backupService?row.backupService+'  '+row.backupDeparture:null);
 set('why',core.explainConnection(sample,q.value).replace('; the latest','. The latest'));
 document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.time===full(row.arrival))));
 }
 by('entry').onsubmit=e=>{e.preventDefault();show(by('arrival').value)};
 by('reset').onclick=()=>show(null);
 document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>show(b.dataset.time));
 show(null);
}
const source='('+start.toString()+')({'+factories.join(',')+'},'+JSON.stringify(raw)+');';
// Use normal inline functions, no eval. Computed keys in object literals need square brackets.
const js=source.replaceAll('sample:', 'sample\\x3a');
assert(!unsafe(js));save('build/engine.js',js);
console.log('Embedded planner modules',modules.length,'with verified input. No inventory or source digests.');

import fs from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import * as core from '../packages/core/src/index.ts';
import {clockText} from '../packages/core/src/explain.ts';
import {unsafe} from '../tools/privacy.mts';
import {deriveSample} from '../tools/derive-sample.mts';
import {cases,verify} from './check-facts.mts';
const dir=import.meta.dirname, root=join(dir,'..');
process.chdir(root);
const file=f=>fs.readFileSync(f,'utf8').replaceAll('\r','');
const config=JSON.parse(file('presentation/deck-config.json'));
console.log('TO FILL:',Object.keys(config).filter(k=>!config[k]).join(', ')||'none');
let results;
try{
 const win=process.platform==='win32';
 results=execFileSync(win?'cmd.exe':'npm',win?['/d','/c','npm.cmd --offline test']:['--offline','test'],{encoding:'utf8',maxBuffer:8e6}).replaceAll('\r','');
}catch(e){console.error('Full suite failed. Build stopped before generating facts or slides.');process.exit(1)}
const count=k=>Number(results.match(new RegExp('^.*?\\b'+k+' (\\d+)$','m'))?.[1]);
const pass=count('pass');assert(pass>0&&count('fail')===0&&count('skipped')===0&&count('cancelled')===0&&count('todo')===0);
const names=results.split('\n').filter(x=>x.startsWith('✔ ')).map(x=>x.slice(2).replace(/ \([\d.]+ms\)$/,''));
const tests={};
for(const n of names){let k=n.split(' ')[0].replace(':','').replace(/^T\d\d$/,'research'); tests[k]=(tests[k]||0)+1}
const seeds=Number(file('packages/core/test/sequences.test.ts').match(/seed<0x\w+\+(\d+);/)[1]);
const src='packages/core/src/',mods=fs.readdirSync(src).filter(x=>x.endsWith('.ts'));
const lines=mods.reduce((n,s)=>n+file(src+s).split('\n').length-Number(file(src+s).endsWith('\n')),0);
const records=fs.readdirSync('docs/decisions').filter(x=>/^\d+.*\.md$/.test(x)).sort();
const rules=records.flatMap(n=>[...file('docs/decisions/'+n).matchAll(/^(?:### |\| )(D\d+)\b/gm)].map(x=>x[1]));
const requirements=file('docs/traceability.md').split('\n').filter(r=>/^\| [RNA]\d\d /.test(r)).map(line=>{let [,id,summary,,,,st]=line.split('|').map(v=>v.trim());return [id,summary,st.startsWith('complete')?'Core only':st.startsWith('in progress')?'Partial':'Pending']});
assert(new Set(rules).size===rules.length&&new Set(requirements.map(x=>x[0])).size===requirements.length);
const raw=file('sample/doorfare-sample.json');assert.equal(raw,deriveSample().replaceAll('\r',''));
assert(!unsafe(raw)&&!/"(?:lat|lon|lng|latitude|longitude|coordinates|trip_id)"\s*:/i.test(raw));
const unwrap=x=>{if(!x.ok)throw Error(x.error);return x.value};
const sm=unwrap(core.parseSample(JSON.parse(raw)));
function get(edit=null){
 const p=unwrap(core.plan(sm,edit)),row=unwrap(core.replayView(sm,edit)).rows[edit===null?0:1];
 const full=v=>v?.length===5?v+':00':v;
 return {arrival:full(row.arrival),ready:full(row.ready),bus:row.recommendedService,depart:row.departure,gate:full(row.estimatedGateArrival),backup:row.backupService,backupAt:row.backupDeparture,why:core.explainConnection(sm,p).replaceAll('; ','. ').replace('. the latest','. The latest')};
}
const p=unwrap(core.plan(sm)), built=unwrap(core.assembleSample(sm,'journey:proposal','request:proposal'));
const legs=built.journey.legs.map(l=>{const time=t=>clockText(t.value,core.renderService(t.value).value.day,true);
return {mode:l.mode,start:time(l.departure),end:time(l.arrival),basis:l.arrival.evidence.basis,paise:l.cost?.amount.paise??null,priceBasis:l.cost?.basis??null}});
const pack=JSON.parse(file('package.json')),study=file('docs/02-Implementation.md').match(/Collect (\d+) paired journey plans and at least (five) accompanied/);
assert(study);
const facts={source:execFileSync('git',['log','-1','--format=%h','--','.',':!presentation'],{encoding:'utf8'}).trim(),node:process.versions.node,dev:pack.devDependencies,prod:pack.dependencies||{},pass,tests,mandatory:tests.R16+tests['A05-core'],seeds,modules:mods.length,lines,requirements,records,rules,day:sm.day,next:sm.dropDay,label:built.label,onward:sm.onward.length,allowance:sm.allowance.toJSON()/60,disagreement:Number(p.arrival.disagreement.difference.value.toJSON())/60,overnight:core.formatElapsed(p.arrival.timetable.value.seconds),legs,total:built.total.amount.paise,default:get(),cases:cases.map(c=>get(c[0])),pairs:+study[1],volunteers:study[2],assumedWeeks:14,reviewDate:'18 Dec 2026'};
verify(facts);assert(!unsafe(JSON.stringify(facts)));
fs.mkdirSync('presentation/build',{recursive:true});
fs.writeFileSync('presentation/build/suite.txt',results);
fs.writeFileSync('presentation/facts.json',JSON.stringify(facts,null,2)+'\n');
console.log(results.slice(results.lastIndexOf('ℹ tests')));
console.log({pass,tests,lines,modules:mods.length,rules:rules.length,records:records.length,source:facts.source});
console.table(legs);console.table(facts.cases.map(({why,...r})=>r))
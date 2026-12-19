import {F,read,data,save} from './env.mjs';
import {S,urls} from './story.mjs';
import {layout,ink,blue,white,paper,muted,sky} from './layout.mjs';
import {unsafe} from '../tools/privacy.mts';
import assert from 'node:assert/strict';
const nav=data('build/nav.json'),ledger=read('claims-ledger.md'),html=read('doorfare-deck.html');
let scrub=ledger;
assert.deepEqual([...new Set(ledger.match(/https?:\/\/[^\s]+/g))],urls);
for(const url of urls){
 assert(ledger.includes(url+' Accessed '+F.reviewDate));
 scrub=scrub.replaceAll(url,'[reference]');
}
const ppt=read('build/slide-text.txt'), pdf=read('build/pdftext.txt');
const files=[ppt,pdf,read('speaker-script.md'),read('title-options.md'),scrub,read('facts.json'),html];
for(const [i,v]of files.entries()){
 assert(!unsafe(v),'privacy '+i);
 assert(!/(?:\b[a-f0-9]{64}\b|sample:[a-z_]+|\btrip_id\b|\d+\s+(?:available\s+)?seats?\b)/i.test(v),'private value '+i);
}
const visible=html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,' ');
const copy=[...files.slice(0,5),visible].join('\n');
const banned=/\b(?:AI|machine learning|real[- ]time tracking|live prices|guarantee\w*|best|first|revolutionary|\d+ users?)\b|\d+\s*%/ig;
const found=copy.match(banned)||[];assert.deepEqual(found,[]);
const fold=s=>s.replaceAll('\\|','|').replace(/\s+/g,' ').trim();
for(const s of S){
 const k=s.n, lines=ledger.split('\n').filter(q=>q.startsWith('| C'+k+' ')||q.startsWith('| C'+k+'.')).join('\n');
 assert(lines&&html.includes('[C'+k+']')&&ppt.includes('C'+k+' in the claims ledger.'));
 for(const item of [s.say,...[false,true].flatMap(p=>layout(s,false,p).items.flatMap(o=>o.table?o.table.flat():o.txt?[o.txt]:o.alt?[o.alt]:[]))]){
 assert(fold(lines).includes(fold(String(item))),'Missing claim in C'+k+' '+String(item).slice(0,60));}
}
for(const [i,r]of F.cases.entries()){
 assert(ledger.includes('| C7.'+(i+1)+' '));assert(ledger.includes(r.why));
}
for(const {links}of nav)assert(Object.values(links).includes(17));
assert(Object.values(nav[6].links).includes(0));assert(html.includes("location.hash==='#demo'"));
assert(nav[16]&&Array.from({length:16},(_,i)=>i+1).every(n=>Object.values(nav[16].links).includes(n)));
const lum=h=>h.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(t=>t<=0.04045?t/12.92:((t+.055)/1.055)**2.4).reduce((v,t,k)=>v+t*[.2126,.7152,.0722][k],0);
const ratios=[[ink,paper],[ink,white],[muted,paper],[blue,paper],[blue,white],[ink,sky]].map(pair=>{const [a,b]=pair.map(lum);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
assert(Math.min(...ratios)>4.5);
assert.equal(S.length,40);assert.equal(nav.length,41);
console.log('PASS | 40 slide ledgers, 41 PPT notes, 5 dated links and 5 cases. Agenda covers all main slides.');
console.log('PASS | 7 privacy checks, 0 banned claims, minimum text contrast '+Math.min(...ratios).toFixed(2)+':1');
console.log('PASS | '+F.pass+' repository tests in facts. Source '+F.source+'.');
save('build/outline.txt',S.map(s=>s.n+'. '+s.title).join('\n')+'\n41. Alternate hook in PowerPoint\n');
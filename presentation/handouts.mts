import {F,save,read} from './env.mjs';
import {S,qa,titles,evidence,refs,urls} from './story.mjs';
import {layout} from './layout.mjs';
import assert from 'node:assert/strict';
import {unsafe} from '../tools/privacy.mts';
let time=0,count=0;
const mm=t=>[Math.floor(t/60),t%60].map(i=>('0'+i).slice(-2)).join(':');
const talk=S.slice(0,16).map(s=>{
 const w=s.say.split(/\s+/).length,start=time;
 count+=w;time+=Math.ceil(w/2)+(s.n===7?25:s.n===2?5:0);
 const cue=({2:'Select the second arrival. Pause over the two gate times. Return to the earlier case before continuing.',6:'Trace the left column, then the right. The overnight bus straddles two dates.',7:'In slide show view select Open offline demo. If PowerPoint blocks local links, open doorfare-deck.html and jump to 7, or use the three results on screen. Try the presets in order. Enter 24:00:00, then Reset. Return to slide 8.',16:'Pause for approval. Use Agenda for questions. The appendix is outside the timed talk.'})[s.n];
 return '## '+mm(start)+'–'+mm(time)+' / '+s.n+'. '+s.title+'\n\n'+(cue?'*'+cue+'*\n\n':'')+s.say+'\n';
});
assert(time>=600&&time<=720);
const pace=count+' spoken words at 120 words per minute with 30 seconds for interaction, rounded up per slide. Allow '+mm(time)+'.';
const script=['# DoorFare | Title approval talk',pace,'Use the italic cues silently. In HTML, press P for notes, A for the agenda. Keep this replay private. '+F.label+'.',...talk,'## Questions the guide is likely to ask',...qa.map(([q,a],i)=>'**'+(i+1)+'. '+q+'**\n\n'+a)].join('\n\n').replace(/\n{3,}/g,'\n\n')+'\n';
const opts=['# Candidate minor project titles',...titles.map(([x,y],i)=>'## '+(i+1)+'. '+x+'\n\n'+y),'Approval requested for the title, Stages 0–3 on one corridor, permitted use of the sample, review cadence and the evaluation plan.'].join('\n\n')+'\n';
const rows=[],safe=t=>String(t).replaceAll('|','\\|').replaceAll('\n',' ');
function row(id,what,source,state){rows.push('| '+[id,what,source,state].map(safe).join(' | ')+' |')}
const date='Accessed '+F.reviewDate+'.';
for(const [i,url]of urls.entries())row('W'+(i+1),refs[i],url+' '+date,'cited');
function parts(s,toggle=false,ppt=false){
 return layout(s,toggle,ppt).items.flatMap(o=>o.table?o.table.map(a=>a.join(' / ')):o.txt?[o.txt]:o.alt?[o.alt]:[]);
}
const source=tags=>tags.map(t=>{assert(evidence[t],t);return evidence[t]}).join(' ');
for(const s of S){
 const tags=s.tag, id='C'+s.n;
 const claims=[...new Set([...parts(s),...parts(s,false,true),...(s.n===2?parts(s,true):[])])];
 const plan=[12,13,15,16,35,36,38].includes(s.n);
 const refsExtra=({4:'W1–W3',6:'W4 and W5',8:'W4 and W5',9:'W4 and W5',18:'W1–W3',19:'W4 and W5',30:'W1'})[s.n]||'';
 const status=[4,18,19].includes(s.n)?'cited':plan?'future-work label':'verified';
 const provenance=source(tags)+' '+refsExtra;
 row(id,claims.join(' · '),provenance,status);
 row(id+'.N',s.say,provenance,status);
 if([8,9,11,14,30,31,32,39,40].includes(s.n))row(id+'.P','Forward-looking statements and suggested steps in '+id+' and its notes are proposals only.',source(['scope','future','study']),'future-work label');
}
row('C2.B','The later state links back to the earlier comparison and forward to the problem.', 'powerpoint.mts and links.py, alternate view of C2.','verified');
for(const [i,r] of F.cases.entries())row('C7.'+(i+1),Object.entries(r).map(([k,v])=>k+' '+(v??'unavailable')).join(' · '),source(['planner','proof']),'verified');
row('C7.E','Other inputs use the same planner. Invalid hours retain the previous result. Reset restores '+F.default.arrival+'.',source(['planner','proof']),'verified');
row('C6.A','Indicative total '+F.total.toLocaleString('en-US')+' paise. '+F.legs.map(x=>x.mode+' '+x.start+'–'+x.end+' '+x.basis+' '+(x.paise?x.paise+' paise '+x.priceBasis:'walk')).join(' / '),source(['trip']),'verified');
const ledger=['# DoorFare | Claim and evidence ledger','Product snapshot **'+F.source+'**. Local sources are relative to this repository at that revision. Presentation scripts and the guide brief belong to this proposal. Official pages were consulted on '+F.reviewDate+'.','C numbers match slide notes. Each row groups claims with a common source. N includes the full narration. P identifies proposals in mixed slides. The alternate PowerPoint hook uses C2. Slide numbers, navigation and section headings identify the deck itself. A verified roadmap describes the documented plan, never completion of its future stages. A question, recommendation or target makes no claim about measured passenger outcomes.','For the timed presentation use node presentation/facts.mts and node presentation/offline.mts. The figures come from facts.json, except for dates and labels explicitly supplied by the brief, reference pages, or config. Missing fields are unconfirmed. The PDF handout restates C1–C15. The full schedule replay is private.','| ID | Claim or on-screen text | Evidence | Status |\n|---|---|---|---|\n'+rows.join('\n')].join('\n\n')+'\n';
let checked=ledger;for(const url of urls)checked=checked.replaceAll(url,'[dated reference]');
assert(!unsafe(checked+script+opts));
save('speaker-script.md',script);save('title-options.md',opts);save('claims-ledger.md',ledger);
console.log(pace,qa.length,'questions.',rows.length,'ledger rows for',S.length,'slides and alternate hook.')
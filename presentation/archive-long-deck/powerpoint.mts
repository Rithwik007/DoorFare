import {F,local,req,read,save,dep,skill} from './env.mjs';
import {S} from './story.mjs';import {layout,ink,blue,white,paper} from './layout.mjs';
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {unsafe} from '../tools/privacy.mts';import assert from 'node:assert/strict';
const python=dep+'/python/python.exe';
Object.assign(process.env,{RUNTIME_NODE_MODULES:dep+'/node/node_modules',RUNTIME_NODE:process.execPath,RUNTIME_PYTHON:python,RUNTIME_BIN_DIR:dep+'/bin/override'});
const {Presentation,PresentationFile,FileBlob}=await local(req.resolve('@oai/artifact-tool'));
const {finalizePresentation,makeSpeakerNotesParagraphs}=await local(skill+'/container_tools/artifact_tool_utils.mjs');
const {defineLayoutSlot,fillLayoutSlot}=await local(skill+'/container_tools/native_layout_slots.mjs');
const font='Arial',fontPolicy={basis:'design',families:[font]};
const p=Presentation.create({slideSize:{width:1600,height:900}}),meta=[];
const pos=o=>({left:o.x,top:o.y,width:o.w,height:o.h}),style=o=>({typeface:font,fontSize:o.size+'pt',bold:!!o.b,color:o.color,alignment:o.align||'left',insets:0,wrap:'square',verticalAlignment:'top',autoFit:'none'});
const master=p.masters.add('DoorFare'),layouts=new Map(),invis={fill:'none',style:'solid',width:0};
const slides=[...S,{...S[1],n:S.length+1}];
for(const item of slides){
 const late=item.n>S.length,model=late?S[1]:item;
 const {bg,items}=layout(model,late,true),T=items.find(o=>o.role==='Title');
 if(late)items.push({txt:'Continue to the problem',to:3,x:1050,y:42,w:460,h:51,size:19,b:true,color:white,align:'right'});
 const key=model.kind==='cover'?'Title page':model.kind==='hook'?'Transfer':bg===ink?'Ink':'Paper';
 if(!layouts.has(key)){
 const l=p.layouts.add(key);l.setParentLayoutId(master.id);
 const slot=defineLayoutSlot(l,{name:'Title',type:'title',index:0,position:pos(T),style:style(T)});
 layouts.set(key,{l,slot});
 }
 const {l,slot}=layouts.get(key),sl=p.slides.add({layoutId:l.id});sl.background.fill=bg;
 const links={},alt={};const note=(model.kind==='hook'?model.title+' ':'')+model.say+(model.kind==='demo'?' Keep the PowerPoint and doorfare-deck.html together. If prompted, open that file yourself and choose slide 7.':'');
 meta.push({title:model.title,note,links,alt});
 for(const [i,o] of items.entries()){
 const name=o.role||'Element '+(i+1);
 if(o.role==='Title'){fillLayoutSlot(sl,slot,model.kind==='hook'?o.txt.slice(0,-1):o.txt);continue}
 if(o.pic!=null){const a=fs.readFileSync('build/case'+o.pic+'.png');const pic=sl.images.add({blob:a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength),contentType:'image/png',alt:o.alt,fit:'contain',position:pos(o)});pic.name=name;alt[name]=o.alt;continue}
 if(o.table){let t=sl.tables.add({rows:o.table.length,columns:o.widths.length,...pos(o),columnWidths:o.widths,values:o.table});
 t.styleOptions={headerRow:false,bandedRows:false,firstColumn:false};
 t.borders.assign({style:'solid',fill:'#d2dbed',width:1});
 for(const [r,arr]of o.table.entries()){t.rows[r].height=o.rh;for(const [c,txt]of arr.entries()){const cell=t.getCell(r,c),header=!r&&o.header;cell.fill=header?blue:paper;cell.text.style={typeface:font,fontSize:'24pt',bold:header||!c,color:header?white:c===0?blue:ink,verticalAlignment:'middle',alignment:'left'};cell.anchor='center';cell.margins={left:14,right:8,top:0,bottom:0}}}continue}
 if(o.rule||o.arrow){sl.shapes.add({name,geometry:o.rule?'rect':'rightArrow',position:pos(o),line:invis,fill:o.color});alt[name]=o.rule?'Row boundary':'Layer responsibility';continue}
 const b=sl.shapes.add({name,geometry:'textbox',position:pos(o),fill:'none',line:invis});b.text=o.txt;b.text.style=style(o);
 if(o.action!=null)links[name]=o.action?slides.length:2;
 if(o.to!=null)links[name]=o.to;
 }
 sl.speakerNotes.text=makeSpeakerNotesParagraphs({cues:[note],sources:['C'+model.n+' in the claims ledger. '+model.tag.join(', ')+'. Reviewed '+F.reviewDate+'.']});
}
save('build/nav.json',JSON.stringify(meta));
await(await PresentationFile.exportPptx(p)).save('build/source.pptx');
const run=(...args)=>execFileSync(python,['links.py',...args],{stdio:'inherit'});
run();assert(!unsafe(read('build/slide-text.txt')));
const workspaceDir=process.cwd(),candidatePath=path.resolve('build/candidate.pptx'),finalPath=path.resolve('DoorFare-Minor-Project-Proposal.pptx');
fs.mkdirSync('build/output',{recursive:true});
const output=path.resolve('build/output/verified'+Date.now()+'.pptx');
const native=slides.filter(s=>['trace','compare'].includes(s.kind)).map(s=>s.n);
const result=await finalizePresentation({workspaceDir,candidatePath,finalPath:output,pythonExecutable:python,integrityValidatorPath:skill+'/container_tools/inspect_presentation_package_integrity.py',layoutValidatorPath:skill+'/container_tools/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','15240000,8572500','--validate-bullet-geometry',...native.flatMap(i=>['--require-native-table-slide',String(i)])],requiredNativeTableOwnerSlides:native,requiredNativeChartOwnerSlides:[],fontPolicy,verifyArtifactToolImport:true,receiptPath:path.resolve('build/validation.json')});
run(output);fs.copyFileSync(output,finalPath);
const pp=await PresentationFile.importPptx(await FileBlob.load(finalPath));
for(const [i,s]of pp.slides.items.entries())save('build/p'+(i+1)+'.png',new Uint8Array(await (await pp.export({slide:s,format:'png',scale:1})).arrayBuffer()));
console.log('PPTX reopened and rendered',pp.slides.items.length);

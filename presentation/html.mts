import {F,read,save} from './env.mjs';
import {S} from './story.mjs';
import {layout} from './layout.mjs';
import {css,demo,policy} from './demo.mts';
import {unsafe} from '../tools/privacy.mts';
import assert from 'node:assert/strict';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function block(o,i){
 const pos='position:absolute;left:'+o.x+'px;top:'+o.y+'px;width:'+o.w+'px;height:'+o.h+'px;';
 if(o.demo)return '<div style="'+pos+'">'+demo+'</div>';
 if(o.rule)return '<div aria-hidden="true" style="'+pos+'background:'+o.color+'"></div>';
 if(o.arrow)return '<svg aria-hidden="true" style="'+pos+'" viewBox="0 0 39 29"><path d="M0 14H36M23 2L36 14 23 27" stroke="'+o.color+'" fill="none" stroke-width="4"/></svg>';
 if(o.table)return '<table style="'+pos+'border-collapse:collapse;table-layout:fixed"><colgroup>'+o.widths.map(w=>'<col style="width:'+w+'px">').join('')+'</colgroup>'+o.table.map((r,j)=>'<tr>'+r.map((v,k)=>'<td class="'+(!j&&o.header?'head':'')+'" style="height:'+o.rh+'px"><div class="cell">'+esc(v)+'</div></td>').join('')+'</tr>').join('')+'</table>';
 const tag=o.to!=null||o.action!=null?'button':o.role==='Title'?'h1':'div';
 return '<'+tag+' class="block" '+(o.to!=null?'data-nav="'+(o.to||2)+'" ':'')+(o.id?'id="'+o.id+'"':o.to===7&&i===2?'id="goDemo"':'')+' style="'+pos+'font-size:'+o.size+'pt;color:'+o.color+';font-weight:'+(o.b?700:400)+';text-align:'+(o.align||'left')+'">'+esc(o.to===0?'Back to comparison':o.txt)+'</'+tag+'>';
}
function app(){
const by=k=>document.getElementById(k),sections=[...document.querySelectorAll('section')],notes=by('notes');
let idx=0;
function resize(){const factor=Math.min(innerWidth/1600,(innerHeight-48-(notes.hidden?0:innerHeight*.29))/900);by('stage').style.transform='scale('+factor+')'}
function go(j){
 idx=Math.max(0,Math.min(sections.length-1,j));sections.forEach((e,k)=>e.hidden=k!==idx);
 by('index').value=idx;by('prog').value=idx+1;by('words').textContent=sections[idx].querySelector('template').content.textContent;
 document.activeElement.blur();
}
document.querySelectorAll('[data-nav]').forEach(e=>e.onclick=()=>go(+e.dataset.nav-1));
by('back').onclick=()=>go(idx-1);by('next').onclick=()=>go(idx+1);
by('index').onchange=e=>go(+e.target.value);
by('present').onclick=()=>{notes.hidden=!notes.hidden;resize()};
function toggle(i){['earlier','later'].forEach((id,j)=>{by(id).setAttribute('aria-pressed',String(i===j));by(id).style.color=i===j?'white':'#c4d5ff'});const gates=document.querySelectorAll('#s2 .gate');
gates.forEach((g,k)=>{g.id=i===k?'hookgate':'';g.style.color=i===k?'white':'#c4d5ff'});by('hookwhy').textContent=labels[i]}
const labels=JSON.parse(by('hook').textContent);
by('earlier').onclick=()=>toggle(0);by('later').onclick=()=>toggle(1);toggle(0);
document.addEventListener('keydown',e=>{
if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
if(e.key.toLowerCase()==='p')by('present').click();
if(e.key.toLowerCase()==='a')go(16);
if(['ArrowRight','PageDown'].includes(e.key)||e.key===' '&&e.target.tagName!=='BUTTON')go(idx+1);
if(['ArrowLeft','PageUp'].includes(e.key))go(idx-1);
if(e.key==='Home')go(0);if(e.key==='End')go(sections.length-1)
});
onresize=resize;resize();go(location.hash==='#demo'?6:0);
}
const html='<!doctype html><html lang="en"><head>'+policy+'<title>DoorFare | Minor project proposal</title><style>'+css+
'body{overflow:hidden;background:#101f31}h1{margin:0}#wrap{height:calc(100vh - 48px);display:grid;place-items:center}body:has(aside:not([hidden])) #wrap{height:calc(71vh - 48px)}#stage{width:1600px;height:900px;flex:none;position:absolute}section{position:relative;width:1600px;height:900px}.block{line-height:1.14;display:block;white-space:pre-wrap}button.block{border:0;display:flex;align-items:flex-start}button.block:hover,button[aria-pressed=true].block{text-decoration:underline;text-underline-offset:9px}.cell{height:51px;line-height:51px;font-size:24pt;white-space:nowrap}td{padding:0 16px;border-bottom:2px solid #bdcde5}td:first-child{font-weight:bold;color:#133bc1}td.head{background:#133bc1;color:#fff;font-weight:bold}aside{height:29vh;background:#f7f9ff;color:#101f31;padding:1rem 6vw;overflow:auto;font-size:clamp(17px,1.6vw,29px);line-height:1.4}nav{height:48px;background:#101f31;color:white;display:flex;align-items:center;justify-content:center;gap:3vw;font-size:17px;position:relative}nav button{padding:6px}select{color:white;background:#101f31;font:inherit;max-width:34vw}progress{width:14vw;accent-color:#c4d5ff} @media(prefers-reduced-motion:no-preference){section{animation:enter .16s ease-out}@keyframes enter{from{opacity:.7}to{opacity:1}}}'+
' @page{size:1600px 900px;margin:0}@media print{html,body,#wrap,#stage{display:block!important;height:auto!important;overflow:visible!important;transform:none!important;position:static!important}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}nav,aside{display:none!important}section[hidden],section{display:block!important;animation:none!important;break-inside:avoid;break-after:page}section:last-child{break-after:auto}}</style></head><body><main id="wrap"><div id="stage">'+
S.map(s=>{const {bg,items}=layout(s);return '<section id="s'+s.n+'" hidden aria-label="'+s.n+'" style="background:'+bg+'">'+items.map(o=>{const v=block(o,s.n);return s.n===2&&o.x===852?v.replace('class="block"','class="block gate"'):v}).join('')+'<template>'+esc(s.say+'  [C'+s.n+']')+'</template></section>'}).join('')+
'</div></main><aside id="notes" hidden><strong>Presenter notes</strong><div id="words"></div></aside><nav><button id="back">Previous</button><select id="index" aria-label="Slide index">'+S.map((s,j)=>'<option value="'+j+'">'+s.n+'. '+esc(s.title)+'</option>').join('')+'</select><button id="next">Next</button><progress id="prog" aria-label="Progress" max="'+S.length+'"></progress><button id="present">P · Notes</button></nav><script id="hook" type="application/json">'+JSON.stringify([false,true].map(v=>layout(S[1],v).items.find(x=>x.id==='hookwhy').txt))+'</script><script>'+read('build/engine.js')+'\n;('+app.toString()+')()</script></body></html>';
assert(!unsafe(html),'privacy guard');save('doorfare-deck.html',html);console.log('HTML pages',S.length,'privacy PASS')

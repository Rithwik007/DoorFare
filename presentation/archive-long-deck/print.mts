import {browser,F as f,C} from './env.mjs';
import {titles,phases,period} from './story.mjs';
import {unsafe} from '../tools/privacy.mts';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const b=await browser(),p=await b.newPage({offline:true});
try{
const issues=[];p.on('request',r=>{if(!r.url().startsWith('file:'))issues.push('external request')});p.on('pageerror',e=>issues.push(e.message));
await p.route(/^https?:/,r=>r.abort());
await p.goto(pathToFileURL('doorfare-deck.html').href);
const print=async name=>p.pdf({path:name+'.pdf',preferCSSPageSize:true,printBackground:true,tagged:true});
await print('DoorFare-Minor-Project-Proposal');
const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const [a,c]=f.cases,d=f.default;
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>DoorFare · Project summary</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;print-color-adjust:exact}body{font:15.5px/1.26 Arial;color:#101f31;margin:0;width:210mm}header{background:#101f31;color:white;padding:26px 44px 18px}
small{color:#c4d5ff;font:bold 14px Arial;letter-spacing:2px}h1{font-size:44px;letter-spacing:-1px;margin:8px 0 0}h2{font-size:21px;color:#133bc1;margin:13px 0 4px}header h2{color:#c4d5ff;font-size:23px;margin:0 0 10px}
article{padding:5px 44px 12px}p{margin:0}table{border-collapse:collapse;width:100%;margin:10px 0 6px;text-align:left}th{font-size:15px;color:white;background:#133bc1}td,th{padding:6px 12px}td{font-weight:bold;font-size:20px;border-bottom:1px solid #bdcde5}td:last-child{color:#133bc1}aside{font-size:14px;color:#43546b}.cols{display:grid;grid-template-columns:1fr 1fr;gap:22px}.plan{display:grid;grid-template-columns:128px auto;line-height:1.36}.ask{border-top:2px solid #133bc1;margin-top:15px;padding:10px 0 7px;font-weight:bold;color:#133bc1;font-size:18px}
</style><header><small>CSE MINOR PROJECT PROPOSAL</small><h1>DoorFare</h1><h2>${titles[0][0].split(': ')[1]}</h2><p>${[C.studentName,C.programme,C.institute].map(e).join(' &nbsp; / &nbsp; ')}</p></header>
<article><h2>Which bus can I still catch after an overnight trip?</h2>
<p>For a Hyderabad to Bengaluru trip, a saved listing says ${a.arrival.slice(0,5)} at Kempegowda. The timetable says ${d.arrival.slice(0,5)}. A traveller must decide which local bus still fits and when they can reach the campus gate without changing the booked trip.</p>
<table><tr><th>Terminal arrival</th><th>Ready to board</th><th>Local bus</th><th>Estimated gate time</th></tr>${[a,c].map(x=>'<tr><td>'+x.arrival+'</td><td>'+x.ready+'</td><td>'+x.bus+' '+x.depart+'</td><td>'+x.gate+'</td></tr>').join('')}</table>
<aside>${f.label} &nbsp; | &nbsp; Walk estimates © OpenStreetMap contributors</aside>
<h2>What changes when the arrival slips by one second?</h2>
<p>The example allows ${f.allowance} minutes for the transfer. Being ready exactly at departure counts. One second later, the ${a.depart} no longer fits. DoorFare ranks the remaining options by arrival at the gate, explains the change and shows a backup. A leg the traveller marks as booked stays fixed.</p>
<div class="cols"><div><h2>Verified in the repository</h2><p>Strict TypeScript, Node.js ${f.node.split('.')[0]} and ${f.pass} passing tests. The replay uses saved GTFS schedules and walking estimates. Missing fares yield a subtotal. The demonstration runs offline.</p></div>
<div><h2>Proposed minor scope</h2><p>Stages 0–3 on one corridor. Finish the offline page, then build a passenger editor with React and Vite. A small Node API can serve plans. Android, tracking and forecast models are future work.</p></div></div>
<h2>Review plan · ${e(period)}${C.projectDurationWeeks?'':' · '+f.assumedWeeks+'-week assumption'}</h2>
<div class="plan">${phases.map(([w,t])=>'<strong>'+e(w)+'</strong><div>'+e(t)+'</div>').join('')}</div>
<h2>How we will evaluate it</h2><p>Check the replay against the expected transfers. With consent, aim for ${f.pairs} paired plans and at least ${f.volunteers} accompanied or volunteered journeys. Compare time, wrong stops, missed transfers and confidence against existing apps. Report failures and individual differences. This is an exploratory study.</p>
<h2>Limits and data use</h2><p>Keep the sample private pending rights review. The research lookup is disabled. Calendar and reporting rules remain unverified. No location tracking, ticket sales or payments.</p>
<div class="ask">Please approve the title and scope, and advise on data use, reviews and evaluation.</div></article></html>`;
await p.goto('about:blank');await p.setContent(html);
const height=await p.evaluate(()=>document.body.offsetHeight);
console.log('A4 content height',height,'of 1122 px');
assert(height<1123);assert(!unsafe(await p.locator('body').innerText()));assert.deepEqual(issues,[]);
await print('one-pager');console.log('Offline print exports passed');
}finally{await b.close()}
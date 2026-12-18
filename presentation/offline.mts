import {browser,F,save} from './env.mjs';import {cases} from './check-facts.mts';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
import {unsafe} from '../tools/privacy.mts';
import fs from 'node:fs';
const test=process.argv.includes('--probe'),file=test?'build/probe.html':'doorfare-deck.html';
assert(fs.existsSync(file),'Missing offline deck');
assert(!unsafe(fs.readFileSync(file,'utf8')));
const errors=[],requests=[];
for(const size of [1280,1920]){
const b=await browser();
try{
const c=await b.newContext({viewport:{width:size,height:size*9/16},offline:true,serviceWorkers:'block',reducedMotion:'reduce'});
await c.route(/^https?:/,r=>{requests.push('blocked');return r.abort()});
const page=await c.newPage();page.setDefaultTimeout(3500);
page.on('request',r=>{if(!r.url().startsWith('file:'))requests.push('external')});
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await page.goto(pathToFileURL(file).href);
assert.equal(await page.evaluate(()=>navigator.onLine),false);
const txt=id=>page.locator('#'+id).textContent();
if(!test){await page.keyboard.press('ArrowRight');await page.locator('#goDemo').click()}
for(const [i,values] of cases.entries()){
await page.locator('#preset'+i).click();
const actual=await Promise.all(['ready','bus','leave','gate'].map(txt));
assert.deepEqual(actual,values.slice(1).map(v=>v??'—'));
assert((await txt('why')).length>20);
assert.equal(await txt('reserve'),F.cases[i].backup?F.cases[i].backup+'  '+F.cases[i].backupAt:'—');
assert(await page.locator('#capture').evaluate(e=>e.scrollHeight<=e.clientHeight));if(size===1920&&[0,1,2].includes(i))await page.locator('#capture').screenshot({path:'build/case'+i+'.png'});
if(size===1280)console.log([values[0],...actual,await txt('reserve')].join('  '));
}
const old=await txt('capture');
await page.fill('#arrival','24:00:00');await page.press('#arrival','Enter');assert.equal(await txt('capture'),old);assert.match(await txt('message'),/hour/);
await page.click('#reset');assert.equal(await txt('gate'),F.default.gate);
await page.fill('#arrival','04:30:09');await page.press('#arrival','Enter');assert.equal(await txt('ready'),'04:45:09');await page.click('#reset');
if(!test){
 await page.keyboard.press('Home');const n=await page.locator('section').count();
 await page.keyboard.press('p');assert(await page.locator('aside').isVisible());await page.keyboard.press('p');
 for(let j=1;j<=n;j++){
 assert.equal(await page.locator('section:visible').getAttribute('id'),'s'+j);
 if(j===2){await page.click('#later');assert((await txt('hookgate')).includes(F.cases[1].gate));await page.click('#earlier');await page.evaluate(()=>document.activeElement.blur())}
 const overs=await page.evaluate(()=>[...document.querySelectorAll('section:not([hidden]) .block,section:not([hidden]) .cell,section:not([hidden]) #why,section:not([hidden]) #capture')].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>[e.textContent.slice(0,35),e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight]));
 if(overs.length){console.log('fit',j,overs);errors.push('fit '+j)}
 await page.screenshot({path:'build/h'+size+'-'+j+'.png'});
 if(j!==n)await page.keyboard.press('ArrowRight');
 }
 console.log(size+' keyboard & renders:',n);
 await page.reload();await page.keyboard.press('ArrowRight');await page.click('#goDemo');assert.equal(await txt('gate'),F.default.gate);
}
}finally{await b.close()}}
console.log('Offline Chrome x2. External requests',requests.length,'errors',errors.length,'invalid, reset and arbitrary edit checked');assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
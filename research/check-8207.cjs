// One public route lookup on explicit request. Never touch a seat or checkout.
'use strict';
const assert = require('node:assert/strict');
const home = 'https://www.tgsrtcbus.in/';
const norm = value => value.replace(/\s+/g, ' ').trim();
function serviceRow(raw) {
  const text = norm(raw);
  const seats = [...text.matchAll(/\b(\d+)\s+Seats?\b/gi)];
  const prices = [...text.matchAll(/₹\s*([\d,]+)(?:\.(\d\d))?/g)];
  const times = text.replace(/\b\d{1,2}:\d{2}\s*Hrs?\b/gi, '').match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/g) ?? [];
  assert.match(text, /\b8207\b/);
  assert.match(text, /HNK-BNGL/i);
  assert.match(text, /SUPER LUXURY/i);
  assert.equal(seats.length,1,'Require a single displayed seat count');
  assert.equal(prices.length,1,'Require a single displayed price');
  assert.equal(times.length,2,'Require exactly one pair of times');
  const amount = Number(prices[0][1].replaceAll(',','') + (prices[0][2] || '00'));
  assert(Number.isSafeInteger(amount) && amount>0);
  return {service:'8207', route:'HNK-BNGL', departure:times[0],arrival:times[1],
    listed_paise:amount, displayed_seats:Number(seats[0][1])};
}
function travelDay(which, now=new Date()) {
  const day = new Date(now.valueOf() + (which==='tomorrow' ? 86400000 : 0));
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',
    day:'2-digit',month:'short',year:'2-digit',weekday:'long'}).formatToParts(day);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return p.day+' '+p.month+"'"+p.year+' '+p.weekday;
}
async function observe(which) {
  assert(['today','tomorrow'].includes(which));
  const { chromium } = require('playwright');
  const started=new Date();
  const day=travelDay(which,started);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({locale:'en-IN',timezoneId:'Asia/Kolkata'});
    page.setDefaultTimeout(18000);
    const guard=()=>assert.equal(new URL(page.url()).origin,new URL(home).origin,'Unexpected site');
    await page.goto(home,{waitUntil:'domcontentloaded',timeout:45000});
    guard();
    await page.getByRole('button',{name:'Search',exact:true}).waitFor();
    const route=page.getByRole('link',{name:/HYDERABAD\s+BENGALURU/i});
    const dateButton=page.getByText(which==='today'?'Today':'Tomorrow',{exact:true}).first();
    // Public city options may arrive later than the search widget.
    await page.waitForLoadState('load',{timeout:35000});
    await page.waitForLoadState('networkidle',{timeout:7000}).catch(()=>{});
    await dateButton.click();
    const pair=/FROM\s*HYDERABAD\s*TO\s*BENGALURU\s*DEPARTS/i;
    for(let i=0;i<2;i++){
      await route.click();
      const settled=await page.waitForFunction(()=>/FROM\s*HYDERABAD\s*TO\s*BENGALURU\s*DEPARTS/i.test(document.body.innerText),null,{timeout:7000}).then(()=>true,()=>false);
      if(settled) break;
      const form=norm(await page.locator('body').innerText()).split('DEPARTS')[0].split('Login').pop();
      console.error('Route did not settle',form.slice(0,110));
      if(!/FROM\s*Origin.*TO\s*Destination/i.test(form))break;
    }
    const before=norm(await page.locator('body').innerText());
    assert(pair.test(before),'City selection did not settle');
    assert(before.replaceAll(' ','').includes(day.replaceAll(' ','')),'Wrong departure day');
    guard();
    await page.getByRole('button',{name:'Search',exact:true}).click();
    const service=page.getByText('8207',{exact:true});
    await service.waitFor({state:'visible',timeout:35000});
    guard();
    const body=norm(await page.locator('body').innerText());
    assert(/Origin HYDERABAD Destination BENGALURU/i.test(body),'Results for different cities');
    assert(body.replaceAll(' ','').includes(day.replaceAll(' ','')) ||
      await page.locator('input').evaluateAll((els,d)=>els.some(el=>el.value===d && el.getClientRects().length>0),day),'Date does not match');
    const row=service.locator('xpath=ancestor::*[.//button[contains(translate(normalize-space(.),"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ"),"VIEW SEATS")]][1]');
    const displayed=norm(await row.innerText());
    const fields=serviceRow(displayed);
    const observed=new Date();
    const card={operator:'TGSRTC',source:home,from:'Hyderabad',to:'Bengaluru',
        journey_date_label:day,observed_utc:observed.toISOString(),...fields};
    console.error('Listing matched. Checking stops.');
    await row.getByRole('button',{name:/^view seats$/i}).click();
    const board=page.locator('#boardingPoint'),drop=page.locator('#droppingPoint');
    await board.click();
    const mgbs=page.getByText(/^MGBS\s*-\s*\d{2}:\d{2}\s*$/i).filter({visible:true});
    const boarding=norm(await mgbs.innerText());
    assert(boarding.endsWith(fields.departure),'Boarding time differs');
    await mgbs.click();
    await drop.click();
    const dest=page.getByText(/^KEMPEGOWDA BS\s*-\s*\d{2}:\d{2}\s*$/i).filter({visible:true});
    const alighting=norm(await dest.innerText());
    assert(alighting.endsWith(fields.arrival),'Drop time differs');
    guard();
    assert(day===travelDay(which),'Search crossed local midnight');
    console.log(JSON.stringify({...card,boarding,alighting,elapsed_ms:Date.now()-started.getTime(),
      method:'public page, visible DOM only',checkout_total_paise:null,booking_status:'not attempted'},null,2));
  } finally {await browser.close()}
}
module.exports={serviceRow,travelDay};
if(require.main===module) {
  if(process.argv[2]!=='--live' || !['today','tomorrow'].includes(process.argv[3])){
    console.error('Usage: node check-8207.cjs --live today|tomorrow');process.exitCode=2;
  }else observe(process.argv[3]).catch(e=>{console.error('No verified result.',e.message.split('\n')[0].slice(0,160));process.exitCode=1});
}

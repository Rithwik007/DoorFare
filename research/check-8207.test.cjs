const test=require('node:test');
const assert=require('node:assert/strict');
const {serviceRow,travelDay}=require('./check-8207.cjs');
// Synthetic rows for offline regression. No page or credentials required.
const row = '8207 HNK-BNGL 17:30 04:30 Wed, 16 Dec 11:00 Hrs Thu, 17 Dec SUPER LUXURY 30 Seats ₹ 970/-';
test('T01 duration is not an arrival time',()=>{
  assert.deepEqual(serviceRow(row),{service:'8207',route:'HNK-BNGL',departure:'17:30',arrival:'04:30',listed_paise:97000,displayed_seats:30});
});
test('T02 decline another service or route',()=>{
  assert.throws(()=>serviceRow(row.replace('8207','8208')));
  assert.throws(()=>serviceRow(row.replace('HNK-BNGL','XYZ')));
});
test('T03 missing inventory is unknown and explicit zero is zero',()=>{
  assert.throws(()=>serviceRow(row.replace('30 Seats','')));
  assert.equal(serviceRow(row.replace('30 Seats','0 Seats')).displayed_seats,0);
});
test('T04 no guessed fare when blank or ambiguous',()=>{
  assert.throws(()=>serviceRow(row.replace('₹ 970/-','')));
  assert.throws(()=>serviceRow(row+' ₹ 930'));
});
test('T05 handle nonbreaking space, thousands and paise',()=>{
  assert.equal(serviceRow(row.replace('₹ 970','₹\u00a01,030.50')).listed_paise,103050);
});
test('T06 reject two rows or extra time',()=>{
  assert.throws(()=>serviceRow(row+' '+row));
  assert.throws(()=>serviceRow(row+' 18:30'));
});
test('T07 service date follows India time even across New Year',()=>{
  const instant=new Date('2026-12-30T20:10:00Z');
  assert.equal(travelDay('today',instant),"31 Dec'26 Thursday");
  assert.equal(travelDay('tomorrow',instant),"01 Jan'27 Friday");
});

const listing=require('./observed-8207.json');
const history=require('./prior-journey.json');
test('T08 operator date, stop pair and public fare match earlier evidence',()=>{
  assert.equal(travelDay('today',new Date(listing.observed_utc)),listing.journey_date_label);
  assert.equal(String(history.booking.service),listing.service);
  assert.equal(history.booking.boarding,listing.boarding.replace(' - ',' '));
  assert.equal(history.booking.drop,listing.alighting.replace(' - ',' '));
  assert.equal(history.booking.listed_paise,listing.listed_paise);
  assert.equal(listing.checkout_total_paise,null);
});
test('T09 seven live checks have three links, two fixes and zero stop predictions',()=>{
  const samples=history.live_tgsrtc;
  assert.equal(samples.length,7);
  assert.equal(samples.filter(s=>s.exact_trip_position_matches===1).length,3);
  assert.equal(new Set(samples.flatMap(s=>s.trip_gps.map(f=>f.fix))).size,2);
  assert.equal(samples.reduce((n,s)=>n+s.exact_trip_updates,0),0);
  assert(samples.slice(3).every(s=>s.same_vehicle_in_feed && !s.exact_trip_position_matches));
});
test('T10 a seven-minute disagreement changes the first feasible onward bus',()=>{
  const toMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const onward=history.onward;
  const first=t=>onward.selected_options.find(r=>toMinutes(r[0])>=toMinutes(t)+onward.minimum_transfer_min);
  const byOperator=first(listing.arrival);
  const bySchedule=first(history.intercity_static.kempegowda_next_day);
  assert.equal(byOperator[0],'04:45:00');
  assert.equal(bySchedule[0],'04:55:00');
  assert.equal(listing.listed_paise+history.first_leg.fare_paise+bySchedule[3],104500);
});

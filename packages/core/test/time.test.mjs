import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as core from '../src/index.ts';
import { value, rejects, wire } from '../test-support/support.mjs';

const day = text => value(core.parseDay(text));
const sec = n => value(core.seconds(n));
const elapsed = text => value(core.parseElapsed(text));
const instant = (date, time) => value(core.parseService({day:date, seconds:wire(elapsed(time))}));
const before = '2026-12-16';
const after = '2026-12-17';

test('time: overnight seconds preserve the original day', () => {
  assert.equal(wire(elapsed('28:37')), '103020');
  const a = instant(before,'28:37:00');
  assert.deepEqual(wire(a), {day:before, seconds:'103020'});
  assert.deepEqual(value(core.renderService(a)), {
    day:after, hour:4, minute:37, second:0, dayOffset:1, label:'next day'
  });
  assert.equal(core.compareInstants(a, instant(after,'04:37')),0);
  assert.deepEqual(value(core.parseService(wire(a))),a);
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.seconds));
  assert.throws(() => { a.day = after; }, TypeError);
});

test('time: Gregorian years 0001 to 9999 and century exceptions', () => {
  for (const s of ['0001-01-01','2000-02-29','2028-02-29','9999-12-31']) assert.equal(day(s),s);
  for (const s of ['1900-02-29','2100-02-29','2027-02-29','2028-02-30','2028-04-31',
      '2028-06-31','2028-09-31','2028-11-31','2028-00-01','2028-13-01','2028-01-00','2028-01-32'])
    rejects(core.parseDay(s),'invalid_day');
  for (const s of [null,0,'00001-01-01','2028-1-01','2028-01-01 ','2028-01-01\n'])
    rejects(core.parseDay(s),'day_format');
  rejects(core.parseDay('0000-12-31'),'day_range');
  rejects(core.shiftDay(day('0001-01-01'),-1),'day_range');
  rejects(core.shiftDay(day('9999-12-31'),1),'day_range');
  for (const bad of [Infinity,0.5,'1',Number.MAX_SAFE_INTEGER+1])
    rejects(core.shiftDay(day(before),bad),'day_shift');
  assert.equal(core.daysBetween(day('0001-01-01'),day('9999-12-31')),3652058);
});

test('time: leap day and year transitions align symmetrically', () => {
  for (const [from,to,n] of [
    ['1900-02-28','1900-03-01',1],['2000-02-28','2000-03-01',2],
    ['2028-02-28','2028-03-01',2],['2100-02-28','2100-03-01',1],
    ['2026-12-31','2027-01-01',1],['1999-12-31','2399-12-31',146097]
  ]) {
    assert.equal(core.daysBetween(day(from),day(to)),n);
    assert.equal(core.daysBetween(day(to),day(from)),-n);
    assert.equal(value(core.shiftDay(day(from),n)),to);
    assert.equal(value(core.shiftDay(day(to),-n)),from);
    const first=instant(from,'00:00'), last=instant(to,'00:00:01');
    const far=String(n*86400+1);
    assert.deepEqual(wire(core.align(first,last)),{day:from,left:'0',right:far});
    assert.deepEqual(wire(core.align(last,first)),{day:from,left:far,right:'0'});
  }
  assert.equal(wire(core.align(instant(before,'28:37'),instant(after,'04:55'))).right,'104100');
});

test('time: canonical JSON seconds, safe numbers and arbitrary magnitude', () => {
  const huge='9'.repeat(80);
  for (const input of ['0','1',huge,String(Number.MAX_SAFE_INTEGER)]) {
    const n = value(core.parseSeconds(input));
    assert.equal(wire(n),input);
    assert.deepEqual(value(core.parseSeconds(wire(n))),n);
  }
  assert.equal(wire(sec(Number.MAX_SAFE_INTEGER)),'9007199254740991');
  for (const input of ['','01','1.0','+1','-0','-1','1e3',' 1','0\n','१',0,false,{},null])
    rejects(core.parseSeconds(input),'seconds_format');
  for (const [bad,code] of [['1','seconds_type'],[false,'seconds_type'],[NaN,'seconds_finite'],
    [Infinity,'seconds_finite'],[-1,'seconds_negative'],[-0,'seconds_negative'],
    [1.5,'seconds_fraction'],[Number.MAX_SAFE_INTEGER+1,'seconds_unsafe']])
    rejects(core.seconds(bad),code);
  const large = value(core.parseService({day:before,seconds:huge}));
  rejects(core.renderService(large),'day_range');
  assert.equal(core.compareInstants(large,core.addSeconds(large,sec(1))),-1);
});

test('time: elapsed grammar, midnight, unlimited hours and invalid fields', () => {
  for(const [s,expected] of [['00:00:00','0'],['0:00:01','1'],['24:00:00','86400'],
    ['47:59:59','172799'],['60:00','216000'],['1234567890:00:00','4444444404000']])
    assert.equal(wire(elapsed(s)),expected);
  assert.equal(core.formatElapsed(elapsed('1:02:03')),'01:02:03');
  assert.equal(core.formatElapsed(elapsed('28:37')),'28:37:00');
  for(const bad of ['',true,42,' 04:37','04:37 ','04:37\n','-1:02:03','+04:37','4.5:37',
    '٠٤:٣٧','04:37:00:00','4:37','1:2:03','01:02:3','04:37:','a:23','01:02:00.5'])
    rejects(core.parseElapsed(bad),'elapsed_format');
  rejects(core.parseElapsed('12:60:00'),'minute_range');
  rejects(core.parseElapsed('12:00:60'),'second_range');
  assert.equal(value(core.renderService(instant(before,'48:00'))).label,'+2 days');
  assert.equal(value(core.renderService(instant(before,'00:00'))).label,'same day');
  rejects(core.renderService(instant('9999-12-31','24:00')),'day_range');
});

test('time: strict passenger edits leave the prior valid result intact', () => {
  const prior=value(core.parseEdit(day(after),'04:37'));
  assert.deepEqual(prior,instant(after,'04:37'));
  for(const s of ['00:00:00','23:59:59','00:00']) assert.deepEqual(value(core.parseEdit(day(after),s)),instant(after,s));
  for(const bad of ['4:37','04:3','04:37:0','abc','','123:00',' 04:37',null,'０４:３７','04:37\n'])
    rejects(core.parseEdit(day(after),bad),'edit_format');
  for(const s of ['24:00:00','60:00']) rejects(core.parseEdit(day(after),s),'hour_range');
  rejects(core.parseEdit(day(after),'04:37:60'),'second_range');
  rejects(core.parseEdit(day(after),'04:60'),'minute_range');
  assert.equal(wire(prior).seconds,'16620');
});

test('time: walk rounding and first-mile edge use whole seconds once', () => {
  assert.equal(core.MAX_WALK_SECONDS,86400);
  for(const [input,n] of [[0.01,'1'],[16.5,'17'],[171.5,'172'],[489,'489'],[86400,'86400']])
    assert.equal(wire(value(core.roundWalk(input))),n);
  for(const [bad,code] of [[null,'walk_type'],[NaN,'walk_finite'],[Infinity,'walk_finite'],
    [-1,'walk_positive'],[0,'walk_positive'],[86400.01,'walk_limit']])
    rejects(core.roundWalk(bad),code);
  const station=value(core.subtractSeconds(instant(before,'16:15:17'),sec(900)));
  assert.deepEqual(value(core.subtractSeconds(station,value(core.roundWalk(16.5)))),instant(before,'16:00'));
  rejects(core.subtractSeconds(instant(before,'00:00'),sec(1)),'underflow');
  assert.deepEqual(value(core.subtractSeconds(instant(before,'00:00:01'),sec(1))),instant(before,'00:00'));
});

test('time: D05 all rows across service days and the one-second cutoff', () => {
  const options=['04:45','04:55','05:00','05:05','05:10','05:15','08:15'];
  for (const [arrival,expected] of [['28:30','04:45'],['28:30:01','04:55'],['28:37','04:55'],
    ['29:00','05:15'],['32:00:01',undefined]]) {
    const from=instant(before,arrival);
    assert.equal(options.find(t=>core.canTransfer(from,sec(900),instant(after,t))),expected);
  }
  assert.equal(core.canTransfer(instant(after,'04:30'),sec(900),instant(before,'28:45')),true);
  assert.equal(core.canTransfer(instant(after,'00:00'),sec(0),instant(before,'23:59:59')),false);
});

test('time: strict wire shapes distinguish elapsed time and absolute observations', () => {
  const good={day:before,seconds:'0'};
  for (const bad of [null,[],{}, {day:before},{seconds:'0'}, {...good,extra:1},{epochSeconds:0}])
    rejects(core.parseService(bad),'service_shape');
  rejects(core.parseService({...good,day:'0000-01-01'}),'day_range');
  rejects(core.parseService({...good,seconds:0}),'seconds_format');
  for (const bad of [null,0,[],{},good,{epochSeconds:0,day:before}])
    rejects(core.parseObservation(bad),'observation_shape');
  for (const bad of [null, false, '0',-0,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
    rejects(core.parseObservation({epochSeconds:bad}),'epoch_integer');
});

test('time: observations use fixed UTC+05:30, even before the epoch', () => {
  for (const [epochSeconds,date,hour,minute,second] of [
    [0,'1970-01-01',5,30,0],[-19801,'1969-12-31',23,59,59],[-19800,'1970-01-01',0,0,0],
    [66599,'1970-01-01',23,59,59],[66600,'1970-01-02',0,0,0],[951782400,'2000-02-29',5,30,0]
  ]) {
    const obs=value(core.parseObservation({epochSeconds}));
    assert.ok(Object.isFrozen(obs));
    assert.deepEqual(value(core.parseObservation(wire(obs))),obs);
    assert.deepEqual(value(core.renderObservation(obs)),{day:date,hour,minute,second});
  }
  for (const epochSeconds of [Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER])
    rejects(core.renderObservation(value(core.parseObservation({epochSeconds}))),'day_range');
});

test('time: seeded arithmetic, alignment, ordering and format laws', () => {
  let seed=0x4d07;
  function next(limit) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed%limit;
  }
  const first=day('0001-01-01');
  function randomInstant() {
    const offset=next(3652059);
    const date=value(core.shiftDay(first,offset));
    assert.equal(core.daysBetween(first,date),offset);
    return value(core.parseService({day:date,seconds:String(next(1000000000))}));
  }
  for (let i=0;i<500;i++) {
    const a=randomInstant(), b=randomInstant(), c=randomInstant(), n=sec(next(100000));
    assert.deepEqual(elapsed(core.formatElapsed(a.seconds)),a.seconds);
    assert.deepEqual(value(core.subtractSeconds(core.addSeconds(a,n),n)),a);
    const axis=core.align(a,b);
    for (const [original,aligned] of [[a,axis.left],[b,axis.right]]) {
      const base=value(core.parseService({day:axis.day,seconds:wire(aligned)}));
      const delta=sec(core.daysBetween(axis.day,original.day)*86400);
      assert.deepEqual(value(core.subtractSeconds(base,delta)).seconds,original.seconds);
      assert.equal(core.compareInstants(base,original),0);
    }
    const [x,y,z]=[a,b,c].sort(core.compareInstants);
    assert.ok(core.compareInstants(x,y)<=0 && core.compareInstants(y,z)<=0);
    assert.ok(core.compareInstants(x,z)<=0 && core.compareInstants(z,x)>=0);
  }
});

test('time: validate the edit day even for callers without TypeScript', () => {
  rejects(core.parseEdit('2100-02-29','04:37'),'invalid_day');
  rejects(core.parseEdit(null,'04:37'),'day_format');
});

test('time: rendering endpoints and exact overflow by one second', () => {
  const lo='0001-01-01', hi='9999-12-31';
  const start=-62135596800-19800, last=253402300799-19800;
  for(const [epochSeconds,date,hour,minute,second] of [[start,lo,0,0,0],[last,hi,23,59,59]]) {
    const observation=value(core.parseObservation({epochSeconds}));
    assert.deepEqual(value(core.renderObservation(observation)),{day:date,hour,minute,second});
  }
  for (const epochSeconds of [start-1,last+1])
    rejects(core.renderObservation(value(core.parseObservation({epochSeconds}))),'day_range');
  const end=core.addSeconds(instant(lo,'00:00'),sec(3652059*86400-1));
  assert.equal(value(core.renderService(end)).day,hi);
  assert.equal(core.compareInstants(end,instant(hi,'23:59:59')),0);
  rejects(core.renderService(core.addSeconds(end,sec(1))),'day_range');
  assert.equal(core.compareInstants(core.addSeconds(end,sec(1)),end),1);
});

test('time: unlimited hours remain exact beyond numeric precision with and without seconds', () => {
  const hours='1'+'0'.repeat(30);
  const n=elapsed(hours+':00');
  assert.equal(wire(n),'3600'+'0'.repeat(30));
  const later=instant(before,hours+':00:01');
  assert.equal(core.formatElapsed(later.seconds),hours+':00:01');
  assert.deepEqual(value(core.subtractSeconds(later,sec(1))).seconds,n);
  assert.equal(core.canTransfer(instant(before,hours+':00'),sec(1),later),true);
  assert.equal(core.canTransfer(instant(before,hours+':00'),sec(2),later),false);
});

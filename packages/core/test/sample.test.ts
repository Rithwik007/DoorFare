import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/index.ts';
import { bad, frozen, must } from '../test-support/assertions.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

test('SAMPLE deterministic regeneration, actual SHA-256 pins, dates, fares and seconds', async () => {
  assert.equal(typeof core.parseSample, 'function');
  const { deriveSample, readPins } = await import('../../../tools/derive-sample.mts');
  const text = read('sample/doorfare-sample.json');
  assert.ok(deriveSample() === text && deriveSample() === text, 'derived sample differs');
  const s = must(core.parseSample(JSON.parse(text)));
  frozen(s);
  const pins = readPins();
  assert.deepEqual(s.provenance, pins.provenance);
  assert.equal(s.provenance.commit, 'fd09208');
  assert.equal(s.onward.length, 42);
  assert.equal(s.aliases.length, 50);
  assert.equal(s.day, '2026-12-16');
  assert.equal(s.dropDay, '2026-12-17');
  assert.equal(s.dropDay, pins.bmtcDay);
  assert.equal(s.dropDay, pins.dropDay);
  assert.equal(must(core.renderService(s.intercity.listing)).day, s.dropDay);
  assert.equal(must(core.shiftDay(s.day, 1)), s.dropDay);
  assert.equal(core.formatElapsed(s.intercity.listing.seconds), '28:30:00');
  assert.equal(core.formatElapsed(s.intercity.timetable.seconds), '28:37:00');
  assert.equal(core.formatElapsed(s.intercity.departure.seconds), '17:30:00');
  assert.deepEqual(must(core.renderObservation(s.intercity.observedAt)),
    { day: '2026-12-16', hour: 2, minute: 42, second: 2 });
  assert.equal(pins.checkedDay, '2026-12-15');
  assert.equal(s.intercity.displayedSeatsUnverified, 30);
  assert.deepEqual(s.walks, { start: 16.5, metro: 74, transfer: 489, end: 171.5 });
  assert.equal(must(core.parsePaise(s.metro.fare)), 4000);
  assert.equal(must(core.parsePaise(s.intercity.fare)), 97000);
  assert.equal(Object.keys(s.places).length, 8);
  for (const place of Object.values(s.places)) must(core.parsePlaceKey(place));
  for (const a of s.aliases) must(core.parseEvidence({source:a.key,basis:'scheduled',observedAt:null}));
  for (const [i,row] of s.onward.entries()) {
    assert.equal(row.day, pins.bmtcDay);
    assert.equal(must(core.parsePaise(row.fare)), 3500);
    assert.equal(row.identity.kind,'incomplete');
    assert.ok(row.identity.absent.includes('day') && row.identity.absent.includes('direction'));
    assert.equal(core.compareInstants(row.departure,row.arrival),-1);
    const ref = s.aliases.find(a => a.key === row.identity.reference);
    assert.equal(ref?.pointer, '/onward/selected_options/' + i);
  }
  for (const instant of [s.metro.departure,s.metro.arrival,s.intercity.departure,
    s.intercity.listing,s.intercity.timetable,...s.onward.flatMap(r => [r.departure,r.arrival])]) {
    assert.equal(must(core.parseElapsed(core.formatElapsed(instant.seconds))).toJSON(),instant.seconds.toJSON());
  }
});

test('SAMPLE strict shape, provenance, aliases, identity gaps and timing', () => {
  const raw = JSON.parse(read('sample/doorfare-sample.json'));
  const row = raw.onward[0];
  const alter = (change: object) => ({...raw,onward:[{...row,...change},...raw.onward.slice(1)]});
  bad(core.parseSample({...raw,schemaVersion:2}), 'sample_version');
  bad(core.parseSample({...raw,extra:0}), 'sample_shape');
  bad(core.parseSample({...raw,aliases:[raw.aliases[1],...raw.aliases.slice(1)]}), 'sample_alias');
  for (const invalid of [null,{}, {...raw,provenance:{...raw.provenance,commit:'other'}},
    {...raw,places:{...raw.places,gate:'place:Wrong'}}, {...raw,dropDay:raw.day},
    {...raw,walks:{...raw.walks,metro:0}}, {...raw,entry:0},
    {...raw,metro:{...raw.metro,fare:-1}}, {...raw,metro:{...raw.metro,identity:null}},
    {...raw,intercity:{...raw.intercity,listing:'16200'}},
    {...raw,intercity:{...raw.intercity,observedAt:{epochSeconds:0}}},
    {...raw,onward:raw.onward.slice(1)},alter({day:raw.day}),alter({extra:1}),
    alter({alias:'sample:Bad'}),alter({alias:raw.onward[1].alias}),alter({route:'unreviewed!'}),
    alter({departure:'00:70:00'}),alter({departure:'04:45'}),alter({mask:'days:1'}),
    alter({departure:row.arrival}),alter({fare:1.5}),alter({fare:'3500'})]) {
    assert.equal(core.parseSample(invalid).ok,false);
  }
});

test('SAMPLE sample, tools, core and test sources pass the output privacy filter', async () => {
  const { unsafe } = await import('../../../tools/privacy.mts');
  const decimal = ['1','2345'].join('.');
  const host = ['routing','openstreetmap','de'].join('.');
  for (const hit of [decimal+', -'+decimal, '+'+decimal+' '+decimal,host,
    ['https:', '', 'example.invalid'].join('/')]) assert.ok(unsafe(hit), 'privacy detection missed');
  assert.equal(unsafe(read('sample/doorfare-sample.json')),false);
  for (const dir of ['packages/core/src','packages/core/test','packages/core/test-support','tools']) {
    for (const f of readdirSync(join(root,dir),{recursive:true,withFileTypes:true})) {
      if (!f.isFile()) continue;
      let source = readFileSync(join(f.parentPath, f.name),'utf8');
      // Exactly one legacy invalid-input literal in each pre-existing negative test.
      if (dir === 'packages/core/test' && ['keys.test.ts','evidence.test.mjs'].includes(f.name))
        source = source.replace(['https:', '', 'example.invalid'].join('/'),'');
      assert.equal(unsafe(source),false,'private pattern in a source file');
    }
  }
});

test('SAMPLE reporter passes a safe diagnostic through the guard', async () => {
  const {default: report} = await import('../../../tools/private-reporter.mjs');
  const output = [];
  for await (const line of report([{type:'test:diagnostic',data:{nesting:0,message:'guard probe'}}]))
    output.push(line);
  assert.ok(output.join('').includes('guard probe'));
});

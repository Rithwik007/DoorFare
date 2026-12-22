// Compile a downloaded GTFS zip into data/compiled/<name>.json (git-ignored, decision 0024).
// Usage: node tools/build-timetable.mts <key> <zip>[,<zip>...] "<title>" "<attribution>" "<licence>"
// Several comma-separated zips compile into one network (decision 0024): ids are prefixed by file
// name and walking links connect stops across feeds.
// The output keeps stop names and walking seconds only; coordinates are dropped.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { compileFeeds } from '../packages/timetable/src/index.ts';

// Minimal ZIP reader: central directory + stored/deflated entries. No dependency.
export function unzip(buf:Buffer, wanted:readonly string[]) {
  let eocd = -1;
  for (let i = buf.length-22; i >= Math.max(0,buf.length-65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not_a_zip');
  const count = buf.readUInt16LE(eocd+10);
  let p = buf.readUInt32LE(eocd+16);
  const out:Record<string,string> = {};
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad_directory');
    const method = buf.readUInt16LE(p+10), size = buf.readUInt32LE(p+20);
    const nameLen = buf.readUInt16LE(p+28), extra = buf.readUInt16LE(p+30), comment = buf.readUInt16LE(p+32);
    const local = buf.readUInt32LE(p+42);
    const name = buf.toString('utf8',p+46,p+46+nameLen).split('/').pop() ?? '';
    p += 46+nameLen+extra+comment;
    if (!wanted.includes(name)) continue;
    const start = local+30+buf.readUInt16LE(local+26)+buf.readUInt16LE(local+28);
    const data = buf.subarray(start,start+size);
    out[name] = (method === 0 ? data : method === 8 ? inflateRawSync(data) : Buffer.alloc(0)).toString('utf8');
  }
  return out;
}

if (import.meta.main) {
  const [name,zip,title,attribution,licence] = process.argv.slice(2);
  if (!name || !zip || !title || !attribution || !licence || !/^[a-z0-9_-]+$/.test(name)) {
    process.stderr.write('usage: node tools/build-timetable.mts <key> <zip> "<title>" "<attribution>" "<licence>"\n'); process.exit(2);
  }
  const wanted = ['stops.txt','routes.txt','trips.txt','stop_times.txt','calendar.txt','calendar_dates.txt','feed_info.txt','fare_attributes.txt','fare_rules.txt'];
  const paths = zip.split(',').map(z => z.trim()).filter(Boolean);
  const feeds = paths.map(z => ({key:paths.length > 1 ? (z.split(/[\\/]/).pop() ?? z).replace(/\.zip$/i,'') : '',files:unzip(readFileSync(resolve(z)),wanted)}));
  const result = compileFeeds(feeds,{name:title,attribution,licence});
  if (!result.ok) { process.stderr.write('compile failed: '+result.code+'\n'); process.exit(1); }
  const dir = join(import.meta.dirname,'..','data','compiled');
  mkdirSync(dir,{recursive:true});
  const tt = result.value;
  writeFileSync(join(dir,name+'.json'),JSON.stringify(tt));
  process.stdout.write(`${name}: ${tt.stops.length} stops, ${tt.patterns.length} patterns, ${tt.patterns.reduce((n,p) => n+p.trips.length,0)} trips, `+
    `${tt.footpaths.length} walking links, valid ${tt.feed.validFrom}-${tt.feed.validTo}\n`);
}

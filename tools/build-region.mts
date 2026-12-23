// Build data/compiled/<key>.dft, the compact timetables the server reads (decisions 0036 and 0037).
//   node tools/build-region.mts                 every region in timetables/regions.json, plus the city packs
//   node tools/build-region.mts --fetch         also download feeds that are missing locally
// Feeds state no licence, so neither they nor the compiled region are committed: data/ is ignored
// and the image build runs this instead. A feed whose SHA-256 differs from the pinned one is refused.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { compileFeeds, encodeTimetable } from '../packages/timetable/src/index.ts';
import type { Timetable } from '../packages/timetable/src/index.ts';
import { unzip } from './build-timetable.mts';

type Region = Readonly<{title:string; attribution:string; licence:string; feeds:readonly Readonly<{key:string;url:string;sha256:string;ignoreFeedDates?:boolean;towns?:boolean;townNames?:boolean;noTimepoints?:boolean;live?:boolean}>[]}>;
const root = resolve(import.meta.dirname,'..'), raw = join(root,'data','raw','india'), out = join(root,'data','compiled');
const fetching = process.argv.includes('--fetch');
mkdirSync(raw,{recursive:true}); mkdirSync(out,{recursive:true});
const wanted = ['stops.txt','routes.txt','trips.txt','stop_times.txt','calendar.txt','calendar_dates.txt','feed_info.txt','frequencies.txt','fare_attributes.txt','fare_rules.txt'];
const save = (key:string, tt:Timetable) => {
  const bytes = encodeTimetable(tt);
  writeFileSync(join(out,key+'.dft'),bytes);
  process.stdout.write(`${key}: ${tt.stops.length} stops, ${tt.places?.length ?? 0} places, ${tt.patterns.length} patterns, ${tt.patterns.reduce((n,p) => n+p.trips.length,0)} trips, `+
    `${tt.footpaths.length} walking links, ${tt.dropped ?? 0} impossible trips left out, ${tt.repaired ?? 0} kept without a bad stop, ${Math.round(bytes.length/1e6)} MB, valid ${tt.feed.validFrom}-${tt.feed.validTo}\n`);
};

// City packs shipped in the repository, in the compact form.
if (!process.argv.includes('--regions-only')) for (const f of readdirSync(join(root,'timetables')).filter(n => /^[a-z0-9_-]+\.json\.gz$/.test(n)))
  save(f.replace('.json.gz',''),JSON.parse(gunzipSync(readFileSync(join(root,'timetables',f))).toString('utf8')) as Timetable);

const regions = JSON.parse(readFileSync(join(root,'timetables','regions.json'),'utf8')) as Record<string,Region>;
for (const [key,region] of Object.entries(regions)) {
  const feeds:{key:string;files:Record<string,string>;towns:boolean;townNames:boolean;noTimepoints:boolean;live:boolean}[] = [];
  for (const f of region.feeds) {
    const path = join(raw,f.key+'.zip');
    if (!existsSync(path) && fetching) {
      const res = await fetch(f.url,{signal:AbortSignal.timeout(120_000)});
      if (!res.ok) throw new Error('feed_download_'+res.status+' '+f.key);
      writeFileSync(path,Buffer.from(await res.arrayBuffer()));
    }
    if (!existsSync(path)) throw new Error('feed_missing '+f.key+' (run with --fetch)');
    const bytes = readFileSync(path);
    if (createHash('sha256').update(bytes).digest('hex') !== f.sha256) throw new Error('feed_checksum '+f.key);
    // Some feeds carry a stale validity header while their calendars run on; the calendars decide.
    const files = unzip(bytes,wanted);
    if (f.ignoreFeedDates) delete files['feed_info.txt'];
    feeds.push({key:f.key,files,towns:!!f.towns,townNames:!!f.townNames,noTimepoints:!!f.noTimepoints,live:!!f.live});
  }
  const r = compileFeeds(feeds,{name:region.title,attribution:region.attribution,licence:region.licence,railWalkMetres:1500,railEntrySeconds:600,maxBusKmh:85,maxRailKmh:165,places:true});
  if (!r.ok) throw new Error('compile_failed '+r.code);
  save(key,r.value);
}

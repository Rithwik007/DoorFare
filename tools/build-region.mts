// Build data/compiled/<key>.dft, the compact timetables the server reads (decisions 0036 and 0037).
//   node tools/build-region.mts                 every region in timetables/regions.json, plus the city packs
//   node tools/build-region.mts --fetch         also download feeds that are missing locally
// Feeds state no licence, so neither they nor the compiled region are committed: data/ is ignored
// and the image build runs this instead. A feed whose SHA-256 differs from the pinned one is refused.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { compileFeeds, encodeGeometry, encodeTimetable } from '../packages/timetable/src/index.ts';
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
  const r = compileFeeds(feeds,{geometry:true,name:region.title,attribution:region.attribution,licence:region.licence,railWalkMetres:1500,railEntrySeconds:600,maxBusKmh:85,maxRailKmh:165,places:true});
  if (!r.ok) throw new Error('compile_failed '+r.code);
  save(key,r.value);
  // Stop positions and road shapes for the map go in their own file, read one trip at a time.
  const g = r.geometry;
  if (g) {
    const used = new Set(g.shapeOf), shapes = new Map<string,number[]>();
    for (const f of region.feeds) {
      const text = unzip(readFileSync(join(raw,f.key+'.zip')),['shapes.txt'])['shapes.txt'] ?? '';
      const head = text.slice(0,text.indexOf('\n')).replace('\ufeff','').trim().split(',');
      if (head.slice(0,4).join() !== 'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence') throw new Error('shape_columns '+f.key);
      let at = text.indexOf('\n')+1, id = '', list:number[]|undefined, before = -Infinity;
      while (at > 0 && at < text.length) {
        let end = text.indexOf('\n',at);
        if (end < 0) end = text.length;
        const [shape = '',lat = '',lon = '',seq = ''] = text.slice(at,end).split(',',4);
        at = end+1;
        if (!shape) continue;
        if (shape !== id) { id = shape; const k = f.key+':'+shape; list = used.has(k) ? shapes.get(k) ?? [] : undefined; if (list) shapes.set(k,list); before = -Infinity; }
        if (Number(seq) <= before) throw new Error('shape_order '+f.key);
        before = Number(seq);
        if (list) list.push(Math.round(Number(lat)*100_000),Math.round(Number(lon)*100_000));
      }
    }
    const bytes = encodeGeometry(g.stops,g.shapeOf,shapes);
    writeFileSync(join(out,key+'.geo'),bytes);
    process.stdout.write(`${key} map: ${shapes.size} road shapes, ${g.shapeOf.filter(s => shapes.has(s)).length} of ${g.shapeOf.length} patterns, ${Math.round(bytes.length/1e6)} MB\n`);
  }
}

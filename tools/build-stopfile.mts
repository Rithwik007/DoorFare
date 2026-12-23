// Build the local stop-location file for on-device GPS matching (decisions 0015 and 0032).
// Usage: node tools/build-stopfile.mts <city> <zip>[,<zip>...]
// Writes data/stops/<city>.json, which is git-ignored and never committed: it holds stop positions,
// which decision 0009 keeps out of tracked files. Keys are the same normalised display names the
// timetable search groups stops by, so a plan's stop names find their points.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { rows } from '../packages/timetable/src/index.ts';
import { unzip } from './build-timetable.mts';

export const normName = (s:string):string => s.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twd|towards)\s+.*$/i,'').trim()
  .toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

export type StopFile = Readonly<{version:1; city:string; sources:readonly string[];
  stops:Readonly<Record<string,Readonly<{name:string; points:readonly (readonly [number,number])[]}>>>}>;

export function buildStopFile(city:string, feeds:readonly Readonly<{source:string; stopsTxt:string}>[]):StopFile {
  const stops:Record<string,{name:string;points:[number,number][]}> = {};
  for (const feed of feeds) for (const r of rows(feed.stopsTxt)) {
    const lat = Number(r.stop_lat), lon = Number(r.stop_lon), name = (r.stop_name ?? '').trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const key = normName(name);
    if (!key) continue;
    const entry = stops[key] ??= {name:name.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twd|towards)\s+.*$/i,'').trim(),points:[]};
    // Six decimals is about 0.1 m: plenty for matching, no more precision than the feed.
    const point:[number,number] = [Number(lat.toFixed(6)),Number(lon.toFixed(6))];
    if (!entry.points.some(p => p[0] === point[0] && p[1] === point[1])) entry.points.push(point);
  }
  return {version:1,city,sources:feeds.map(f => f.source),stops};
}

if (import.meta.main) {
  const [city,zips] = process.argv.slice(2);
  if (!city || !zips || !/^[a-z0-9_-]+$/.test(city)) {
    process.stderr.write('usage: node tools/build-stopfile.mts <city> <zip>[,<zip>...]\n'); process.exit(2);
  }
  const feeds = zips.split(',').map(z => z.trim()).filter(Boolean).map(z => ({
    source:(z.split(/[\\/]/).pop() ?? z).replace(/\.zip$/i,''),
    stopsTxt:unzip(readFileSync(resolve(z)),['stops.txt'])['stops.txt'] ?? ''}));
  const file = buildStopFile(city,feeds);
  const dir = resolve(import.meta.dirname,'..','data','stops');
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,city+'.json'),JSON.stringify(file));
  process.stdout.write('stop file '+city+': '+Object.keys(file.stops).length+' named stops (local only, git-ignored)\n');
}

import { attachRaw, rawOf } from './flat.ts';
import type { Pattern, Timetable, Times } from './types.ts';

// Compact binary form of a compiled timetable (decision 0037). Stop times are Int32 arrays read in
// place from the file's buffer, so a large network costs about its file size in memory instead of
// several times that as parsed JSON. The content is the same coordinate-free data.
// Layout: 'DFT1', header length (uint32 LE), header JSON, zero padding to 4 bytes, then Int32 LE
// sections in the order of `sections`.
type Header = Omit<Timetable,'patterns'|'footpaths'> & Readonly<{headsigns:readonly string[]; serviceIds:readonly string[]; counts:readonly number[]}>;
// Standard in Node and browsers; this package compiles without either's type library.
declare const TextEncoder:{new():{encode(s:string):Uint8Array}};
declare const TextDecoder:{new():{decode(b:Uint8Array):string}};
const magic = [0x44,0x46,0x54,0x31];

export function encodeTimetable(tt:Timetable):Uint8Array {
  const raw = rawOf(tt), headsigns:string[] = [], hid = new Map<string,number>(), trips = new Int32Array(raw.service.length*2);
  let at = 0;
  for (const p of tt.patterns) for (const t of p.trips) {
    let h = hid.get(t.headsign);
    if (h === undefined) { h = headsigns.length; hid.set(t.headsign,h); headsigns.push(t.headsign); }
    trips[at*2] = raw.service[at] ?? -1; trips[at*2+1] = h; at++;
  }
  const serviceIds = raw.serviceIds, sections = [raw.pat,raw.stops,trips,raw.walks,raw.arr,raw.dep,...(raw.keys && raw.seqs ? [raw.keys,raw.seqs] : [])];
  const {patterns:_p,footpaths:_f,...rest} = tt;
  const header = new TextEncoder().encode(JSON.stringify({...rest,headsigns,serviceIds,counts:sections.map(s => s.length)} satisfies Header));
  const body = 8+header.length+(4-header.length%4)%4;
  const out = new Uint8Array(body+sections.reduce((n,s) => n+s.byteLength,0));
  out.set(magic,0);
  const view = new DataView(out.buffer);
  view.setUint32(4,header.length,true);
  out.set(header,8);
  let o = body;
  for (const s of sections) for (const v of s) { view.setInt32(o,v,true); o += 4; }
  return out;
}

export function decodeTimetable(input:Uint8Array):Timetable {
  if (input.length < 8 || magic.some((b,i) => input[i] !== b)) throw new Error('not_a_timetable_pack');
  // Int32 views need 4-byte alignment; a pooled buffer may not have it.
  const bytes = input.byteOffset%4 ? input.slice() : input;
  const length = new DataView(bytes.buffer,bytes.byteOffset).getUint32(4,true);
  const {headsigns,serviceIds,counts,...rest} = JSON.parse(new TextDecoder().decode(bytes.subarray(8,8+length))) as Header;
  let o = bytes.byteOffset+8+length+(4-length%4)%4;
  if ((counts.length !== 6 && counts.length !== 8) || o+counts.reduce((a,b) => a+b,0)*4 !== bytes.byteOffset+bytes.length) throw new Error('truncated_timetable_pack');
  const next = (i:number) => { const n = counts[i] ?? 0, s = new Int32Array(bytes.buffer as ArrayBuffer,o,n); o += n*4; return s; };
  const pat = next(0), stops = next(1), trips = next(2), walks = next(3), arr = next(4), dep = next(5), keys = counts.length === 8 ? next(6) : undefined, seqs = counts.length === 8 ? next(7) : undefined;
  const patterns:Pattern[] = [];
  let sAt = 0, tAt = 0, vAt = 0;
  for (let i = 0; i < pat.length; i += 3) {
    const route = pat[i] ?? 0, n = pat[i+1] ?? 0, count = pat[i+2] ?? 0, first = tAt, base = vAt;
    let made:Pattern['trips']|undefined;
    // Trip objects are built the first time a search looks at the pattern.
    const from = sAt;
    let list:readonly number[]|undefined;
    patterns.push({route,get stops() { return list ??= Array.from(stops.subarray(from,from+n)); },
      headsign:k => headsigns[trips[(first+k)*2+1] ?? -1] ?? '',get trips() {
      return made ??= Array.from({length:count},(_,k) => ({service:serviceIds[trips[(first+k)*2] ?? -1] ?? '',headsign:headsigns[trips[(first+k)*2+1] ?? -1] ?? '',
        arr:arr.subarray(base+k*n,base+(k+1)*n) as Times,dep:dep.subarray(base+k*n,base+(k+1)*n) as Times,...(keys && (keys[(first+k)*2] || keys[(first+k)*2+1]) ? {key:[keys[(first+k)*2] ?? 0,keys[(first+k)*2+1] ?? 0] as const} : {})}));
    },...(seqs?.[from] ? {seq:seqs.subarray(from,from+n)} : {})});
    sAt += n; tAt += count; vAt += n*count;
  }
  let links:(readonly [number,number,number])[]|undefined;
  const tt:Timetable = {...rest,patterns,get footpaths() {
    return links ??= Array.from({length:walks.length/3},(_,i) => [walks[i*3] ?? 0,walks[i*3+1] ?? 0,walks[i*3+2] ?? 0] as const);
  }};
  const service = new Int32Array(trips.length/2);
  for (let i = 0; i < service.length; i++) service[i] = trips[i*2] ?? -1;
  attachRaw(tt,{pat,stops,service,arr,dep,walks,serviceIds,...(keys && seqs ? {keys,seqs} : {})});
  return tt;
}

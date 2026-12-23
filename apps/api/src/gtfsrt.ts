// GTFS-Realtime trip updates, read without a dependency (decision 0039). Only the fields DoorFare
// uses are taken: trip id, service date, time of the last signal, and predicted calls. For the map
// (decision 0040) positions of vehicles on a named trip are read too, held in memory for seconds and
// never written or logged. Vehicles without a trip are skipped, and plates are never read.
export type Call = Readonly<{seq:number; time:number}>;
export type TripUpdate = Readonly<{id:string; date:string; seen:number; calls:readonly Call[]}>;
export type LiveFeed = Readonly<{at:number; updates:readonly TripUpdate[]}>;
export type Vehicle = Readonly<{id:string; date:string; seen:number; lat:number; lon:number}>;
export type VehicleFeed = Readonly<{at:number; vehicles:readonly Vehicle[]}>;

type Field = readonly [field:number, value:number|Uint8Array];
// One protobuf message as [field, value] pairs. Anything malformed throws; the caller treats that as no data.
function fields(b:Uint8Array):Field[] {
  const out:Field[] = [];
  let i = 0;
  const varint = () => {
    let v = 0n, shift = 0n;
    for (let n = 0; n < 10; n++) {
      const x = b[i++];
      if (x === undefined) throw new Error('rt_truncated');
      v |= BigInt(x&127) << shift;
      if (!(x&128)) return Number(BigInt.asIntN(64,v));
      shift += 7n;
    }
    throw new Error('rt_varint');
  };
  while (i < b.length) {
    const tag = varint(), wire = tag&7, field = Math.floor(tag/8);
    if (wire === 0) out.push([field,varint()]);
    else if (wire === 2) {
      const n = varint();
      if (n < 0 || i+n > b.length) throw new Error('rt_truncated');
      out.push([field,b.subarray(i,i+n)]); i += n;
    } else if (wire === 5 || wire === 1) {
      const n = wire === 5 ? 4 : 8;
      if (i+n > b.length) throw new Error('rt_truncated');
      out.push([field,b.subarray(i,i+n)]); i += n;
    }
    else throw new Error('rt_wire');
  }
  return out;
}
const sub = (m:readonly Field[], f:number) => { const v = m.find(x => x[0] === f)?.[1]; return v instanceof Uint8Array ? fields(v) : undefined; };
const num = (m:readonly Field[]|undefined, f:number) => { const v = m?.find(x => x[0] === f)?.[1]; return typeof v === 'number' ? v : undefined; };
const text = (m:readonly Field[]|undefined, f:number) => { const v = m?.find(x => x[0] === f)?.[1]; return v instanceof Uint8Array ? new TextDecoder().decode(v) : ''; };

export function readTripUpdates(bytes:Uint8Array):LiveFeed {
  const root = fields(bytes), at = num(sub(root,1),3);
  if (at === undefined) throw new Error('rt_header');
  const updates:TripUpdate[] = [];
  for (const [f,v] of root) {
    if (f !== 2 || !(v instanceof Uint8Array)) continue;
    const u = sub(fields(v),3), trip = u && sub(u,1), id = text(trip,1), date = text(trip,3), seen = num(u,4);
    if (!u || !id || !/^\d{8}$/.test(date) || seen === undefined) continue;
    const calls:Call[] = [];
    for (const [g,w] of u) {
      if (g !== 2 || !(w instanceof Uint8Array)) continue;
      const c = fields(w), seq = num(c,1), time = num(sub(c,2) ?? sub(c,3),2);
      // schedule_relationship 1 is "skipped", 2 "no data": neither is a prediction.
      if (seq !== undefined && time !== undefined && time > 0 && (num(c,5) ?? 0) === 0) calls.push({seq,time});
    }
    updates.push({id,date,seen,calls:calls.sort((a,b) => a.seq-b.seq)});
  }
  return {at,updates};
}

const float = (m:readonly Field[]|undefined, f:number) => { const v = m?.find(x => x[0] === f)?.[1]; return v instanceof Uint8Array && v.length === 4 ? new DataView(v.buffer,v.byteOffset,4).getFloat32(0,true) : NaN; };
export function readVehicles(bytes:Uint8Array):VehicleFeed {
  const root = fields(bytes), at = num(sub(root,1),3);
  if (at === undefined) throw new Error('rt_header');
  const vehicles:Vehicle[] = [];
  for (const [f,v] of root) {
    if (f !== 2 || !(v instanceof Uint8Array)) continue;
    const p = sub(fields(v),4), trip = p && sub(p,1), id = text(trip,1), date = text(trip,3), seen = num(p,5), where = p && sub(p,2);
    const lat = float(where,1), lon = float(where,2);
    // A point outside India's surroundings is a tracker fault, not a bus.
    if (!id || !/^\d{8}$/.test(date) || seen === undefined || !(lat > 6 && lat < 38 && lon > 68 && lon < 98)) continue;
    vehicles.push({id,date,seen,lat:Math.round(lat*1e5)/1e5,lon:Math.round(lon*1e5)/1e5});
  }
  return {at,vehicles};
}

export type Source<T> = (network:string)=>Promise<T|null>;
export type LiveSource = Source<LiveFeed>;
type Fetch = (url:string, init:RequestInit)=>Promise<Response>;
// Asked only while someone is looking. One request per network at a time, shared by everyone, and at
// most one every 20 s (the publisher asks for 15 to 30). A failure is remembered as long, so a source
// that is down is not hammered. Nothing is written to disk or logged.
export const liveSource = (base:string, networks:readonly string[], fetch:Fetch, now?:()=>number):LiveSource => feedSource(base,'trip_updates',readTripUpdates,networks,fetch,now);
export const vehicleSource = (base:string, networks:readonly string[], fetch:Fetch, now?:()=>number):Source<VehicleFeed> => feedSource(base,'vehicle_positions',readVehicles,networks,fetch,now);
function feedSource<T>(base:string, file:string, read:(b:Uint8Array)=>T, networks:readonly string[], fetch:Fetch, now:()=>number = Date.now, holdMs = 20_000):Source<T> {
  const cache = new Map<string,{until:number;value:Promise<T|null>}>();
  return network => {
    if (!networks.includes(network)) return Promise.resolve(null);
    const hit = cache.get(network);
    if (hit && now() < hit.until) return hit.value;
    const value = (async () => {
      try {
        const res = await fetch(base+'/'+network+'/rt/'+file+'.pb',{redirect:'error',signal:AbortSignal.timeout(8000)});
        if (!res.ok || Number(res.headers.get('content-length') ?? 0) > 8_000_000) return null;
        const bytes = new Uint8Array(await res.arrayBuffer());
        return bytes.length > 8_000_000 ? null : read(bytes);
      } catch { return null; }
    })();
    cache.set(network,{until:now()+holdMs,value});
    return value;
  };
}

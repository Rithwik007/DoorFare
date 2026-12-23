// Where stops are and which road a trip takes, for drawing one chosen trip on a map (decision 0040).
// This is a separate file from the timetable: it holds coordinates, so it is built into git-ignored
// data/ and the server image only, and never into anything tracked (decision 0009).
// Layout, Int32 little endian: 'DFG1', stops, patterns, points | stop lat,lon pairs | per pattern
// first point and count | point lat,lon pairs. Units are 0.00001 degree, about one metre.
export type LatLon = readonly [number,number];
export type GeometryIndex = Readonly<{stops:Int32Array; shapes:Int32Array; pointsAt:number; points:number}>;
const magic = 0x31474644, HEAD = 16;
const unit = (v:number) => Math.round(v*100_000);

export function encodeGeometry(stops:readonly (LatLon|null)[], shapeOf:readonly string[], shapes:ReadonlyMap<string,readonly number[]>):Uint8Array {
  const at = new Map<string,number>(), index = new Int32Array(shapeOf.length*2);
  let points = 0;
  shapeOf.forEach((id,i) => {
    const s = shapes.get(id);
    if (!s || s.length < 4) return;
    let first = at.get(id);
    if (first === undefined) { first = points; at.set(id,first); points += s.length/2; }
    index[i*2] = first; index[i*2+1] = s.length/2;
  });
  const out = new Int32Array(HEAD/4+stops.length*2+index.length+points*2);
  out.set([magic,stops.length,shapeOf.length,points]);
  stops.forEach((s,i) => { if (s) { out[4+i*2] = unit(s[0]); out[5+i*2] = unit(s[1]); } });
  out.set(index,4+stops.length*2);
  const base = 4+stops.length*2+index.length;
  for (const [id,first] of at) out.set(shapes.get(id) ?? [],base+first*2);
  return new Uint8Array(out.buffer);
}
// Bytes needed before any point can be read, from the first 16 bytes of the file.
export function geometryHead(head:Uint8Array):number {
  const v = new Int32Array(head.slice(0,HEAD).buffer);
  if (head.length < HEAD || v[0] !== magic) throw new Error('not_a_geometry_file');
  return HEAD+(v[1] ?? 0)*8+(v[2] ?? 0)*8;
}
export function readGeometryIndex(bytes:Uint8Array):GeometryIndex {
  const need = geometryHead(bytes);
  if (bytes.length < need) throw new Error('truncated_geometry_file');
  const v = new Int32Array(bytes.slice(0,need).buffer), stops = v[1] ?? 0;
  return {stops:v.slice(4,4+stops*2),shapes:v.slice(4+stops*2),pointsAt:need,points:v[3] ?? 0};
}
export const stopPoint = (g:GeometryIndex, stop:number):LatLon|null => {
  const a = g.stops[stop*2] ?? 0, b = g.stops[stop*2+1] ?? 0;
  return a || b ? [a/100_000,b/100_000] : null;
};

const RAD = Math.PI/180;
export function metresApart(a:LatLon, b:LatLon):number {
  const x = (b[1]-a[1])*RAD*Math.cos((a[0]+b[0])/2*RAD), y = (b[0]-a[0])*RAD;
  return Math.hypot(x,y)*6_371_000;
}
// The part of a road line between two stops. Null when the line does not pass within 1.5 km of both,
// in order: then the caller joins the stops instead and says so.
export function between(line:readonly LatLon[], from:LatLon, to:LatLon):LatLon[]|null {
  const nearest = (p:LatLon, start:number) => {
    let best = -1, d = 1500;
    for (let i = start; i < line.length; i++) { const q = line[i], m = q ? metresApart(p,q) : Infinity; if (m < d) { d = m; best = i; } }
    return best;
  };
  const a = nearest(from,0), b = a < 0 ? -1 : nearest(to,a+1);
  return a < 0 || b < 0 ? null : line.slice(a,b+1);
}
// Fewer points for the same picture: Douglas and Peucker, with the tolerance widened until it fits.
export function thin(line:readonly LatLon[], most:number):readonly LatLon[] {
  if (line.length <= most) return line;
  for (let tolerance = 10; ; tolerance *= 2) {
    const keep = new Uint8Array(line.length), stack:[number,number][] = [[0,line.length-1]];
    keep[0] = 1; keep[line.length-1] = 1;
    while (stack.length) {
      const [i,j] = stack.pop() ?? [0,0], a = line[i], b = line[j];
      if (!a || !b || j-i < 2) continue;
      const k = Math.cos(a[0]*RAD), ax = a[1]*k, dx = b[1]*k-ax, dy = b[0]-a[0], len = dx*dx+dy*dy;
      let far = -1, d = tolerance/111_195;
      for (let m = i+1; m < j; m++) {
        const p = line[m];
        if (!p) continue;
        const px = p[1]*k-ax, py = p[0]-a[0], t = len ? Math.max(0,Math.min(1,(px*dx+py*dy)/len)) : 0, e = Math.hypot(px-t*dx,py-t*dy);
        if (e > d) { d = e; far = m; }
      }
      if (far > 0) { keep[far] = 1; stack.push([i,far],[far,j]); }
    }
    const out = line.filter((_,i) => keep[i]);
    if (out.length <= most) return out;
  }
}

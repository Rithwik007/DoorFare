import { closeSync, openSync, readSync } from 'node:fs';
import { geometryHead, readGeometryIndex } from '@doorfare/agent-orchestrator';
import type { LatLon, MapSource } from '@doorfare/agent-orchestrator';

// The map file is about 40 MB, too much to hold in memory on the free host. Only its index (under
// 1 MB) is kept; the road line of a trip is read from disk when someone opens its map.
export function mapFile(path:string):MapSource {
  const fd = openSync(path,'r');
  try {
    const read = (at:number, length:number) => {
      const b = new Uint8Array(length);
      for (let got = 0; got < length;) { const n = readSync(fd,b,got,length-got,at+got); if (!n) throw new Error('truncated_geometry_file'); got += n; }
      return b;
    };
    const index = readGeometryIndex(read(0,geometryHead(read(0,16))));
    return {index,line(pattern) {
      const first = index.shapes[pattern*2] ?? 0, count = index.shapes[pattern*2+1] ?? 0;
      if (!count || first+count > index.points) return [];
      const v = new Int32Array(read(index.pointsAt+first*8,count*8).buffer);
      return Array.from({length:count},(_,i):LatLon => [(v[i*2] ?? 0)/100_000,(v[i*2+1] ?? 0)/100_000]);
    }};
  } catch (e) { closeSync(fd); throw e; }
}

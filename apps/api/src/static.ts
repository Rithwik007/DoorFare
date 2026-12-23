import { extname, join, normalize, sep } from 'node:path';

// Which built file answers a page request (decision 0042). Never throws: a malformed address used to
// end the whole server. Unknown addresses open the app; an unknown file with an extension is a 404,
// so an outdated page asking for a script that no longer exists is not handed a web page instead.
export type Found = Readonly<{status:200|404; file:string|null; immutable:boolean}>;
const none:Found = {status:404,file:null,immutable:false};
export function staticFile(dist:string, rawUrl:string|undefined, isFile:(path:string)=>boolean):Found {
  let path:string;
  try { path = decodeURIComponent((rawUrl ?? '/').split(/[?#]/,1)[0] ?? '/'); } catch { return none; }
  if (path.includes('\0')) return none;
  const file = normalize(join(dist,path)), index = join(dist,'index.html');
  if (file !== dist && file !== dist+sep && !file.startsWith(dist+sep)) return none;
  if (isFile(file)) return {status:200,file,immutable:file.startsWith(join(dist,'assets')+sep)};
  return extname(file) ? none : {status:200,file:index,immutable:false};
}

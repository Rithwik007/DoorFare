// On-device stop matching (decisions 0015 and 0032). Runs only in this page, only while it is open
// and visible, and only after the traveller switches it on. A position fix never leaves this file:
// it is compared with the plan's own stop points (fetched from this server's local stop file) and
// then discarded. The only thing passed on is the name of the stop the traveller is at.

export type StopPoints = Readonly<{name:string; points:readonly (readonly [number,number])[]}>;
export type Fix = Readonly<{lat:number; lon:number; accuracy:number}>;
export type MatchState = Readonly<{candidate:string|null; count:number}>;

export const maxAccuracyMetres = 150;   // a fix less precise than this is ignored (assumed)
export const minRadiusMetres = 80;      // "at the stop" means within this, or the fix's accuracy if larger (assumed)
export const confirmations = 2;         // consecutive matching fixes before a stop is reported

// Great-circle distance in metres (haversine). Only compared, never shown.
export function metres(a:readonly [number,number], b:readonly [number,number]):number {
  const rad = Math.PI/180, R = 6_371_000;
  const dLat = (b[0]-a[0])*rad, dLon = (b[1]-a[1])*rad;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}

// One fix in, the next state and (when confirmed) a stop name out. Ambiguous fixes, where two
// different stops are both within range, are ignored rather than guessed.
export function matchFix(fix:Fix, stops:readonly StopPoints[], state:MatchState):Readonly<{state:MatchState; stop:string|null}> {
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lon) || !(fix.accuracy >= 0) || fix.accuracy > maxAccuracyMetres)
    return {state:{candidate:null,count:0},stop:null};
  const radius = Math.max(minRadiusMetres,fix.accuracy);
  const near = stops.filter(s => s.points.some(p => metres([fix.lat,fix.lon],p) <= radius));
  if (near.length !== 1) return {state:{candidate:null,count:0},stop:null};
  const name = near[0]?.name ?? null;
  const count = name === state.candidate ? state.count+1 : 1;
  return {state:{candidate:name,count},stop:count === confirmations ? name : null};
}

// Foreground watcher. Stops on denial, when the page is hidden (resumes when visible), and on stop().
export function watchStops(stops:readonly StopPoints[], onStop:(name:string)=>void, onStatus:(s:'watching'|'paused'|'denied'|'unavailable')=>void) {
  const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
  if (!geo) { onStatus('unavailable'); return () => {}; }
  let id:number|null = null, state:MatchState = {candidate:null,count:0}, stopped = false;
  const start = () => {
    if (id !== null || stopped) return;
    id = geo.watchPosition(p => {
      const r = matchFix({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy},stops,state);
      state = r.state;
      if (r.stop) onStop(r.stop);
    }, e => { if (e.code === e.PERMISSION_DENIED) { stop(); onStatus('denied'); } }, {enableHighAccuracy:true,maximumAge:15_000,timeout:30_000});
    onStatus('watching');
  };
  const pause = () => { if (id !== null) { geo.clearWatch(id); id = null; } };
  const onVisibility = () => { if (document.hidden) { pause(); onStatus('paused'); } else start(); };
  function stop() { stopped = true; pause(); document.removeEventListener('visibilitychange',onVisibility); }
  document.addEventListener('visibilitychange',onVisibility);
  start();
  return stop;
}

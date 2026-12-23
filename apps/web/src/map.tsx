import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import type { GoOption, LiveView, MapView } from './api.ts';
import { Skeleton } from './ui.tsx';

// The map of one chosen plan (decision 0040): the road of every bus, train and metro in it, your stops,
// and each tracked bus where it was last heard. The server supplies every position and label; this file
// only draws. Map images load from OpenStreetMap and only while a map is open.
const colours = {rail:'#f2643a',metro:'#7a5af8',bus:'#2e7cf6',other:'#667085'} as const;
const esc = (s:string) => s.replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';');
const motionOk = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function LiveMap({o,live,close}:{o:GoOption;live:LiveView|null;close:()=>void}) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map|null>(null), buses = useRef(new Map<number,L.Marker>()), whole = useRef<L.LatLngBounds|null>(null), found = useRef(false);
  const [view,setView] = useState<MapView|null>(null), [failed,setFailed] = useState(false), [big,setBig] = useState(false), [follow,setFollow] = useState(false), [noTiles,setNoTiles] = useState(false);
  const rides = o.legs.flatMap(l => l.kind === 'ride' ? [l] : []);

  useEffect(() => {
    let on = true;
    setView(null); setFailed(false); setFollow(false);
    api.goMap(o.legs.flatMap(l => l.kind === 'ride' ? [l.ref] : [])).then(r => { if (on) setView(r.map); }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  },[o]);

  useEffect(() => {
    if (!view || !box.current) return;
    const m = L.map(box.current,{scrollWheelZoom:false,zoomControl:true,attributionControl:true,fadeAnimation:motionOk(),zoomAnimation:motionOk(),markerZoomAnimation:motionOk()});
    map.current = m;
    m.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(view.tiles.url,{maxZoom:view.tiles.maxZoom,attribution:'<a href="'+esc(view.tiles.creditUrl)+'" target="_blank" rel="noopener">'+esc(view.tiles.credit)+'</a>'}).addTo(m);
    let drawn = 0, lost = 0;
    tiles.on('tileload',() => { drawn++; setNoTiles(false); }).on('tileerror',() => { if (++lost > 3 && !drawn) setNoTiles(true); });
    const all:L.LatLngTuple[] = [], point = (p:readonly [number,number]):L.LatLngTuple => [p[0],p[1]];
    for (const [a,b] of view.walks) L.polyline([point(a),point(b)],{color:'#667085',weight:3,dashArray:'2 7'}).addTo(m);
    for (const leg of view.legs) {
      const line = leg.line.map(point), color = colours[leg.mode];
      all.push(...line);
      if (leg.approach.length) L.polyline(leg.approach.map(point),{color,weight:3.5,opacity:.55,dashArray:'1 7',lineCap:'round'}).addTo(m);
      L.polyline(line,{color:'#ffffff',weight:8,opacity:.85}).addTo(m);
      L.polyline(line,{color,weight:4.5,...(leg.road ? {} : {dashArray:'8 8'})}).addTo(m);
      for (const s of leg.stops) L.circleMarker(point(s.at),s.role === 'via' ? {radius:3,color,weight:1.5,fillColor:'#fff',fillOpacity:1} : {radius:7,color:'#0f1222',weight:3,fillColor:s.role === 'on' ? '#fff' : color,fillOpacity:1})
        .bindTooltip(esc(s.role === 'on' ? 'Get on: '+s.name : s.role === 'off' ? 'Get off: '+s.name : s.name)).addTo(m);
    }
    if (all.length) { whole.current = L.latLngBounds(all); m.fitBounds(whole.current,{padding:[28,28]}); } else m.setView([17,79],6);
    // The gliding bus must not lag behind the map while it zooms.
    m.on('zoomstart',() => box.current?.classList.add('map-zooming')).on('zoomend',() => box.current?.classList.remove('map-zooming')).on('dragstart',() => setFollow(false));
    const size = new ResizeObserver(() => m.invalidateSize());
    size.observe(box.current);
    const held = buses.current;
    found.current = false;
    return () => { size.disconnect(); held.clear(); m.remove(); map.current = null; };
  },[view]);

  // Move each tracked bus to where it was last heard; take it away when there is no trusted signal.
  useEffect(() => {
    const m = map.current;
    if (!m || !view) return;
    rides.forEach((r,i) => {
      const l = live?.legs[i], old = buses.current.get(i);
      if (!l?.at) { old?.remove(); buses.current.delete(i); return; }
      const label = '<b>'+esc(r.operator+' '+r.number)+'</b><br>'+esc(l.headline+(l.seen ? ' · '+l.seen : '')), at:L.LatLngTuple = [l.at[0],l.at[1]];
      if (old) { old.setLatLng(at); old.setTooltipContent(label); }
      else buses.current.set(i,L.marker(at,{icon:L.divIcon({className:'live-bus',iconSize:[34,34],html:'<span class="live-bus-dot"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M8 18v2M16 18v2"/></svg></span>'}),
        zIndexOffset:1000,keyboard:true,title:r.operator+' '+r.number,alt:'Live position of '+r.operator+' '+r.number}).bindTooltip(label,{permanent:true,direction:'top',offset:[0,-16],className:'live-bus-label'}).addTo(m));
      // The first time a bus appears, widen the view to hold both it and the route.
      if (!found.current) { found.current = true; whole.current = (whole.current ?? L.latLngBounds([at])).extend(at); m.fitBounds(whole.current,{paddingTopLeft:[70,64],paddingBottomRight:[70,28],animate:false}); }
      if (follow) m.panTo(at,{animate:motionOk()});
    });
  });

  useEffect(() => {
    if (!big) return;
    const esc2 = (e:KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    document.body.style.overflow = 'hidden'; window.addEventListener('keydown',esc2);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown',esc2); };
  },[big]);

  const tracked = rides.some(r => r.tracked), shown = live?.legs.findIndex(l => l.at) ?? -1, legLive = live?.legs[shown];
  const chip = 'rounded-lg bg-surface px-2.5 py-1.5 text-[12.5px] font-medium shadow-sm ring-1 ring-line hover:text-ink';
  function find() {
    const p = legLive?.at;
    if (p && map.current) { setFollow(true); map.current.setView([p[0],p[1]],Math.max(map.current.getZoom(),13),{animate:motionOk()}); }
  }
  return (
    <section aria-label="Map of this plan" className={big ? 'fixed inset-0 z-[70] flex flex-col bg-surface' : 'overflow-hidden rounded-xl bg-surface ring-1 ring-line'}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <p className="mr-auto flex items-center gap-2 text-[13px] font-medium" role="status">{legLive ? <><span className="pulse-dot h-2 w-2 rounded-full bg-ok text-ok"/>Live bus on the map</> : tracked ? 'No live position right now' : 'Route map'}</p>
        {legLive ? <button type="button" className={chip} aria-pressed={follow} onClick={() => follow ? setFollow(false) : find()}>{follow ? 'Following' : 'Follow bus'}</button> : null}
        <button type="button" className={chip} onClick={() => { setFollow(false); if (whole.current) map.current?.fitBounds(whole.current,{padding:[28,28]}); }}>Whole route</button>
        <button type="button" className={chip} onClick={() => setBig(!big)}>{big ? 'Smaller' : 'Full screen'}</button>
        <button type="button" className={chip} onClick={close}>Hide</button>
      </div>
      <div className={'relative isolate '+(big ? 'min-h-0 flex-1' : 'h-80 xl:h-96')}>
        {failed ? <p className="grid h-full place-items-center px-6 text-center text-[13px] text-mute">The map is not available right now. The plan below still works.</p>
          : <>{view ? null : <Skeleton className="absolute inset-0 !rounded-none"/>}<div ref={box} className="h-full w-full bg-sunk"/></>}
        {noTiles ? <p className="absolute top-2 left-1/2 z-[500] -translate-x-1/2 rounded-lg bg-surface px-3 py-1.5 text-[12px] text-mute shadow ring-1 ring-line">Map background did not load. The route is still drawn.</p> : null}
      </div>
      <p className="border-t border-line px-3 py-2 text-[11.5px] leading-relaxed text-faint">{legLive ? 'The bus is shown where it was last heard ('+(legLive.seen ?? '')+'), and moves when a new signal arrives, usually every few minutes. The dotted line is the way it comes to your stop. ' : tracked ? 'The bus appears here while it is running and sending a signal. ' : 'This service has no live position. '}
        {view?.legs.some(l => !l.road && l.line.length) ? 'Dashed lines join stops and are not the real road or track. ' : ''}{live?.credit ?? ''}</p>
    </section>
  );
}

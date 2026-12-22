import type { Timetable } from './types.ts';

// Stop search by name for the trip form. Groups platforms of one station into one choice.
export type StopChoice = Readonly<{group:number; name:string; stops:readonly number[]; modes:readonly string[]}>;
const norm = (s:string):string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

// One choice per display name: platforms and same-named stop entries are merged.
export function groups(tt:Timetable):readonly StopChoice[] {
  const map = new Map<string,{group:number;name:string;stops:number[];modes:string[]}>();
  tt.stops.forEach((s,i) => {
    // One choice per place: drop platform and direction suffixes ("X - Platform 2", "X Twd Y").
    const name = s.name.replace(/\s*-\s*Platform.*$/i,'').replace(/\s+(twd|towards)\s+.*$/i,'').trim();
    const key = norm(name);
    const g = map.get(key) ?? {group:s.group,name,stops:[],modes:[]};
    g.stops.push(i);
    if (s.mode && !g.modes.includes(s.mode)) g.modes.push(s.mode);
    map.set(key,g);
  });
  return [...map.values()];
}
export function stopsNamed(tt:Timetable, name:string):readonly number[] {
  const key = norm(name);
  return groups(tt).find(g => norm(g.name) === key)?.stops ?? [];
}

export function findStops(tt:Timetable, query:string, limit = 8):readonly StopChoice[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const words = q.split(' ');
  const scored:{c:StopChoice;score:number}[] = [];
  for (const c of groups(tt)) {
    const name = norm(c.name);
    if (!words.every(w => name.includes(w))) continue;
    const score = (name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2)*1000 + name.length;
    scored.push({c,score});
  }
  return scored.sort((a,b) => a.score-b.score || a.c.group-b.c.group).slice(0,limit).map(x => x.c);
}

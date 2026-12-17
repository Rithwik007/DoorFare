import { parseDay } from './calendar.ts';
import { key, parsePlaceKey } from './keys.ts';
import { fail, hasFields, ok } from './result.ts';
import { compareInstants, parseService } from './time.ts';
import { strictlyCheaper, sumComponents } from './totals.ts';
import { list, natural, record } from './wire.ts';

// A path key includes walks. The designated onward trip alone determines backup exclusion.
function parsePath(raw: unknown) {
  if (!record(raw) || !hasFields(raw,'alias','legs','tripIndex','changes','departure','gate','leaveBy','components')
    || !list(raw.legs) || !natural(raw.tripIndex) || !natural(raw.changes)
    || !list(raw.components) || !raw.components.every(record)) return null;
  const alias = key(raw.alias,'sample');
  const departure = parseService(raw.departure);
  const gate = raw.gate === null ? ok(null) : parseService(raw.gate);
  const leave = raw.leaveBy === null ? ok(null) : parseService(raw.leaveBy);
  const total = sumComponents(raw.components);
  if (!alias.ok || !departure.ok || !gate.ok || !leave.ok || !total.ok
    || (gate.value && compareInstants(gate.value,departure.value) < 0)
    || (leave.value && compareInstants(leave.value,departure.value) > 0)) return null;
  const legs = [];
  let previous: string | undefined;
  for (const leg of raw.legs) {
    if (!record(leg) || !hasFields(leg,'reference','day','from','to')) return null;
    const ref = key(leg.reference,'sample'), day = parseDay(leg.day);
    const from = parsePlaceKey(leg.from), to = parsePlaceKey(leg.to);
    if (!ref.ok || !day.ok || !from.ok || !to.ok || (previous && previous !== from.value)) return null;
    legs.push({reference:ref.value, day:day.value, from:from.value, to:to.value});
    previous = to.value;
  }
  const trip = legs[raw.tripIndex];
  if (!trip || trip.day !== departure.value.day) return null;
  return {alias:alias.value, path:JSON.stringify(legs), trip:JSON.stringify([trip.day,trip.reference]),
    departure:departure.value,gate:gate.value,leave:leave.value,changes:raw.changes,total:total.value};
}

type Path = NonNullable<ReturnType<typeof parsePath>>;
type Timed = Path & {gate:NonNullable<Path['gate']>};
const timed = (p: Path): p is Timed => p.gate !== null;

function collapse(paths: Path[]) {
  const grouped = new Map<string,Path[]>();
  for (const row of paths) {
    const group = grouped.get(row.path);
    if (group) group.push(row);
    else grouped.set(row.path,[row]);
  }
  const conflicts = [];
  const unique = [];
  for (const group of grouped.values()) {
    const first = group[0];
    if (!first) continue;
    if (group.some(p => p.trip !== first.trip)) return null;
    const evidence = new Set(group.map(({alias,...data}) => JSON.stringify(data)));
    if (evidence.size > 1) conflicts.push(Object.freeze({
      kind:'conflicting_evidence' as const, aliases:Object.freeze(group.map(p => p.alias))
    }));
    // D07 uses the later known value. Preserve the complete representative, never mix fields.
    unique.push(group.reduce((a,b) =>
      b.gate && (!a.gate || compareInstants(b.gate,a.gate) > 0) ? b : a));
  }
  return {unique,conflicts:Object.freeze(conflicts)};
}

function choose(paths: Path[]) {
  const known = paths.filter(timed);
  const first = known[0];
  if (!first) return [];
  const soonest = known.reduce((a,b) => compareInstants(a.gate,b.gate) <= 0 ? a : b);
  const atGate = known.filter(p => compareInstants(p.gate,soonest.gate) === 0);
  const changes = atGate.reduce((n,p) => Math.min(n,p.changes),soonest.changes);
  const tied = atGate.filter(p => p.changes === changes);
  const survivors = tied.filter(p => !tied.some(other => {
    const cheaper = strictlyCheaper(other.total,p.total);
    return cheaper.ok && cheaper.value;
  }));
  if (survivors.some(p => !p.leave)) return survivors;
  return survivors.filter(p => !survivors.some(other =>
    other.leave && p.leave && compareInstants(other.leave,p.leave) > 0));
}

// Input is a JSON projection of feasible paths. Return aliases to retain labels on the original options.
export function rankPaths(raw: unknown) {
  if (!list(raw)) return fail('invalid_path');
  const paths: Path[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const path = parsePath(item);
    if (!path || seen.has(path.alias)) return fail('invalid_path');
    paths.push(path);
    seen.add(path.alias);
  }
  paths.sort((a,b) => a.alias < b.alias ? -1 : a.alias > b.alias ? 1 : 0);
  const collapsed = collapse(paths);
  if (!collapsed) return fail('invalid_path');
  const {unique,conflicts} = collapsed;
  unique.sort((a,b) => a.alias < b.alias ? -1 : a.alias > b.alias ? 1 : 0);
  const earliest = unique.reduce<Path|null>((best,p) =>
    !best || compareInstants(p.departure,best.departure) < 0 ? p : best,null);
  const winners = choose(unique), primary = winners[0];
  const backups = primary ? choose(unique.filter(p => p.trip !== primary.trip)) : [];
  return ok(Object.freeze({
    earliest:earliest?.alias ?? null,primary:primary?.alias ?? null,backup:backups[0]?.alias ?? null,
    substantiveTie:winners.length > 1,ties:Object.freeze(winners.map(p => p.alias)),
    backupTie:backups.length > 1,backupTies:Object.freeze(backups.map(p => p.alias)),conflicts
  }));
}

import { reading } from './readings.ts';
import { fail, ok } from './result.ts';
import { isSample } from './sample.ts';
import type { Sample } from './sample.ts';
import { minus } from './seconds.ts';
import { align, compareInstants, parseEdit } from './time.ts';
import { member } from './wire.ts';

export function resolveArrival(sample: Sample, scenario: unknown = null, sources: unknown = 'both') {
  if (!isSample(sample)) return fail('invalid_sample');
  if (!member(['both','listing','timetable','none'],sources)) return fail('arrival_sources');
  const bus = sample.intercity;
  const listing = sources === 'listing' || sources === 'both'
    ? reading(bus.listing,'sample:listing_8207','scheduled',bus.observedAt) : null;
  const timetable = sources === 'timetable' || sources === 'both'
    ? reading(bus.timetable,'sample:static_8207','scheduled') : null;
  let planning = listing ?? timetable;
  let mode: 'comparison'|'single_source'|'unresolved'|'scenario' = planning ? 'single_source' : 'unresolved';
  let disagreement = null;
  if (listing && timetable) {
    const [earlier,later] = compareInstants(listing.value,timetable.value) <= 0
      ? [listing,timetable] : [timetable,listing];
    const axis = align(earlier.value,later.value);
    const delta = minus(axis.right,axis.left);
    if (!delta.ok) return delta;
    disagreement = Object.freeze({earlier,later,difference:reading(delta.value,'policy:comparison')});
    planning = later;
    mode = 'comparison';
  }
  if (scenario !== null) {
    const edit = parseEdit(sample.dropDay,scenario);
    if (!edit.ok) return edit;
    planning = reading(edit.value,'scenario:edit');
    mode = 'scenario';
  }
  return ok(Object.freeze({mode,listing,timetable,disagreement,planning}));
}

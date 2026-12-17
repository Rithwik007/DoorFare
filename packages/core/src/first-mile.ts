import { reading } from './readings.ts';
import { fail, ok } from './result.ts';
import { isSample } from './sample.ts';
import type { Sample } from './sample.ts';
import { compareSeconds, minus, plus, roundWalk } from './seconds.ts';
import { addSeconds, parseEdit, subtractSeconds } from './time.ts';

export function firstMile(sample: Sample, start: unknown = '16:00:00') {
  if (!isSample(sample)) return fail('invalid_sample');
  const {metro,walks,entry} = sample;
  const attempt = parseEdit(sample.day,start);
  if (!attempt.ok) return attempt;
  const street = roundWalk(walks.start), post = roundWalk(walks.metro);
  if (!street.ok || !post.ok) return fail('sample_walk');
  const latest = subtractSeconds(metro.departure,plus(street.value,entry));
  if (!latest.ok) return latest;
  const delta = minus(latest.value.seconds,attempt.value.seconds);
  const source = metro.identity.reference;
  return ok(Object.freeze({
    leaveBy:reading(latest.value,'policy:feeder'),streetWalk:reading(street.value,'sample:walk_start'),
    entry:reading(entry,source),metroDeparture:reading(metro.departure,source,'scheduled'),
    metroArrival:reading(metro.arrival,source,'scheduled'),postWalk:reading(post.value,'sample:walk_metro'),
    terminal:reading(addSeconds(metro.arrival,post.value),'sample:walk_metro'),
    slack:delta.ok ? reading(delta.value,'policy:feeder') : null,
    zeroSlack:compareSeconds(latest.value.seconds,attempt.value.seconds) === 0,
    missedFeeder:!delta.ok,reportingCutoff:'unknown' as const
  }));
}

import * as core from '../src/index.ts';
import { must } from './assertions.ts';
import { bus, journeyId, walk } from './legs.ts';

export const booked = { state:'user_says_booked', source:'policy:synthetic_booking', observedAt:null };
export function create(legs: unknown[] = [bus(), walk()], requestId = 'request:synthetic_start') {
  return { op:'create', journeyId, requestId, expectedRevision:0, legs };
}

export function replace(revision = 1, requestId = 'request:synthetic_edit', replacement:unknown = walk(), legId = walk().id) {
  return { op:'replaceLeg', journeyId, requestId, expectedRevision:revision, legId, replacement };
}

export function lock(revision = 1, requestId = 'request:synthetic_lock', legId = bus().id) {
  return { op:'lockLeg', journeyId, requestId, expectedRevision:revision, legId, reservation:{...booked} };
}

export function send(session: core.Session, command:unknown) {
  return must(core.applyCommand(session,command));
}

export function started(legs?:unknown[]) {
  const result = send(core.newSession(),create(legs));
  if (result.response.outcome !== 'applied') throw Error(result.response.reason);
  return result.session;
}

import { parseJourneyId } from './keys.ts';
import type { JourneyId } from './keys.ts';
import { parseLeg } from './leg.ts';
import type { Leg, LegError } from './leg.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { plans } from './states.ts';
import type { Plan } from './states.ts';
import { compareInstants } from './time.ts';
import { sumComponents } from './totals.ts';
import type { Total } from './totals.ts';
import { list, member, natural, record } from './wire.ts';

export type JourneyError = LegError | 'journey_shape' | 'journey_revision' | 'journey_legs'
  | 'plan_state' | 'duplicate_leg' | 'disconnected' | 'journey_order';

// Private brand prevents a caller from dropping a cost on an object passed to journeyTotal.
const authority = Symbol();
class CheckedJourney {
  #checked: boolean;
  readonly id: JourneyId;
  readonly revision: number;
  readonly plan: Plan;
  readonly legs: readonly Leg[];

  constructor(token: symbol, id: JourneyId, revision: number, plan: Plan, legs: readonly Leg[]) {
    this.#checked = token === authority;
    this.id = id;
    this.revision = revision;
    this.plan = plan;
    this.legs = Object.freeze([...legs]);
    Object.freeze(this);
  }

  static valid(x: unknown): x is CheckedJourney {
    return typeof x === 'object' && x !== null && #checked in x && x.#checked;
  }
}
Object.freeze(CheckedJourney);
export type Journey = CheckedJourney;

// Internal use only. The parser and command processor supply validated immutable legs.
export function assemble(id: JourneyId, revision: number, plan: Plan, legs: readonly Leg[]): Result<Journey, JourneyError> {
  if (!natural(revision) || revision === 0) return fail('journey_revision');
  if (!legs.length) return fail('journey_legs');
  const ids = new Set<string>();
  let previous: Leg | undefined;
  for (const leg of legs) {
    if (ids.has(leg.id)) return fail('duplicate_leg');
    ids.add(leg.id);
    if (previous && previous.to !== leg.from) return fail('disconnected');
    if (previous?.arrival && leg.departure && compareInstants(previous.arrival.value, leg.departure.value) > 0)
      return fail('journey_order');
    previous = leg;
  }
  return ok(new CheckedJourney(authority, id, revision, plan, legs));
}

export function parseJourney(input: unknown): Result<Journey, JourneyError> {
  if (!record(input) || !hasFields(input, 'id','revision','plan','legs')) return fail('journey_shape');
  const id = parseJourneyId(input.id);
  if (!id.ok) return id;
  if (!natural(input.revision) || !input.revision) return fail('journey_revision');
  if (!member(plans, input.plan)) return fail('plan_state');
  if (!list(input.legs)) return fail('journey_legs');
  const legs: Leg[] = [];
  for (const raw of input.legs) {
    const leg = parseLeg(raw);
    if (!leg.ok) return leg;
    legs.push(leg.value);
  }
  return assemble(id.value, input.revision, input.plan, legs);
}

export function journeyTotal(journey: Journey): Result<Total, JourneyError> {
  if (!CheckedJourney.valid(journey)) return fail('journey_shape');
  return sumComponents(journey.legs.flatMap(leg => leg.cost === null ? [] : [leg.cost]));
}

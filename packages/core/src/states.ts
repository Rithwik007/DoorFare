import { key } from './keys.ts';
import type { IdError } from './keys.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { parseObservation } from './time.ts';
import type { Observation } from './time.ts';
import { member, record } from './wire.ts';

export const plans = Object.freeze(['draft','saved','active','completed','ended'] as const);
export const progressStates = Object.freeze(['upcoming','approaching','onboard','alighted','skipped'] as const);
export const trackingStates = Object.freeze(['feed_matched','inferred','phone_location','timetable_only','unavailable'] as const);
const reservations = Object.freeze([
  'unknown','walk_up_intended','user_says_booked','ticket_imported','provider_verified','cancelled'
] as const);

export type Plan = typeof plans[number];
export type Progress = typeof progressStates[number];
export type Tracking = typeof trackingStates[number];
export type ReservationState = typeof reservations[number];
export type Reservation = Readonly<{ state: Exclude<ReservationState,'provider_verified'>;
  source: string; observedAt: Observation | null }>;
export type ReservationError = IdError | 'reservation_shape' | 'reservation_state'
  | 'provider_verification_deferred' | 'observation_shape' | 'epoch_integer';

export const defaults = Object.freeze({
  plan: 'draft', progress: 'upcoming', tracking: 'timetable_only',
  reservation: Object.freeze({ state: 'unknown', source: 'policy:unspecified', observedAt: null })
});

// Recognise the syntax of a deferred request without accepting that state on a leg.
export type LockRequest = Readonly<{ state: ReservationState; source: string; observedAt: Observation | null }>;
export function readReservation(input: unknown): Result<LockRequest, ReservationError> {
  if (!record(input) || !hasFields(input, 'state','source','observedAt')) return fail('reservation_shape');
  const { state } = input;
  if (!member(reservations, state)) return fail('reservation_state');
  const ref = key(input.source, 'policy', 'sample');
  if (!ref.ok) return ref;
  const observed = input.observedAt === null ? ok(null) : parseObservation(input.observedAt);
  if (!observed.ok) return observed;
  return ok(Object.freeze({ state, source: ref.value, observedAt: observed.value }));
}

export function parseReservation(input: unknown): Result<Reservation, ReservationError> {
  const parsed = readReservation(input);
  if (!parsed.ok) return parsed;
  const { state, source, observedAt } = parsed.value;
  if (state === 'provider_verified') return fail('provider_verification_deferred');
  return ok(Object.freeze({ state, source, observedAt }));
}

import { parseLabelled } from './evidence.ts';
import type { EvidenceError, Labelled } from './evidence.ts';
import { parseIdentity } from './identity.ts';
import type { Identity, IdentityError } from './identity.ts';
import { key, parseLegId, parsePlaceKey } from './keys.ts';
import type { LegId, PlaceKey } from './keys.ts';
import { capture, parseSnapshot } from './lock.ts';
import type { Lock, LockError } from './lock.ts';
import { parseComponent } from './money.ts';
import type { Component, MoneyError } from './money.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { parseReservation, progressStates, trackingStates } from './states.ts';
import type { Progress, Reservation, ReservationError, Tracking } from './states.ts';
import { compareInstants, parseService } from './time.ts';
import type { ServiceInstant, TimeError } from './time.ts';
import { member, record } from './wire.ts';

const modes = Object.freeze(['walk','metro','local_bus','intercity_bus','personal_lift'] as const);
export type Mode = typeof modes[number];
type Timing = Labelled<ServiceInstant> | null;
export type Leg = Readonly<{
  id: LegId; mode: Mode; provider: string; seller?: string | null; from: PlaceKey; to: PlaceKey;
  departure: Timing; arrival: Timing; identity: Identity | null; cost: Component | null;
  reservation: Reservation; progress: Progress; tracking: Tracking; lock: Lock | null;
}>;
export type LegError = TimeError | EvidenceError | IdentityError | MoneyError | ReservationError
  | 'leg_shape' | 'mode' | 'progress_state' | 'tracking_state' | 'cost_required' | 'leg_order'
  | 'identity_required' | 'identity_forbidden' | 'identity_operator' | 'identity_day'
  | 'identity_endpoints' | 'scenario_time_forbidden' | 'scenario_cost_forbidden' | LockError;

function readIdentity(raw: unknown, transit: boolean): Result<Identity | null, LegError> {
  if (!transit) return raw === null ? ok(null) : fail('identity_forbidden');
  return raw === null ? fail('identity_required') : parseIdentity(raw);
}

function readTime(raw: unknown) {
  return raw === null ? ok(null) : parseLabelled(raw, parseService);
}

export function parseLeg(input: unknown): Result<Leg, LegError> {
  if (!record(input)) return fail('leg_shape');
  const hasSeller = Object.hasOwn(input, 'seller');
  if (!Object.hasOwn(input, 'cost') && input.mode !== 'walk' && member(modes, input.mode))
    return fail('cost_required');
  if (!hasFields(input, 'id','mode','provider','from','to','departure','arrival','identity',
    'cost','lock','reservation','progress','tracking', ...hasSeller ? ['seller'] : [])) return fail('leg_shape');
  const { mode, progress, tracking } = input;
  if (!member(modes, mode)) return fail('mode');
  if (!member(progressStates, progress)) return fail('progress_state');
  if (!member(trackingStates, tracking)) return fail('tracking_state');
  const id = parseLegId(input.id);
  if (!id.ok) return id;
  const from = parsePlaceKey(input.from);
  if (!from.ok) return from;
  const to = parsePlaceKey(input.to);
  if (!to.ok) return to;
  const transit = mode !== 'walk' && mode !== 'personal_lift';
  const provider = key(input.provider, transit ? 'operator' : 'label');
  if (!provider.ok) return provider;
  const seller = !hasSeller || input.seller === null ? ok(null) : key(input.seller, 'seller');
  if (!seller.ok) return seller;
  const service = readIdentity(input.identity, transit);
  if (!service.ok) return service;
  const identity = service.value;
  const departure = readTime(input.departure);
  if (!departure.ok) return departure;
  const arrival = readTime(input.arrival);
  if (!arrival.ok) return arrival;
  if (departure.value?.evidence.source === 'scenario:edit' || arrival.value?.evidence.source === 'scenario:edit')
    return fail('scenario_time_forbidden');
  const start = departure.value?.value, end = arrival.value?.value;
  if (identity?.kind === 'verified') {
    if (identity.operator !== provider.value) return fail('identity_operator');
    if (identity.stops[identity.board] !== from.value || identity.stops[identity.alight] !== to.value)
      return fail('identity_endpoints');
    if ((start && start.day !== identity.day) || (end && end.day !== identity.day)) return fail('identity_day');
  }
  if (start && end && compareInstants(start, end) > 0) return fail('leg_order');
  if (input.cost === null && mode !== 'walk') return fail('cost_required');
  const cost = input.cost === null ? ok(null) : parseComponent(input.cost);
  if (!cost.ok) return cost;
  if (cost.value?.source === 'scenario:edit') return fail('scenario_cost_forbidden');
  const reservation = parseReservation(input.reservation);
  if (!reservation.ok) return reservation;
  const fields = {
    id: id.value, mode, provider: provider.value, ...(hasSeller ? { seller: seller.value } : {}),
    from: from.value, to: to.value, departure: departure.value, arrival: arrival.value,
    identity, cost: cost.value, reservation: reservation.value, progress, tracking
  };
  const lock = parseSnapshot(input.lock, fields);
  return lock.ok ? ok(Object.freeze({ ...fields, lock: lock.value })) : lock;
}

// Internal action for an explicit lock command. Only the session can commit it.
export function lockLeg(raw: unknown, request: unknown): Result<Leg, LegError> {
  const leg = parseLeg(raw);
  if (!leg.ok) return leg;
  if (leg.value.lock) return fail('already_locked');
  const reservation = parseReservation(request);
  if (!reservation.ok) return reservation;
  const changed = { ...leg.value, reservation: reservation.value };
  const lock = capture(changed);
  return lock.ok ? ok(Object.freeze({ ...changed, lock: lock.value })) : lock;
}

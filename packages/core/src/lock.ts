import { parseVerified } from './identity.ts';
import type { Verified, IdentityError } from './identity.ts';
import type { PlaceKey } from './keys.ts';
import type { Leg } from './leg.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { parseService } from './time.ts';
import type { ServiceInstant, TimeError } from './time.ts';
import { record } from './wire.ts';

export type Lock = Readonly<{
  identity: Verified | string; departure: ServiceInstant; provider: string; from: PlaceKey; to: PlaceKey;
}>;
export type LockError = IdentityError | TimeError | 'lock_required' | 'lock_shape' | 'lock_mismatch'
  | 'lock_state' | 'lock_source' | 'lock_transit' | 'lock_departure' | 'already_locked';
type Fields = Omit<Leg, 'lock'>;

function booked(leg: Fields): boolean {
  const { state } = leg.reservation;
  return state === 'user_says_booked' || state === 'ticket_imported';
}

export function capture(leg: Fields): Result<Lock, LockError> {
  if (!booked(leg)) return fail('lock_state');
  if (leg.reservation.source === 'policy:unspecified') return fail('lock_source');
  if (!leg.identity) return fail('lock_transit');
  if (!leg.departure) return fail('lock_departure');
  return ok(Object.freeze({
    identity: leg.identity.kind === 'verified' ? leg.identity : leg.identity.reference,
    departure: leg.departure.value, provider: leg.provider, from: leg.from, to: leg.to
  }));
}

// A snapshot is independent evidence of the original commitment. Validate every
// field against the leg and keep only the reconstructed, immutable version.
export function parseSnapshot(raw: unknown, leg: Fields): Result<Lock | null, LockError> {
  if (raw === null) return booked(leg) ? fail('lock_required') : ok(null);
  if (!record(raw) || !hasFields(raw, 'identity','departure','provider','from','to')) return fail('lock_shape');
  const expected = capture(leg);
  if (!expected.ok) return expected;
  const lock = expected.value;
  const departure = parseService(raw.departure);
  if (!departure.ok) return departure;
  if (raw.from !== lock.from || raw.to !== lock.to || raw.provider !== lock.provider ||
      departure.value.day !== lock.departure.day ||
      departure.value.seconds.toJSON() !== lock.departure.seconds.toJSON()) return fail('lock_mismatch');
  if (typeof lock.identity === 'string') {
    if (raw.identity !== lock.identity) return fail('lock_mismatch');
  } else {
    const service = parseVerified(raw.identity);
    if (!service.ok) return service;
    if (JSON.stringify(service.value) !== JSON.stringify(lock.identity)) return fail('lock_mismatch');
  }
  return expected;
}

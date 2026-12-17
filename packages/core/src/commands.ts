import { parseLeg } from './leg.ts';
import type { Leg } from './leg.ts';
import type { JourneyError } from './journey.ts';
import { parseLegId, parseRequestId } from './keys.ts';
import type { LegId, RequestId } from './keys.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { parseReservation } from './states.ts';
import type { Reservation } from './states.ts';
import { list, natural, record } from './wire.ts';

export type Replacement = Readonly<{ legId: LegId; replacement: Leg }>;
type Operation =
  | { op: 'create'; legs: readonly Leg[] }
  | { op: 'replaceLeg' } & Replacement
  | { op: 'lockLeg'; legId: LegId; reservation: Reservation };
export type Payload = Readonly<Operation & { expectedRevision: number }>;
type Command = Readonly<{ requestId: RequestId; payload: Payload }>;
export type CommandError = JourneyError | 'command_shape' | 'operation' | 'expected_revision'
  | 'request_id_conflict' | 'revision_conflict' | 'fresh_leg_required' | 'leg_not_found'
  | 'replacement_id' | 'locked_leg' | 'invalid_session' | 'preview_shape';

export function replacementOf(input: Record<string,unknown>): Result<Replacement, CommandError> {
  const id = parseLegId(input.legId);
  if (!id.ok) return id;
  const next = parseLeg(input.replacement);
  if (!next.ok) return next;
  return ok(Object.freeze({ legId: id.value, replacement: next.value }));
}

// The session has already resolved the journey ID. Build a canonical payload
// exclusively from validated, copied fields in fixed order, preserving arrays.
export function readCommand(input: unknown): Result<Command, CommandError> {
  if (!record(input)) return fail('command_shape');
  const id = parseRequestId(input.requestId);
  if (!id.ok) return id;
  const { op, expectedRevision } = input;
  if (!natural(expectedRevision)) return fail('expected_revision');
  const fields = ['journeyId','requestId','expectedRevision','op'];
  function command(payload: Payload) {
    return ok(Object.freeze({ requestId: request, payload: Object.freeze(payload) }));
  }
  const request = id.value;
  switch (op) {
    case 'create': {
      if (!hasFields(input, ...fields, 'legs')) return fail('command_shape');
      if (!list(input.legs)) return fail('journey_legs');
      const legs: Leg[] = [];
      for (const raw of input.legs) {
        const leg = parseLeg(raw);
        if (!leg.ok) return leg;
        legs.push(leg.value);
      }
      return command({ op, expectedRevision, legs: Object.freeze(legs) });
    }
    case 'replaceLeg': {
      if (!hasFields(input, ...fields, 'legId','replacement')) return fail('command_shape');
      const change = replacementOf(input);
      return change.ok ? command({ op, expectedRevision, ...change.value }) : change;
    }
    case 'lockLeg': {
      if (!hasFields(input, ...fields, 'legId','reservation')) return fail('command_shape');
      const leg = parseLegId(input.legId);
      if (!leg.ok) return leg;
      const reservation = parseReservation(input.reservation);
      if (!reservation.ok) return reservation;
      return command({ op, expectedRevision, legId: leg.value, reservation: reservation.value });
    }
    default: return fail('operation');
  }
}

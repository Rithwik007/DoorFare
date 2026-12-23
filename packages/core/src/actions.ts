import type { CommandError, Payload, Replacement } from './commands.ts';
import { assemble, journeyTotal } from './journey.ts';
import type { Journey } from './journey.ts';
import type { JourneyId } from './keys.ts';
import { lockLeg } from './leg.ts';
import type { Leg } from './leg.ts';
import { fail, ok } from './result.ts';
import type { Result } from './result.ts';
import { defaults } from './states.ts';

function fresh(leg: Leg): boolean {
  return leg.lock === null && leg.reservation.state === 'unknown'
    && leg.progress === defaults.progress && leg.tracking === defaults.tracking;
}

// Reject overflow before a preview or a commit can advertise a journey.
function checked(result: Result<Journey, CommandError>): Result<Journey, CommandError> {
  if (!result.ok) return result;
  const total = journeyTotal(result.value);
  return total.ok ? result : total;
}

function substitute(current: Journey, old: Leg, next: Leg, revision: number) {
  const legs = current.legs.map(item => item === old ? next : item);
  return checked(assemble(current.id, revision, current.plan, legs));
}

// Preview and acceptance go through the same replacement gate.
export function replace(current: Journey, change: Replacement, revision: number) {
  const old = current.legs.find(item => item.id === change.legId);
  if (!old) return fail('leg_not_found');
  if (old.lock !== null) return fail('locked_leg');
  const next = change.replacement;
  if (next.id !== old.id) return fail('replacement_id');
  if (!fresh(next) || JSON.stringify(next.reservation) !== JSON.stringify(old.reservation))
    return fail('fresh_leg_required');
  const proposed = substitute(current, old, next, revision);
  return proposed.ok ? ok(Object.freeze({ old, proposed: proposed.value })) : proposed;
}

// Decision 0014: check every member against the current journey, substitute them all, then
// validate the resulting journey once (order, totals). An intermediate state never counts: moving
// the local bus later is only valid together with the walk before it. Any failing member,
// including a locked one, rejects the whole set. The result is one journey at one new revision.
export function replaceAll(current: Journey, changes: readonly Replacement[], revision: number):
  Result<Readonly<{ proposed: Journey; olds: readonly Leg[] }>, CommandError> {
  const olds: Leg[] = [];
  for (const change of changes) {
    const old = current.legs.find(item => item.id === change.legId);
    if (!old) return fail('leg_not_found');
    if (old.lock !== null) return fail('locked_leg');
    const next = change.replacement;
    if (next.id !== old.id) return fail('replacement_id');
    if (!fresh(next) || JSON.stringify(next.reservation) !== JSON.stringify(old.reservation)) return fail('fresh_leg_required');
    olds.push(old);
  }
  const legs = current.legs.map(item => changes.find(c => c.legId === item.id)?.replacement ?? item);
  const proposed = checked(assemble(current.id, revision, current.plan, legs));
  return proposed.ok ? ok(Object.freeze({ proposed: proposed.value, olds: Object.freeze(olds) })) : proposed;
}

export function execute(id: JourneyId, current: Journey | null, payload: Payload): Result<Journey, CommandError> {
  // D12 row 4 also covers create on an existing journey and edits before create.
  if (payload.expectedRevision !== (current?.revision ?? 0)) return fail('revision_conflict');
  if (payload.op === 'create') {
    if (current) return fail('revision_conflict');
    if (!payload.legs.every(fresh)) return fail('fresh_leg_required');
    return checked(assemble(id, 1, defaults.plan, payload.legs));
  }
  if (!current) return fail('revision_conflict');

  // Row 5 checks action-specific invariants before producing the next revision.
  const nextRevision = current.revision + 1;
  if (payload.op === 'replaceLeg') {
    const changed = replace(current, payload, nextRevision);
    return changed.ok ? ok(changed.value.proposed) : changed;
  }
  if (payload.op === 'replaceLegs') {
    const changed = replaceAll(current, payload.replacements, nextRevision);
    return changed.ok ? ok(changed.value.proposed) : changed;
  }
  // Activation changes the plan state only: same legs, same locks, one new revision.
  if (payload.op === 'activate') {
    if (current.plan !== 'draft') return fail('plan_state');
    return checked(assemble(current.id, nextRevision, 'active', current.legs));
  }
  const old = current.legs.find(item => item.id === payload.legId);
  if (!old) return fail('leg_not_found');
  const locked = lockLeg(JSON.parse(JSON.stringify(old)), payload.reservation);
  return locked.ok ? substitute(current, old, locked.value, nextRevision) : locked;
}

import { execute, replace, replaceAll } from './actions.ts';
import { readCommand, replacementOf, replacementsOf } from './commands.ts';
import type { CommandError } from './commands.ts';
import { journeyTotal } from './journey.ts';
import type { Journey } from './journey.ts';
import { parseJourneyId } from './keys.ts';
import type { JourneyId, RequestId } from './keys.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';
import { record } from './wire.ts';

type Outcome = Readonly<
  | { outcome: 'applied'; reason: 'applied' }
  | { outcome: 'rejected'; reason: CommandError }
>;
type Receipt = Readonly<{
  journeyId: JourneyId; requestId: RequestId; canonical: string;
  outcome: Outcome; resultRevision: number;
}>;
export type Response = Outcome & Readonly<{
  replay: boolean; resultRevision: number | null; currentRevision: number | null; currentJourney: Journey | null;
}>;
type Transition = Readonly<{ session: Session; response: Response }>;

// A session can only descend from an earlier genuine session or start empty.
// No JSON hydration or caller-supplied initial journeys and receipts.
const authority = Symbol();
class LocalSession {
  #genuine: boolean;
  readonly journeys: readonly Journey[];
  readonly receipts: readonly Receipt[];

  constructor(token: symbol, journeys: readonly Journey[], receipts: readonly Receipt[]) {
    this.#genuine = token === authority;
    this.journeys = Object.freeze(journeys);
    this.receipts = Object.freeze(receipts);
    Object.freeze(this);
  }

  static valid(x: unknown): x is LocalSession {
    return typeof x === 'object' && x !== null && #genuine in x && x.#genuine;
  }
}
Object.freeze(LocalSession);
export type Session = LocalSession;

export function newSession(): Session {
  return new LocalSession(authority, [], []);
}

function reject(reason: CommandError): Outcome {
  return Object.freeze({ outcome: 'rejected', reason });
}

function result(session: Session, currentJourney: Journey | null, outcome: Outcome,
  currentRevision: number | null, resultRevision = currentRevision, replay = false): Result<Transition, never> {
  const response = Object.freeze({ ...outcome, replay, resultRevision, currentRevision, currentJourney });
  return ok(Object.freeze({ session, response }));
}

export function applyCommand(session: Session, input: unknown): Result<Transition, 'invalid_session'> {
  if (!LocalSession.valid(session)) return fail('invalid_session');
  // 1. Identify the journey even if another field is invalid. Do not run getters.
  const rawId: unknown = typeof input === 'object' && input !== null
    ? Object.getOwnPropertyDescriptor(input, 'journeyId')?.value : undefined;
  const id = parseJourneyId(rawId);
  if (!id.ok) return result(session, null, reject(id.error), null);
  const journeyId = id.value;
  const current = session.journeys.find(j => j.id === journeyId) ?? null;
  const revision = current?.revision ?? 0;
  const command = readCommand(input);
  if (!command.ok) return result(session, current, reject(command.error), revision);

  // 2 and 3. Compare the validated payload BEFORE looking at its base revision.
  const { requestId, payload } = command.value;
  const canonical = JSON.stringify(payload);
  const prior = session.receipts.find(r => r.journeyId === journeyId && r.requestId === requestId);
  if (prior) {
    if (prior.canonical === canonical)
      return result(session, current, prior.outcome, revision, prior.resultRevision, true);
    return result(session, current, reject('request_id_conflict'), revision);
  }

  // 4 through 6. Both valid rejections and successful actions receive one receipt.
  const next = execute(journeyId, current, payload);
  const journey = next.ok ? next.value : current;
  const resultRevision = journey?.revision ?? 0;
  const outcome: Outcome = next.ok ? Object.freeze({ outcome: 'applied', reason: 'applied' }) : reject(next.error);
  const receipt = Object.freeze({ journeyId, requestId, canonical, outcome, resultRevision });
  const journeys = !next.ok ? session.journeys : current
    ? session.journeys.map(j => j === current ? next.value : j)
    : [...session.journeys, next.value];
  const updated = new LocalSession(authority, journeys, [...session.receipts, receipt]);
  return result(updated, journey, outcome, resultRevision);
}

export function preview(session: Session, input: unknown) {
  if (!LocalSession.valid(session)) return fail('invalid_session');
  if (!record(input) || !hasFields(input,'journeyId','legId','replacement')) return fail('preview_shape');
  const id = parseJourneyId(input.journeyId);
  if (!id.ok) return id;
  const change = replacementOf(input);
  if (!change.ok) return change;
  const current = session.journeys.find(j => j.id === id.value);
  if (!current) return fail('revision_conflict');
  const { legId, replacement } = change.value;
  const changed = replace(current, change.value, current.revision);
  if (!changed.ok) {
    if (changed.error === 'locked_leg') return Object.freeze({ ...fail('locked_leg'), legId, lockedAffected: true });
    return changed;
  }
  const { old, proposed } = changed.value;
  const before = journeyTotal(current);
  if (!before.ok) return before;
  const after = journeyTotal(proposed);
  if (!after.ok) return after;
  const difference = Object.freeze({
    legId, lockedAffected: false, before: before.value, after: after.value,
    departure: Object.freeze({ before: old.departure, after: replacement.departure }),
    arrival: Object.freeze({ before: old.arrival, after: replacement.arrival })
  });
  return ok(Object.freeze({ baseRevision: current.revision, proposed, difference }));
}

// Decision 0014: preview a whole replacement set with zero writes. A locked member blocks the
// set and is named, exactly as acceptance would reject it.
export function previewReplacements(session: Session, input: unknown) {
  if (!LocalSession.valid(session)) return fail('invalid_session');
  if (!record(input) || !hasFields(input,'journeyId','replacements')) return fail('preview_shape');
  const id = parseJourneyId(input.journeyId);
  if (!id.ok) return id;
  const set = replacementsOf(input.replacements);
  if (!set.ok) return set;
  const current = session.journeys.find(j => j.id === id.value);
  if (!current) return fail('revision_conflict');
  const lockedMember = set.value.find(c => current.legs.find(l => l.id === c.legId)?.lock);
  if (lockedMember) return Object.freeze({ ...fail('locked_leg'), legId: lockedMember.legId, lockedAffected: true });
  const changed = replaceAll(current, set.value, current.revision);
  if (!changed.ok) return changed;
  const before = journeyTotal(current);
  if (!before.ok) return before;
  const after = journeyTotal(changed.value.proposed);
  if (!after.ok) return after;
  const changes = Object.freeze(set.value.map((c, i) => Object.freeze({
    legId: c.legId,
    departure: Object.freeze({ before: changed.value.olds[i]?.departure?.value ?? null, after: c.replacement.departure?.value ?? null }),
    arrival: Object.freeze({ before: changed.value.olds[i]?.arrival?.value ?? null, after: c.replacement.arrival?.value ?? null })
  })));
  return ok(Object.freeze({ baseRevision: current.revision, proposed: changed.value.proposed, lockedAffected: false,
    changes, before: before.value, after: after.value }));
}

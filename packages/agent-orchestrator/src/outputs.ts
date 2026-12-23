import { z } from 'zod';
import { evidenceReasons } from '@doorfare/reality-checker';
import { coreSets } from './core-sets.ts';
import {
  digits, draftHandle, instant, journeyId, legId, lockFields, observation, planHandle, sets, whole, writeFields
} from './inputs.ts';

const strict = z.strictObject;
const key = z.string().regex(/^[a-z_]+:[a-z][a-z0-9_-]{0,63}$/);
const route = z.string().regex(/^[A-Z0-9-]+(?: [A-Z0-9-]+)*$/);
const signed = z.string().regex(/^(0|-?[1-9][0-9]*)$/);
const basis = z.enum(coreSets.Basis);
const totalBasis = z.union([basis,z.literal('indicative-mixed')]);
const source = z.string().regex(/^[a-zA-Z ]+$/).nullable();
const evidence = strict({basis,source:key,observedAt:observation});
const labelled = strict({value:instant,evidence});
const reading = labelled.extend({age:z.null()});
const duration = strict({value:digits,evidence,age:z.null()});
const arrival = strict({
  mode:z.enum(['comparison','single_source','unresolved','scenario']),
  planning:reading.nullable(), listing:reading.nullable(), timetable:reading.nullable(),
  disagreement:strict({earlier:reading,later:reading,difference:duration}).nullable()
});
const amount = z.discriminatedUnion('kind',[
  strict({kind:z.literal('missing')}), strict({kind:z.literal('exact'),paise:whole}),
  strict({kind:z.literal('estimated'),low:whole,high:whole})
]);
const component = strict({name:z.enum(['Intercity','Metro','Onward']),basis,source:key,amount});
const fare = strict({
  status:z.enum(['complete','subtotal_with_unpriced','nothing_priced']),
  evidenceQuality:z.literal('indicative_only'), verifiedTotalPaise:z.null(),
  indicativeTotalPaise:whole.nullable(), estimatedRangePaise:strict({minimum:whole,maximum:whole}).nullable(),
  knownAmount:amount, basis:totalBasis, unpricedCount:whole, unpricedLegIds:z.array(legId),
  legs:z.array(strict({legId,reason:z.enum(evidenceReasons.ledger),observedAtEpochSeconds:z.int().nullable(),
    ageSeconds:digits.nullable(),source,basis:basis.nullable(),amount:amount.nullable(),
    classification:z.enum(['not_applicable','unpriced','indicative','estimated_range'])}))
});

const trip = strict({tripRef:key,route,departure:reading,gate:reading});
const candidate = strict({route,departure:reading,gate:reading}).nullable();
const plan = strict({
  planHandle, status:z.enum(coreSets.PlanResult), leaveBy:reading, arrival, ready:reading.nullable(),
  earliest:candidate, primary:candidate, backup:candidate, fare:fare.nullable()
});
const explained = <T extends z.ZodType>(facts:T) =>
  strict({code:sets.explanation,facts,text:z.string().min(1)});
const explain = strict({
  sources:explained(arrival),
  connection:explained(strict({
    arrival:reading.nullable(),ready:reading.nullable(),allowance:duration,
    missed:strict({tripRef:key,departure:reading,shortBy:duration}).nullable(),
    primary:trip.extend({slack:digits.nullable()}).nullable(),earliest:trip.nullable()
  })),
  backup:explained(strict({backup:trip.nullable()})).nullable(),
  comparison:explained(strict({before:reading,after:reading,from:trip,to:trip,difference:digits,
    earlier:z.boolean(),missed:z.boolean()})).nullable(),
  fare:explained(strict({kind:z.enum(['complete','subtotal','missing']),components:z.array(component),
    amount,basis:totalBasis})).nullable()
});

const time = strict({
  event:z.enum(['arrival','departure']),bound:instant.nullable(),reason:z.enum(evidenceReasons.time),
  disagreementSeconds:digits.nullable(),
  readings:z.array(instant.extend({source,basis,observedAtEpochSeconds:z.int().nullable(),
    ageSeconds:digits.nullable(),ageStatus:z.enum(['known','unknown','stale']),used:z.boolean()}))
});
const facts = z.union([
  strict({arrival:time,departure:time}),
  strict({usedArrival:instant.nullable(),usedDeparture:instant.nullable(),scenario:z.boolean(),
    slackSeconds:signed.nullable(),originalAllowanceSeconds:digits,allowanceSeconds:digits,
    deltaSeconds:digits,walkSeconds:digits,adjustment:z.enum(['applied','no_conditions']),
    basis,source,age:z.null()}),
  strict({lockedCount:whole,identityChanged:z.boolean().optional(),departureChanged:z.boolean().optional(),
    arrivalChanged:z.boolean().optional(),fareChanged:z.boolean().optional()}),
  strict({cutoff:instant.nullable(),ready:instant.nullable()}),
  strict({gate:instant.nullable(),deadline:instant,basis:basis.optional(),source:source.optional(),age:z.null().optional()}),
  strict({ledger:fare,capPaise:whole}), strict({changeCount:whole,maxChanges:whole}),
  strict({limitSeconds:digits,walkSeconds:digits.nullable(),basis:basis.optional(),source:source.optional(),age:z.null().optional()})
]);
const checkId = z.string().regex(/^[a-z_]+(\/leg:[a-z0-9_-]+(>leg:[a-z0-9_-]+)?)?$/);
const screening = strict({
  candidateId:z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),verdict:sets.verdict,score:whole.max(100),
  counts:strict({run:whole,passed:whole,failed:whole,unknown:whole}),
  checks:z.array(strict({id:checkId,constraint:sets.constraint,status:z.enum(['pass','fail','unknown']),
    severity:z.enum(['hard','required','advisory']),reason:sets.reason,legIds:z.array(legId),facts,advisory:z.boolean()})),
  blocking:z.array(checkId),missingEvidence:z.array(checkId),acknowledgedUnknowns:z.array(checkId)
});

const estimated = instant.extend({basis:z.literal('estimated'),source,age:z.null()});
const continuation = strict({optionId:z.int().positive(),route,
  departure:instant.extend({basis:z.literal('scheduled'),source,age:z.null()})});
const alternative = continuation.extend({gateArrival:estimated});
const alternatives = strict({code:sets.continuation,ready:estimated,allowanceSeconds:digits,
  slackSeconds:signed.nullable(),best:alternative.nullable(),alternatives:z.array(alternative)});
const series = strict({
  status:z.enum(['feasible','broken','missing_continuation']),allowanceSeconds:digits,slackSeconds:signed.nullable(),
  firstBreakSeconds:digits,firstTestedBreakSeconds:z.int().positive().nullable(),fragile:z.boolean(),
  results:z.array(strict({delaySeconds:z.int().positive(),slackSeconds:signed.nullable(),kind:sets.kind,
    code:sets.continuation,continuation:continuation.nullable(),gateArrival:estimated.nullable(),
    gateDelaySeconds:signed.nullable()}))
});
const matrix = z.array(strict({transferId:z.string().regex(/^leg:[a-z0-9_-]+>leg:[a-z0-9_-]+$/),
  original:series,adjusted:series.nullable()}));

// Only the recorded corridor can be drafted. Every transit identity here is explicitly incomplete.
const leg = strict({
  id:legId,mode:z.enum(coreSets.Mode),provider:key,seller:key.nullable().optional(),from:key,to:key,
  departure:labelled.nullable(),arrival:labelled.nullable(),cost:component.nullable(),
  identity:strict({kind:z.literal('incomplete'),reference:key,absent:z.array(z.string().regex(/^[a-z]+$/))}).nullable(),
  reservation:strict({state:z.enum(coreSets.ReservationState),source:key,observedAt:observation}),
  lock:strict({identity:key,departure:instant,provider:key,from:key,to:key}).nullable(),
  progress:z.enum(coreSets.Progress),tracking:z.enum(coreSets.Tracking)
});
const itinerary = strict({
  revision:whole,lockedLegIds:z.array(legId),fare:fare.nullable(),
  journey:strict({id:journeyId,revision:whole,plan:z.enum(coreSets.Plan),legs:z.array(leg)}).nullable()
});
const preview = strict({changedLegIds:z.array(legId),lockedBefore:z.array(legId),lockedAfter:z.array(legId),screening});
const draft = {draftHandle,baseRevision:whole,preview};
export const outputSchemas = Object.freeze({
  planJourney:plan, explain, checkFeasibility:screening, simulateDelays:matrix,
  listAlternatives:alternatives, readItinerary:itinerary,
  createJourney:strict({...draft,command:strict({...writeFields,op:z.literal('create'),journeyId,legs:z.array(leg)})}),
  lockLeg:strict({...draft,command:strict({...writeFields,op:z.literal('lockLeg'),journeyId,...lockFields})})
});

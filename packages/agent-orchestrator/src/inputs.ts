import { z } from 'zod';
import {
  constraintNames, continuationCodes, delayKinds, feasibilityReasons, feasibilityVerdicts
} from '@doorfare/reality-checker';
import { coreSets } from './core-sets.ts';

export function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export const sets = Object.freeze({
  explanation: z.enum(coreSets.ReasonCode), constraint: z.enum(constraintNames),
  reason: z.enum(feasibilityReasons), verdict: z.enum(feasibilityVerdicts),
  kind: z.enum(delayKinds), continuation: z.enum(continuationCodes)
});
export const whole = z.int().nonnegative().refine(n => !Object.is(n,-0));
export const digits = z.string().regex(/^(0|[1-9][0-9]*)$/);
export const instant = z.strictObject({day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),seconds:digits});
export const observation = z.strictObject({epochSeconds:z.int()}).nullable();
export const legId = z.string().regex(/^leg:[a-z][a-z0-9_-]{0,63}$/);
export const journeyId = z.string().regex(/^journey:[a-z][a-z0-9_-]{0,63}$/);
const condition = z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('luggage'),label:z.enum(['carried','none'])}),
  z.strictObject({kind:z.literal('weather'),label:z.enum(['dry','rain','heat'])}),
  z.strictObject({kind:z.literal('late_night'),enabled:z.boolean()}),
  z.strictObject({kind:z.literal('pace'),multiplier:z.tuple([z.int().positive(),z.int().positive()])})
]);
const conditions = z.array(condition).max(4).optional();
const constraints = z.strictObject({
  deadline:instant.optional(), terminalCutoff:instant.optional(), budgetCapPaise:whole.optional(),
  maxChanges:whole.optional(), maxSingleWalkSeconds:whole.optional()
});
export const planHandle = z.string().regex(/^p_[a-f0-9]{32}_[a-f0-9]{64}$/);
export const draftHandle = z.string().regex(/^d_[a-f0-9]{32}_[a-f0-9]{64}$/);
const ref = {planHandle};
export const writeFields = {
  requestId:z.string().regex(/^request:[a-z][a-z0-9_-]{0,63}$/),expectedRevision:whole
};
export const lockFields = {
  legId, reservation:z.strictObject({
    state:z.enum(['user_says_booked','ticket_imported']),
    source:z.string().regex(/^(policy|sample):[a-z][a-z0-9_-]{0,63}$/),
    observedAt:observation
  })
};

export const inputSchemas = Object.freeze({
  planJourney:z.strictObject({arrival:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).nullable()}),
  explain:z.strictObject(ref),
  checkFeasibility:z.strictObject({...ref,conditions,constraints:constraints.optional(),
    acknowledgements:z.array(z.strictObject({journeyId,checkId:z.string().min(1).max(160)})).optional()}),
  simulateDelays:z.strictObject({...ref,conditions,fragilityThresholdSeconds:whole,
    offsets:z.array(z.int().positive()).optional()}),
  listAlternatives:z.strictObject({...ref,conditions}),
  readItinerary:z.strictObject(ref),
  createJourney:z.strictObject({...ref,...writeFields}),
  lockLeg:z.strictObject({...ref,...writeFields,...lockFields})
});
export type ToolName = keyof typeof inputSchemas;
export type Args<N extends ToolName> = z.output<typeof inputSchemas[N]>;
// Host tools (decisions 0014, 0028, 0031): run by the conversation host, not by callTool, because
// they need host state (the saved trip's recovery options, the traveller's memory). The model may
// choose them; every value they show comes from core and the checker, never from the model.
export const pending = Object.freeze(['replanUnlocked','acceptReplan','readPreferences','writePreference'] as const);
export const hostToolList = freeze([
  {name:'replanUnlocked',description:'Re-plan the city bus and walks after the overnight bus is late by the minutes the traveller typed. Preview only; the booked bus never moves.'},
  {name:'acceptReplan',description:'Present one re-plan option (1 to 3) for the traveller to confirm. Never applies it.'},
  {name:'readPreferences',description:'Read the remembered buffer and walking-pace labels, if memory is on.'},
  {name:'writePreference',description:'Propose remembering one label the traveller stated: transfer_buffer standard or extra, walking_speed standard or slower. The traveller confirms.'}
]);
const descriptions = {
  planJourney:'Plan the retained trip with a local arrival edit or null for recorded evidence.',
  explain:'Return the exact local explanations for a plan.',
  checkFeasibility:'Check a plan against supplied conditions and constraints.',
  simulateDelays:'Test independent inbound delays at each boarded change.',
  listAlternatives:'Find retained onward departures at zero delay under the supplied conditions.',
  readItinerary:'Read the current saved trip and locks for the plan context.',
  createJourney:'Preview a recorded journey creation without saving.',
  lockLeg:'Preview a declared commitment without locking or booking.'
};
export function isTool(name: unknown): name is ToolName {
  return typeof name === 'string' && Object.hasOwn(inputSchemas,name);
}
export const catalogue = freeze(Object.keys(inputSchemas).filter(isTool).map(name => ({
  name, description: descriptions[name] + ' Only repeat values from returned data.',
  inputSchema: z.toJSONSchema(inputSchemas[name],{io:'input'})
})));

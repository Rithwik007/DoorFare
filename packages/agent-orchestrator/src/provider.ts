import { z } from 'zod';
import { inputSchemas } from './inputs.ts';
import { buildPayload } from './disclosure.ts';

export type Payload = Extract<ReturnType<typeof buildPayload>,{ok:true}>['payload'];

// A provider sees only the filtered payload. It answers with one proposal. The host
// binds every handle, request ID, revision and numeric threshold itself.
export type Provider = Readonly<{
  id:'scripted'|'local_rules'|'ollama'|'openai'|'groq'|'gemini';
  propose:(payload:Payload)=>Promise<unknown>;
}>;

const conditions = inputSchemas.checkFeasibility.shape.conditions;
export const proposalSchema = z.union([
  z.strictObject({kind:z.literal('call'),tool:z.literal('planJourney'),arrival:inputSchemas.planJourney.shape.arrival}),
  z.strictObject({kind:z.literal('call'),tool:z.enum(['explain','readItinerary','createJourney'])}),
  z.strictObject({kind:z.literal('call'),tool:z.enum(['checkFeasibility','simulateDelays','listAlternatives']),conditions}),
  z.strictObject({kind:z.literal('call'),tool:z.literal('lockLeg'),leg:z.string().regex(/^leg_[a-z]{1,4}$/)}),
  z.strictObject({kind:z.literal('call'),tool:z.literal('replanUnlocked'),delayMinutes:z.int().min(1).max(360)}),
  z.strictObject({kind:z.literal('call'),tool:z.literal('acceptReplan'),option:z.int().min(1).max(3)}),
  z.strictObject({kind:z.literal('call'),tool:z.literal('readPreferences')}),
  z.strictObject({kind:z.literal('call'),tool:z.literal('writePreference'),key:z.enum(['transfer_buffer','walking_speed']),
    value:z.enum(['standard','extra','slower'])}),
  z.strictObject({kind:z.literal('reply'),template:z.string().max(4096)})
]);
export type Proposal = z.output<typeof proposalSchema>;

// Test double. It records every payload it was handed, can fail on demand and can
// emit hostile proposals. It never reaches a network.
export type ScriptStep = Readonly<
  | {expect?:(payload:Payload)=>boolean; reply:(payload:Payload)=>unknown}
  | {fail:'throw'|'hang'}>;
export function scriptedProvider(steps:readonly ScriptStep[]): Provider & Readonly<{sent:readonly Payload[]}> {
  const sent:Payload[] = [];
  let next = 0;
  return Object.freeze({
    id:'scripted' as const,
    sent,
    propose: (payload:Payload) => {
      sent.push(payload);
      const step = steps[next++];
      if (!step) return Promise.reject(new Error('script_exhausted'));
      if ('fail' in step) return step.fail === 'hang' ? new Promise<never>(() => {}) : Promise.reject(new Error('injected'));
      if (step.expect && !step.expect(payload)) return Promise.reject(new Error('script_mismatch'));
      return Promise.resolve(step.reply(payload));
    }
  });
}

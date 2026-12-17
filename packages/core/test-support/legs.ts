import { a, b, c, day, operator, source, verified } from './identities.ts';

export const unknown = { state: 'unknown', source: 'policy:unspecified', observedAt: null };
export const exact = (paise: number) => ({
  name: 'synthetic_fare', basis: 'published', source, amount: { kind: 'exact', paise }
});
export const missing = { name: 'synthetic_gap', basis: 'missing', source, amount: { kind: 'missing' } };
export const time = (seconds: string, date = day) => ({
  value: { day: date, seconds }, evidence: { basis: 'scheduled', source, observedAt: null }
});

export function walk(id = 'leg:synthetic_walk', from = b, to = c) {
  return {
    id, from, to, mode: 'walk', provider: 'label:synthetic_walk', departure: null, arrival: null,
    identity: null, cost: null, lock: null, reservation: { ...unknown },
    progress: 'upcoming', tracking: 'timetable_only'
  };
}

export function bus() {
  return {
    ...walk('leg:synthetic_bus', a, b), mode: 'intercity_bus', provider: operator,
    identity: verified(), departure: time('60000'), arrival: time('103020'), cost: exact(11)
  };
}

export const journeyId = 'journey:synthetic_j';
export const journey = (legs: unknown[] = [bus(), walk()]) => ({ id: journeyId, revision: 1, plan: 'draft', legs });

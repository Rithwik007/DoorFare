import type { Evidence, Labelled } from './evidence.ts';
import type { Seconds } from './seconds.ts';
import type { Observation, ServiceInstant } from './time.ts';

// The private replay has no evaluation instant. Keep observations for a caller using ageAt.
export type Reading<T extends ServiceInstant | Seconds> = Labelled<T> & Readonly<{age:null}>;
export function reading<T extends ServiceInstant | Seconds>(
  value: T, source: string, basis: 'scheduled'|'estimated' = 'estimated', observedAt: Observation|null = null
): Reading<T> {
  const evidence: Evidence = Object.freeze({basis,source,observedAt});
  return Object.freeze({value,evidence,age:null});
}

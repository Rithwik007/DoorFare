import { plan } from '@doorfare/core';
import { transferRecords } from '../src/index.ts';
import { must, recorded, sample } from './evidence.ts';

export const conditions = [
  { kind: 'luggage', label: 'carried' }, { kind: 'weather', label: 'rain' },
  { kind: 'late_night', enabled: true }, { kind: 'pace', multiplier: [11, 10] }
];

export function option(edit: string | null = null) {
  const { journey, fares } = recorded;
  return {
    id: 'recorded', journey, fares, view: must(plan(sample, edit)),
    transfers: must(transferRecords(journey, sample, edit))
  };
}

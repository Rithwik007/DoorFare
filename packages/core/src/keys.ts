import { fail, ok } from './result.ts';
import type { Result } from './result.ts';

declare const role: unique symbol;
type Key<K extends string> = string & { readonly [role]: K };
export type JourneyId = Key<'journey'>;
export type LegId = Key<'leg'>;
export type RequestId = Key<'request'>;
export type PlaceKey = Key<'place' | 'sample'>;
export type IdError = 'id_type' | 'id_empty' | 'id_namespace' | 'id_length' | 'id_characters';

function matches<K extends string>(value: string, spaces: readonly K[]): value is Key<K> {
  return spaces.some(space => value.startsWith(space + ':')) && /^[a-z][a-z0-9_-]{0,63}$/.test(value.slice(value.indexOf(':') + 1));
}

export function key<K extends string>(input: unknown, ...spaces: K[]): Result<Key<K>, IdError> {
  if (typeof input !== 'string') return fail('id_type');
  if (!input) return fail('id_empty');
  if (!spaces.some(space => input.startsWith(space + ':'))) return fail('id_namespace');
  const length = input.length - input.indexOf(':') - 1;
  if (!length) return fail('id_empty');
  if (length > 64) return fail('id_length');
  return matches(input, spaces) ? ok(input) : fail('id_characters');
}

export const parseJourneyId = (x: unknown) => key(x, 'journey');
export const parseLegId = (x: unknown) => key(x, 'leg');
export const parseRequestId = (x: unknown) => key(x, 'request');
export const parsePlaceKey = (x: unknown) => key(x, 'place', 'sample');

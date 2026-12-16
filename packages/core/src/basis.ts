import { fail, ok } from './result.ts';
import type { Result } from './result.ts';

export type Basis = 'scheduled' | 'published' | 'observed' | 'estimated' | 'missing';
export type SourceError = 'basis' | 'source_ref' | 'scenario_basis';
type Source = Readonly<{ basis: Basis; source: string }>;

// Opaque local references resolve through reviewed records, never free-form attribution.
export function parseSource(basis: unknown, source: unknown): Result<Source, SourceError> {
  if (basis !== 'scheduled' && basis !== 'published' && basis !== 'observed'
    && basis !== 'estimated' && basis !== 'missing') return fail('basis');
  if (typeof source !== 'string' || (source !== 'scenario:edit'
    && !/^(sample|policy):[a-z][a-z0-9_-]{0,63}$/.test(source))) return fail('source_ref');
  if (source === 'scenario:edit' && basis !== 'estimated') return fail('scenario_basis');
  return ok(Object.freeze({ basis, source }));
}

export function amountKind(basis: Basis): 'estimated' | 'missing' | 'exact' {
  return basis === 'estimated' || basis === 'missing' ? basis : 'exact';
}

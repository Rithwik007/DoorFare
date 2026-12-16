import { parseSource } from './basis.ts';
import type { Basis, SourceError } from './basis.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';

declare const validPaise: unique symbol;
export type Paise = number & { readonly [validPaise]: true };
export type Exact = Readonly<{ kind: 'exact'; paise: Paise }>;
export type Estimate = Readonly<{ kind: 'estimated'; low: Paise; high: Paise }>;
export type Missing = Readonly<{ kind: 'missing' }>;
export type Amount = Exact | Estimate | Missing;
export type Component = Readonly<{
  name: string;
  source: string;
  basis: Basis;
  amount: Amount;
}>;

export type MoneyError = SourceError
  | 'paise_type' | 'paise_finite' | 'paise_negative' | 'paise_fraction' | 'paise_unsafe' | 'paise_overflow'
  | 'amount_shape' | 'amount_kind' | 'inverted_range' | 'amount_basis'
  | 'component_shape' | 'component_name' | 'components_type' | 'total_shape'
  | 'missing_total' | 'subtotal';

function safePaise(n: number): n is Paise {
  return Number.isSafeInteger(n) && n >= 0 && !Object.is(n, -0);
}

export function parsePaise(n: unknown): Result<Paise, MoneyError> {
  if (typeof n !== 'number') return fail('paise_type');
  if (!Number.isFinite(n)) return fail('paise_finite');
  if (n < 0 || Object.is(n, -0)) return fail('paise_negative');
  if (!Number.isInteger(n)) return fail('paise_fraction');
  return safePaise(n) ? ok(n) : fail('paise_unsafe');
}

export function addPaise(left: unknown, right: unknown): Result<Paise, MoneyError> {
  const a = parsePaise(left);
  if (!a.ok) return a;
  const b = parsePaise(right);
  if (!b.ok) return b;
  if (a.value > Number.MAX_SAFE_INTEGER - b.value) return fail('paise_overflow');
  return parsePaise(a.value + b.value);
}

export function parseAmount(input: unknown): Result<Amount, MoneyError> {
  if (!input || typeof input !== 'object' || !Object.hasOwn(input, 'kind')) return fail('amount_shape');
  const kind: unknown = Object.getOwnPropertyDescriptor(input, 'kind')?.value;
  switch (kind) {
    case 'missing':
      if (!hasFields(input, 'kind')) return fail('amount_shape');
      return ok(Object.freeze({ kind }));
    case 'exact': {
      if (!hasFields(input, 'kind', 'paise')) return fail('amount_shape');
      const n = parsePaise(input.paise);
      return n.ok ? ok(Object.freeze({ kind, paise: n.value })) : n;
    }
    case 'estimated': {
      if (!hasFields(input, 'kind', 'low', 'high')) return fail('amount_shape');
      const low = parsePaise(input.low);
      if (!low.ok) return low;
      const high = parsePaise(input.high);
      if (!high.ok) return high;
      if (low.value > high.value) return fail('inverted_range');
      return ok(Object.freeze({ kind, low: low.value, high: high.value }));
    }
    default: return fail('amount_kind');
  }
}

export function parseComponent(input: unknown): Result<Component, MoneyError> {
  if (!hasFields(input, 'name', 'basis', 'source', 'amount')) return fail('component_shape');
  const name = input.name;
  if (typeof name !== 'string' || !/^[a-zA-Z][a-zA-Z0-9 _-]{0,47}$/.test(name)
    || name.endsWith(' ')) return fail('component_name');
  const ref = parseSource(input.basis, input.source);
  if (!ref.ok) return ref;
  const amount = parseAmount(input.amount);
  if (!amount.ok) return amount;
  const basis = ref.value.basis;
  const expected = basis === 'estimated' || basis === 'missing' ? basis : 'exact';
  if (amount.value.kind !== expected) return fail('amount_basis');
  return ok(Object.freeze({ name, ...ref.value, amount: amount.value }));
}

function rupees(n: Paise): string {
  const digits = String(n).padStart(3, '0');
  const tail = digits.slice(-2);
  return '₹' + digits.slice(0, -2) + (tail === '00' ? '' : '.' + tail);
}

export function formatAmount(amount: Amount): string {
  switch (amount.kind) {
    case 'missing': return 'Unknown';
    case 'exact': return rupees(amount.paise);
    case 'estimated': return rupees(amount.low) + '–' + rupees(amount.high);
  }
}

import { addPaise, parseComponent } from './money.ts';
import type { Component, Estimate, Exact, Missing, MoneyError, Paise } from './money.ts';
import { fail, hasFields, ok } from './result.ts';
import type { Result } from './result.ts';

type Known = Exact | Estimate;
type TotalWire = Readonly<{ components: readonly Component[] }>;
type Summary =
  | { kind: 'missing'; amount: Missing; basis: 'missing' }
  | { kind: 'subtotal' | 'complete'; amount: Known;
      basis: 'estimated' | 'observed' | 'published' | 'indicative-mixed' };

export type Total = TotalWire & Readonly<Summary> & Readonly<{
  contributors: readonly Component[];
  missing: readonly string[];
  toJSON(): TotalWire;
}>;

// Store the evidence once. Never trust a supplied calculation or completeness flag.
function toJSON(this: TotalWire): TotalWire {
  return Object.freeze({ components: this.components });
}

export function parseTotal(input: unknown): Result<Total, MoneyError> {
  return hasFields(input, 'components') ? sumComponents(input.components) : fail('total_shape');
}

function lower(a: Known): Paise {
  return a.kind === 'exact' ? a.paise : a.low;
}

function upper(a: Known): Paise {
  return a.kind === 'exact' ? a.paise : a.high;
}

function addKnown(a: Known, b: Known): Result<Known, MoneyError> {
  const low = addPaise(lower(a), lower(b));
  if (!low.ok) return low;
  if (a.kind === 'exact' && b.kind === 'exact') {
    return ok(Object.freeze({ kind: 'exact', paise: low.value }));
  }
  const high = addPaise(upper(a), upper(b));
  return high.ok ? ok(Object.freeze({ kind: 'estimated', low: low.value, high: high.value })) : high;
}

export function sumComponents(inputs: unknown): Result<Total, MoneyError> {
  if (!Array.isArray(inputs)) return fail('components_type');
  const components: Component[] = [];
  const contributors: Component[] = [];
  const missing: string[] = [];
  let amount: Known | undefined;
  let published = false, observed = false;

  for (const input of inputs) {
    const parsed = parseComponent(input);
    if (!parsed.ok) return parsed;
    const row = parsed.value;
    components.push(row);
    if (row.amount.kind === 'missing') {
      missing.push(row.name);
      continue;
    }
    contributors.push(row);
    // Schedule-derived tariffs join the published group only for the sum.
    if (row.basis === 'observed') observed = true;
    if (row.basis === 'published' || row.basis === 'scheduled') published = true;
    if (amount === undefined) amount = row.amount;
    else {
      const next = addKnown(amount, row.amount);
      if (!next.ok) return next;
      amount = next.value;
    }
  }

  const details = {
    components: Object.freeze(components), contributors: Object.freeze(contributors),
    missing: Object.freeze(missing), toJSON
  };
  if (amount === undefined) {
    return ok(Object.freeze({ ...details, kind: 'missing', amount: Object.freeze({ kind: 'missing' }), basis: 'missing' }));
  }
  const kind = missing.length ? 'subtotal' : 'complete';
  const basis = amount.kind === 'estimated' ? 'estimated'
    : published && observed ? 'indicative-mixed' : observed ? 'observed' : 'published';
  return ok(Object.freeze({ ...details, kind, amount, basis }));
}

export function strictlyCheaper(a: Total, b: Total): Result<boolean, 'missing_total' | 'subtotal'> {
  if (a.kind === 'missing' || b.kind === 'missing') return fail('missing_total');
  if (a.kind === 'subtotal' || b.kind === 'subtotal') return fail('subtotal');
  return ok(upper(a.amount) < lower(b.amount));
}

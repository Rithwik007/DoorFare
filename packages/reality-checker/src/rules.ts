// Proposed assumptions only (0017). The caller chooses a table explicitly.
export type Ratio = readonly [number, number];
const ratio = (n: number, d: number): Ratio => Object.freeze([n, d]);
const neutral = ratio(1, 1);
const limit = ratio(3, 2);
const entry = (multiplier: Ratio, bufferSeconds: number) => Object.freeze({ multiplier, bufferSeconds });

export const assumedTransferRules = Object.freeze({
  label: 'assumed' as const, version: 1,
  maxWalkMultiplier: limit, maxAddedBufferSeconds: 120,
  minPace: neutral, defaultPace: neutral, maxPace: limit,
  entries: Object.freeze({
    luggage_none: entry(neutral, 0),
    luggage_carried: entry(ratio(11, 10), 30),
    weather_dry: entry(neutral, 0),
    weather_rain: entry(ratio(6, 5), 30),
    weather_heat: entry(ratio(11, 10), 15),
    late_night_off: entry(neutral, 0),
    late_night_on: entry(neutral, 60)
  })
});

export type TransferRules = Omit<typeof assumedTransferRules, 'version' | 'maxAddedBufferSeconds'>
  & Readonly<{ version: number; maxAddedBufferSeconds: number }>;
type RuleId = keyof TransferRules['entries'] | 'pace';
const kinds = ['luggage', 'weather', 'late_night', 'pace'] as const;
type Kind = typeof kinds[number];
type Issue = 'unsupported_condition' | 'duplicate_condition' | 'out_of_range' | 'lowers_allowance';
export type AdjustmentReason = 'applied' | 'no_conditions' | Issue;

function integer(value: unknown) {
  return Number.isSafeInteger(value) && !Object.is(value, -0);
}

function fraction(x: unknown): x is Ratio {
  return Array.isArray(x) && x.length === 2 && integer(x[0])
    && integer(x[1]) && x[1] > 0;
}

function above(a: Ratio, b: Ratio) {
  return BigInt(a[0]) * BigInt(b[1]) > BigInt(b[0]) * BigInt(a[1]);
}

function validLimits(r: TransferRules) {
  return r.label === 'assumed' && integer(r.version) && r.version > 0
    && integer(r.maxAddedBufferSeconds) && r.maxAddedBufferSeconds >= 0
    && fraction(r.maxWalkMultiplier) && fraction(r.minPace) && fraction(r.maxPace)
    && r.minPace[0] >= r.minPace[1] && !above(r.minPace, r.maxPace)
    && !above(r.maxPace, r.maxWalkMultiplier);
}

type Selection = Readonly<{ kind: Kind | null; ruleId: RuleId | null; pace?: unknown }>;

function select(input: unknown): Selection {
  if (input && typeof input === 'object' && 'kind' in input) {
    const label = 'label' in input ? input.label : null;
    switch (input.kind) {
      case 'luggage': return { kind: input.kind, ruleId:
        label === 'carried' ? 'luggage_carried' : label === 'none' ? 'luggage_none' : null };
      case 'weather': return { kind: input.kind, ruleId:
        label === 'dry' ? 'weather_dry' : label === 'rain' ? 'weather_rain' : label === 'heat' ? 'weather_heat' : null };
      case 'late_night': return { kind: input.kind, ruleId: 'enabled' in input && typeof input.enabled === 'boolean'
        ? input.enabled ? 'late_night_on' : 'late_night_off' : null };
      case 'pace': return { kind: input.kind, ruleId: 'pace', pace: 'multiplier' in input ? input.multiplier : null };
    }
  }
  return { kind: null, ruleId: null };
}

function resolve({ kind, ruleId, pace }: Selection, r: TransferRules, duplicate: boolean) {
  const rule = ruleId === 'pace' ? { multiplier: pace, bufferSeconds: 0 } : ruleId && r.entries?.[ruleId];
  const multiplier = rule && fraction(rule.multiplier) ? ratio(...rule.multiplier) : null;
  const bufferSeconds = rule && integer(rule.bufferSeconds) ? rule.bufferSeconds : null;
  let issue: Issue | null = null;
  if (!ruleId) issue = 'unsupported_condition';
  else if (duplicate) issue = 'duplicate_condition';
  else if (!validLimits(r) || !multiplier || bufferSeconds === null) issue = 'out_of_range';
  else if (multiplier[0] < multiplier[1] || bufferSeconds < 0) issue = 'lowers_allowance';
  else if (above(multiplier, r.maxWalkMultiplier) || bufferSeconds > r.maxAddedBufferSeconds
    || (kind === 'late_night' && multiplier[0] !== multiplier[1])
    || (kind === 'pace' && (above(r.minPace, multiplier) || above(multiplier, r.maxPace)))) issue = 'out_of_range';
  return { kind, ruleId, label: ruleId ? 'assumed' as const : null, multiplier, bufferSeconds, issue };
}

export type ResolvedRule = ReturnType<typeof resolve>;

// Fixed attribution order. Sort duplicates too, so even rejected sets have stable explanations.
export function resolveRules(inputs: readonly unknown[], rules: TransferRules) {
  const selected = Array.from(inputs, select);
  const entries = [...kinds, null].flatMap(kind => {
    const group = selected.filter(s => s.kind === kind);
    return group.map(s => resolve(s, rules, kind !== null && group.length > 1))
      .sort((a, b) => {
        const x = JSON.stringify(a), y = JSON.stringify(b);
        return x < y ? -1 : x > y ? 1 : 0;
      });
  });
  const reason: AdjustmentReason = entries.find(e => e.issue)?.issue
    ?? (entries.length ? 'applied' : 'no_conditions');
  return { entries, reason };
}

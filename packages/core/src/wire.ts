// Inspect data properties before reading them. Do not invoke a caller's getters.
export function record(raw: unknown): raw is Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const proto = Object.getPrototypeOf(raw);
  return (proto === Object.prototype || proto === null) && Reflect.ownKeys(raw).every(k => {
    const desc = Object.getOwnPropertyDescriptor(raw, k);
    return typeof k === 'string' && desc?.enumerable && 'value' in desc;
  });
}

export function list(raw: unknown): raw is readonly unknown[] {
  if (!Array.isArray(raw) || Object.getPrototypeOf(raw) !== Array.prototype) return false;
  if (Reflect.ownKeys(raw).length !== raw.length + 1) return false;
  for (let i = 0; i < raw.length; i++) {
    const desc = Object.getOwnPropertyDescriptor(raw, i);
    if (!desc?.enumerable || !('value' in desc)) return false;
  }
  return true;
}

export function natural(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && !Object.is(n, -0);
}

export function member<T extends string>(allowed: readonly T[], raw: unknown): raw is T {
  return allowed.some(x => x === raw);
}

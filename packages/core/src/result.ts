export type Result<T, E extends string> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; error: E }>;

export function ok<T>(value: T): Readonly<{ ok: true; value: T }> {
  return Object.freeze({ ok: true, value });
}

export function fail<E extends string>(error: E): Readonly<{ ok: false; error: E }> {
  return Object.freeze({ ok: false, error });
}

// Only own, enumerable data properties can be wire fields.
export function hasFields(input: unknown, ...names: string[]): input is Record<string, unknown> {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return false;
  if (Reflect.ownKeys(input).length !== names.length) return false;
  return names.every(name => {
    const field = Object.getOwnPropertyDescriptor(input, name);
    return field?.enumerable && 'value' in field;
  });
}

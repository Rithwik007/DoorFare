export const day = '2000-02-29';
export const source = 'sample:synthetic_row';
export const operator = 'operator:synthetic_operator';
export const a = 'place:synthetic_a', b = 'place:synthetic_b', c = 'place:synthetic_c';

export function verified(from = a, to = b) {
  return {
    kind: 'verified', operator, day, route: 'route:synthetic_1', direction: 'direction:synthetic_out',
    trip: 'trip:synthetic_1', stops: [from, to], board: 0, alight: 1
  };
}

export const incomplete = () => ({ kind: 'incomplete', reference: source, absent: ['direction', 'stops'] });

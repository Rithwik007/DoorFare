// Version 1 is a single private comparison. None of these aliases establishes a live match.
import { parseIncomplete } from './identity.ts';
import { parsePlaceKey } from './keys.ts';

export const provenance = Object.freeze({
  commit: 'fd09208',
  priorSha256: '165aa816e605f165f78ad55444f026467c6343b949f64ca020a6910ff23f2b3d',
  observedSha256: 'f915c7d3ef6f7b7a09c66a0174a0505c51b2490e3264efadf76080d82d3afc6a'
});
export const serviceDay = '2026-12-16';
export const onwardDay = '2026-12-17';
export const count = 42;
export const onwardKey = (i: number) => 'sample:onward_' + String(i).padStart(2,'0');

function alias(key: string, pointer: string, file = 'prior-journey.json') {
  return Object.freeze({ key, file, pointer });
}

export const aliases = Object.freeze([
  alias('sample:metro_trip','/first_leg'),
  alias('sample:listing_8207','','observed-8207.json'),
  alias('sample:static_8207','/intercity_static'),
  alias('sample:transfer','/onward/minimum_transfer_min'),
  alias('sample:walk_start','/walking/walkstart'),
  alias('sample:walk_metro','/walking/walkmet'),
  alias('sample:walk_transfer','/walking/walkkbs'),
  alias('sample:walk_end','/walking/walkend'),
  ...Array.from({length:count}, (_,i) => alias(onwardKey(i),'/onward/selected_options/'+i))
]);

export const places = Object.freeze({
  start:'place:street_next_galleria', pun:'place:pun1', mgb:'place:mgb1', terminal:'place:mgbs_arm_a',
  drop:'place:kempegowda_drop', origin:'place:kempegowda_bmtc',
  stop:'place:muneshwara_devasthana', gate:'place:christ_central_gate_1'
});
export const validPlaces = Object.values(places).every(p => parsePlaceKey(p).ok);

export function reference(key: string) {
  const absent = ['direction','stops','board','alight'];
  if (key === 'sample:metro_trip') absent.unshift('operator','day','route');
  else if (key === 'sample:listing_8207') absent.unshift('trip');
  else absent.unshift('operator','day');
  return parseIncomplete({kind:'incomplete', reference:key, absent});
}

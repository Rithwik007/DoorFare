import { weekday } from './calendar.ts';
import { fail, ok } from './result.ts';
import type { Result } from './result.ts';
import { onwardDay } from './sample-contract.ts';

// Only the retained Thursday is in scope. Its bit is index 3 or 4.
export function checkCalendar(day: unknown, mask: unknown): Result<true,'calendar_unverified'> {
  const name = weekday(day);
  if (day !== onwardDay || !name.ok || name.value !== 'Thursday'
    || typeof mask !== 'string' || !/^days:[01]{3}11[01]{2}$/.test(mask))
    return fail('calendar_unverified');
  return ok(true);
}

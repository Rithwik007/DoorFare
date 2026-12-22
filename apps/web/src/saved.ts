import type { DoorView } from './api.ts';

// The last door-to-door plan, kept on this device only so it opens without a network at the
// bus stand. Stop names and times only; nothing is sent anywhere. One key, cleared on request.
const KEY = 'doorfare.saved.v1';
export type Saved = Readonly<{view:DoorView; form:Readonly<Record<string,string|boolean>>; plannedAt:string; cities:readonly string[]}>;

export function loadSaved():Saved|null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) as Saved : null;
    return v && v.view && v.form && typeof v.plannedAt === 'string' ? v : null;
  } catch { return null; }
}
export function storeSaved(s:Saved) {
  try { window.localStorage.setItem(KEY,JSON.stringify(s)); } catch { /* storage full or disabled: the plan still shows */ }
}
export function clearSaved() {
  try { window.localStorage.removeItem(KEY); } catch { /* nothing saved */ }
}

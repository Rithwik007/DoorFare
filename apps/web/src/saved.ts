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

// An opaque memory id issued by the server, kept only if the traveller switches memory on.
// It names no person; the preferences behind it stay on the server and can be deleted.
const OWNER = 'doorfare.memory.v1';
export function loadOwner():string|null {
  try { const v = window.localStorage.getItem(OWNER); return v && /^[A-Za-z0-9_-]{16,64}$/.test(v) ? v : null; } catch { return null; }
}
export function storeOwner(owner:string) {
  try { window.localStorage.setItem(OWNER,owner); } catch { /* memory then lasts this visit only */ }
}
export function clearOwner() {
  try { window.localStorage.removeItem(OWNER); window.localStorage.removeItem(CONSENT); } catch { /* nothing kept */ }
}
// Whether the traveller switched memory on, kept on the device so the consent can be re-sent to a
// server that restarted without its files (decision 0033). Switching memory off clears it.
const CONSENT = 'doorfare.memory.consent.v1';
export function loadConsent():boolean {
  try { return window.localStorage.getItem(CONSENT) === 'on'; } catch { return false; }
}
export function storeConsent(on:boolean) {
  try { if (on) window.localStorage.setItem(CONSENT,'on'); else window.localStorage.removeItem(CONSENT); } catch { /* this visit only */ }
}

// The sample-night session id, so a reload reopens the same saved plan and locks.
const SESSION = 'doorfare.session.v1';
export function loadSession():string|null {
  try { const v = window.localStorage.getItem(SESSION); return v && /^[a-z0-9]{16,64}$/.test(v) ? v : null; } catch { return null; }
}
export function storeSession(id:string) {
  try { window.localStorage.setItem(SESSION,id); } catch { /* the session lasts this visit only */ }
}

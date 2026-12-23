# 0035 · Serve the page from Vercel, keep the API on Render

**Status** · Proposed — autonomous default, pending user review. Requested by Rithwik on 23 December 2026 after seeing Render's wake-up screen; his other projects use the same Vercel plus Render split.

## Context

- A free Render web service sleeps after 15 minutes without traffic. The next visit shows Render's wake-up screen for 30 to 60 seconds before DoorFare appears.
- The page itself is static files (`apps/web/dist`). Only the API needs the Node host.

## Decision

1. **Vercel serves the built page.** `vercel.json` at the repo root installs with `npm ci --ignore-scripts`, runs `npm run build:web` and publishes `apps/web/dist`. No framework preset, no Vercel functions.
2. **Same origin through a rewrite.** `/api/:path*` is forwarded to `https://doorfare.onrender.com/api/:path*`. The page still calls only `/api/...` on its own origin, so `connect-src 'self'`, the source test that every `fetch` goes to a relative path, and the "no other host" rule for the browser stay as they are. No CORS is opened on the API.
3. **Worker files are never CDN-cached.** `sw.js` and `precache.json` get `Cache-Control: no-cache`, so a new build's worker is found on the next visit.
4. **Waking note.** Any API request still open after 4 seconds shows "Waking the server… the free host sleeps when idle, so this can take up to a minute." in the top bar until it ends.
5. **The Render site stays.** `doorfare.onrender.com` keeps serving the page as well, as a fallback.

## Options considered

- Calling the Render URL directly from the page with CORS: rejected, it would widen `connect-src` and need CORS on the API for no gain.
- Keeping the API awake with a pinger: possible later; the free plan's 750 instance hours cover one always-on service, not both.

## Not verified

- How long Vercel waits on an external rewrite before giving up. Memory writes take 28 to 41 seconds on the free host. Checked on door-fare.vercel.app on 23 December 2026: a 92-second memory write (memory service waking) still returned 200 through the rewrite.

## Consequences

- The page, a saved plan and offline mode open at once. The first trip search after the API has slept still waits for Render.
- Links: decisions 0026 (deployment), 0033 (offline shell), 0034 (free-host timings).

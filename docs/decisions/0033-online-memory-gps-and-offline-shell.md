# 0033 · Memory and GPS on the deployment, and a complete offline shell

**Status** · Proposed — autonomous default, pending user review. Requested by Rithwik on 23 December 2026: memory and GPS must work on the online site too, and the saved plan and GPS must be tried.

## Context

- **The host forgets its files.** The deployment target, a free Render web service, has no persistent disk. Files written under `data/state` vanish whenever the instance sleeps or redeploys.
- **Memory map.** Memory (decision 0028) kept the private owner-to-bank map in `data/state/memory-owners.json`. After a restart, every traveller's bank alias was lost and their Hindsight memories were orphaned.
- **GPS.** GPS (decision 0032) needs `data/stops/<city>.json`, which holds stop positions and must never be committed: the repository is public, and decision 0009 forbids coordinates in tracked files. So the deployment had GPS off.
- **Offline reopen.** A headless Chrome check on 23 December found the service worker cached only the page, not the scripts, styles or fonts. A cold reopen with no network after a first visit would have come up blank. The 0026 offline claim had never been checked in a real browser.

## Decision

1. **Keyed bank aliases.** When `DOORFARE_MEMORY_SECRET` is set (at least 32 characters), the bank alias is `b_` plus the first 18 bytes of HMAC-SHA256 over the owner id, encoded base64url (`keyedRegistry` in `apps/api/src/memory-store.ts`).
   - **Stable.** The same owner id always finds the same bank, so losing the registry file loses only the consent flag.
   - **What the memory service sees.** It still sees only the alias. The alias cannot be linked back to the owner id without the secret.
   - **On Render.** `render.yaml` has Render generate the secret once (`generateValue`).
   - **Without a secret.** The old random alias stays in use.
2. **Consent kept on the device.** When the traveller switches memory on, the browser stores `doorfare.memory.consent.v1 = on` beside its owner id.
   - **On load.** If the flag is present, the page re-sends `consent: true`, which re-creates the lost record, and then reads.
   - **Switching off or Forget.** Switching memory off clears the flag. Forget clears both the id and the flag.
   - **Whose choice it is.** The page only repeats the traveller's own earlier choice. It never turns memory on by itself.
3. **Hindsight on the deployment.**
   - **Hindsight Cloud.** Set `HINDSIGHT_URL=https://api.hindsight.ai` and `HINDSIGHT_API_KEY`. The existing adapter already sends `Authorization: Bearer`, and the Cloud docs show the same `/v1/default/banks/{bank}` paths. Cloud is prepaid, metered credit on the owner's own account, so creating it is the owner's choice.
   - **Unconfirmed.** The `DELETE /v1/default/banks/{bank}` path is confirmed only against the self-hosted 1.3.3 server. Forget re-reads the bank afterwards and keeps "deletion pending" if anything is left, so an unsupported path fails safe.
   - **Without Hindsight.** The built-in store is used, and a free instance forgets it whenever it sleeps.
4. **Stop files as host secret files.**
   - **Where they are read.** `DOORFARE_STOPS_DIR` (default `data/stops`) is where the server looks. It reads `<city>.json`, `<city>.json.gz`, or `<city>.json.gz.b64`, the last being gzip as base64 text for hosts whose secret-file editor takes pasted text.
   - **Packing.** `tools/pack-stopfile.mts` writes the `.b64` files into the ignored `data/stops/`. Hyderabad is about 115 KB and BMTC about 195 KB.
   - **On Render.** They are uploaded as Secret Files, which appear at `/etc/secrets`, so they never enter git.
   - **What reaches the browser.** `/api/stopfile` still returns only the plan's own stops.
5. **Complete offline shell.**
   - **What gets cached.** A Vite plugin writes `precache.json`, listing every emitted script, style and font (lazy chunks included), and stamps a build id into `dist/sw.js` as the cache name. The service worker precaches the page, the manifest, the icon and that list on install.
   - **Updates.** A new deployment changes `sw.js`, so browsers reinstall it and drop the old cache.
6. **Banner on phones.** Below the `lg` breakpoint the sidebar is hidden, and the banner "Scheduled times, not live · boarding unverified" was missing on phones. The top bar now carries it.

## Verification (23 December 2026, this laptop)

- **Memory survives a restart.** `apps/api/test/memory-store.test.ts` (3 tests): stable and opaque aliases; preferences recalled through a fresh, empty registry once consent is re-sent; Forget still empties the bank; without a secret, the old behaviour.
- **Stop files load.** The server, started with `DOORFARE_STOPS_DIR` pointing at a folder holding only the `.b64` files, logged `gps stops: hyderabad, bmtc` and answered `/api/stopfile` with the requested stop.
- **Offline cold reopen**, in headless Chrome:
  - Setup: a saved plan, the service worker in control, the server process killed, the network emulated offline.
  - After the reopen the page showed "Offline · saved plan", leave home 16:39, bus 17:30, door 05:20 and ₹1010, and `/api/health` was unreachable.
- **Emulated GPS**, in headless Chrome, with positions taken from the local stop file inside the script and never printed:
  - A 300 m fix was ignored.
  - Two fixes within 20 m at the boarding stop gave "At Mahatma Gandhi Bus Station · 38 min ahead of plan".
  - The only API calls were `/api/cities`, `/api/stopfile` (twice) and `/api/door/progress`.
- `npm.cmd --offline test`: 393 pass.

## Not verified

- A real phone: GPS needs HTTPS, so this waits for the deployment.
- Hindsight Cloud itself: no account exists.
- Render's secret-file size limit, which is undocumented. The `.b64` files are kept small for that reason.

## Consequences

- **Owner actions.** Deploying with memory and GPS needs three things from the owner: the Render Blueprint, two uploaded secret files, and optionally a Hindsight Cloud key.
- **Durable sessions.** Sessions (decision 0029) still live in SQLite on the instance's disk. On a free instance, a sleep resets the server copy, and the saved plan on the device carries the traveller across.

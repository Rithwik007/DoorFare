# 0026 · Deployment and offline use

**Status** · Proposed — autonomous default, pending user review. 23 December 2026. The owner plans to deploy after completion and asked for the remaining work to continue.

## Context

A hosted copy has no `data/` folder, so it would have no timetables. Travellers use DoorFare at bus stands around 04:00–05:00, where mobile data is often poor. The repository is public.

## Decisions

1. **Ship compiled timetables, not raw feeds.** `timetables/<key>.json.gz` (gzip level 9; Hyderabad 4.0 MB, Bengaluru 7.6 MB) are committed. They hold stop names, zones, timetables and walking seconds only. `tools/pack-timetables.mts` refuses any coordinate-like value, and a test decompresses every pack and checks it again, plus attribution. Raw GTFS zips and local compiles stay in the ignored `data/` folder. This amends decision 0024 §1 ("never committed"), whose reason was coordinates; the packs have none. Licences allow redistribution with attribution: OGL-India and GODL-India for Telangana data; ODbL 1.0 for the BMTC derivative, offered under the same licence (`timetables/NOTICE.md`).
2. **Server loading order.** Packs load first; a local `data/compiled/<key>.json` overrides the pack of the same key, so a fresh local compile wins without packing. Both networks use about 100 MB heap and 266 MB resident memory, inside a 512 MB free-tier instance.
3. **Container and blueprint.** `Dockerfile` (node:24-slim, `npm ci --ignore-scripts`, web build, dev dependencies pruned, non-root user) and `render.yaml` (Docker web service, `/api/health` check, optional `LLM_PROVIDER` and `LLM_API_KEY` as secrets). The Docker build was not run on the development machine (Docker is not installed); the same steps were checked from the shipped packs with the local data folder hidden.
4. **Offline.** The last door-to-door plan is stored on the device under one key (`doorfare.saved.v1`, `apps/web/src/saved.ts` only, enforced by a test) and shown immediately on open. If the server is unreachable it is labelled "Offline · showing your saved plan · planned <time>", where the time comes from the server. A service worker (`public/sw.js`) caches same-origin app files only and never API answers (tested); a web manifest makes the app installable. Nothing is sent anywhere; "forget" removes the saved plan.
5. **Verification limits.** The saved-plan fallback was checked in the app's browser pane with the server stopped. Service-worker registration is blocked in that embedded browser, so offline reopening of the page itself is unverified and needs a check in a standard browser or phone after deployment.

## Consequences

- `docker build` / a Render blueprint can deploy DoorFare with all three networks and no extra setup.
- Updating timetables means compiling, packing and committing new packs.

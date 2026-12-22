# Progress log

| Date | Task | Change | Commit | Tests | Open |
|---|---|---|---|---|---|
| 2026-12-22 | Handoff takeover | Baseline verified: `npm.cmd --offline test` 275 pass, 0 fail. Task 15 (ba9b296) audited and accepted. | — | 275 | 06 addendum file missing, see handoff-discrepancies |
| 2026-12-22 | 16 First conversation | Conversation loop, scripted provider, one-use confirmation, `tools/converse.mts`, decision 0022 | 62181ee | 275 + 18 | Real provider (16b) needs 0021 approval |
| 2026-12-22 | 16b + 23 + 24 merged: workspace | Local rule interpreter, Chat Completions adapter + env gate + secret scan, API boundary (`apps/api`), canvas view, React/Vite/Tailwind/Motion web app (`apps/web`), decision 0023. Order change: 23+24 merged and done before 19 per roadmap §3. Real-model trial deferred: Ollama not installed. | b6e34c7 | 311 | Install Ollama for 16b live trial; review 0023 |
| 2026-12-22 | 19 (partial, zero-write) | Reported-delay preview: whole minutes 1–240 simulated by the checker beside the standard offsets; API `delayMinutes`; UI "Running late?" field. No core change; recovery application still needs 0014. | see git log | 312 | 0014 for atomic replacement |
| 2026-12-22 | Feature audit + UI rebuild | `docs/VALIDATION.md` (keep/reframe/cut per feature); conservative minute rounding; API key config without extra flag; deploy HOST/PORT; `/api/arrival`, `/api/book`; dusk-to-dawn glass UI. | see git log | 313 | Data rights for real GTFS |
| 2026-12-23 | Public timetables | `packages/timetable` (CSV, compiler, RAPTOR), `planTrip`, trip API, "Plan a trip" page; BMTC downloaded. Commit de04cc5 described decision 0024 and docs/timetables.md, but a stalled shell command never wrote them; they are added in the next commit. | de04cc5 | 326 | — |
| 2026-12-23 | HMRL metro feed | Owner's HMRL GTFS compiled; zone fares in paise, one fare per metro journey; line names and colours; timetable switcher. Recorded metro leg and ₹40 fare match the official feed. | see git log | 328 | TGSRTC optional |
| 2026-12-23 | TGSRTC city buses | Owner's TGSRTC GTFS compiled (4,133 routes); direction-variant stops merged; dominated options dropped; consecutive walks merged. | see git log | 330 | Combined metro + bus search |
| 2026-12-23 | One Hyderabad network | `compileFeeds` merges HMRL + TGSRTC with prefixed ids and cross-feed walking links; stop picker shows metro/bus; mixed bus + metro trips; 240 s metro entry / 120 s exit on street-to-station walks. | 4a062a1 | 331 | — |
| 2026-12-23 | Door to door | `latestStart`, `planDoorToDoor`, `/api/door`, Door to door page (first tab); booked bus fixed; late bus re-plans only the last mile; station entry/exit steps; decision 0025. | see git log | 335 | — |

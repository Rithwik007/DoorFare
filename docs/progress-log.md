# Progress log

| Date | Task | Change | Commit | Tests | Open |
|---|---|---|---|---|---|
| 2026-12-22 | Handoff takeover | Baseline verified: `npm.cmd --offline test` 275 pass, 0 fail. Task 15 (ba9b296) audited and accepted. | — | 275 | 06 addendum file missing, see handoff-discrepancies |
| 2026-12-22 | 16 First conversation | Conversation loop, scripted provider, one-use confirmation, `tools/converse.mts`, decision 0022 | 62181ee | 275 + 18 | Real provider (16b) needs 0021 approval |
| 2026-12-22 | 16b + 23 + 24 merged: workspace | Local rule interpreter, Chat Completions adapter + env gate + secret scan, API boundary (`apps/api`), canvas view, React/Vite/Tailwind/Motion web app (`apps/web`), decision 0023. Order change: 23+24 merged and done before 19 per roadmap §3. Real-model trial deferred: Ollama not installed. | b6e34c7 | 311 | Install Ollama for 16b live trial; review 0023 |
| 2026-12-22 | 19 (partial, zero-write) | Reported-delay preview: whole minutes 1–240 simulated by the checker beside the standard offsets; API `delayMinutes`; UI "Running late?" field. No core change; recovery application still needs 0014. | see git log | 312 | 0014 for atomic replacement |
| 2026-12-22 | Feature audit + UI rebuild | `docs/VALIDATION.md` (keep/reframe/cut per feature); conservative minute rounding; API key config without extra flag; deploy HOST/PORT; `/api/arrival`, `/api/book`; dusk-to-dawn glass UI. | see git log | 313 | Data rights for real GTFS |

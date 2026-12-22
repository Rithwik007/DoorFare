# State audit (2026-12-22)

## Commands
- `npm.cmd --offline test`: 275 tests, 275 pass, 0 fail, 0 skipped (before Task 16). Includes demo build determinism check.
- `npm.cmd --offline run converse`: scripted conversation reproduces 04:37 → 04:55 → gate 05:22; 04:30 → 05:12; 04:30:01 → 05:22 ("one second too early").
- Not run in this pass: replay variants and coverage before Task 16 (the test suite already exercises replay checks and demo output for 04:30:00, 04:30:01, 04:37:00, 05:00:00, 08:00:01).

## Tasks
Tasks 1–15 present in git history (head ba9b296 before this work). Task 15 exists: ledger, reply slots, disclosure, decision 0021 (Proposed).

## Discrepancies
See `docs/handoff-discrepancies.md`.

## Not done in this audit
A full line-by-line read of core and research was not performed; this audit covers the orchestrator surface read for Task 16 and the suite results. Independent hand recomputation of the §5 arithmetic is covered by existing golden tests, not re-derived here. Treat this audit as partial.

## Risks
Wrong-slot limitation (0021); leg aliases unlabelled (core-gaps.md); 0021 needs approval before any live provider; assumed placeholder numbers (0017–0019).

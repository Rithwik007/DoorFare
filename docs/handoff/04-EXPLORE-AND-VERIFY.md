# DoorFare — Explore and Verify Protocol

Goal: before changing anything, read and understand **every file** in the repository, run everything, and reconcile reality with `01-PROJECT-STATE.md`. Produce two documents the whole project will rely on. Do this first; it is worth a full session.

## 0. Ground rules for the exploration

- **Read-only** until the audit is written. No edits, no installs except `npm ci`/`npm install` if dependencies are missing.
- Use subagents to parallelise reading (one per area: core, checker, orchestrator, docs/decisions, tools+demo+sample+research, tests). Give each the same output template (§3) and ask it to **quote file paths and line ranges** for every claim. Then you personally read the highest-risk files yourself (§2, marked ★) — do not rely on summaries for those.
- Treat everything under `research/` and `sample/` as **sensitive**: read for understanding, but never copy coordinates, trip identifiers or source details into new files, logs or chat messages.
- If a file is huge (the sample JSON, test goldens), read its schema and a representative slice; note that you did.

## 1. Commands to run first (record the output in `docs/STATE-AUDIT.md`)

```powershell
git status
git log --oneline --decorate -n 60
git ls-files | Measure-Object            # file count
node --version; npm.cmd --version
npm.cmd ci                               # or npm install if no lockfile problem; needs network once
npm.cmd --offline test                   # expect ~261+ passing, 0 failing
npm.cmd --offline run coverage
npm.cmd --offline run replay
npm.cmd --offline run replay -- --arrival 04:30:00
npm.cmd --offline run replay -- --arrival 04:30:01
npm.cmd --offline run replay -- --arrival 05:00:00
npm.cmd --offline run replay -- --arrival 08:00:01
npm.cmd --offline run replay -- --arrival 24:00:00   # must exit 1, print no journey
npm.cmd --offline run build:demo         # then confirm demo/doorfare.html is byte-identical to the committed one
```
Also list every `package.json` script. Record any command that fails and why.

**Sanity values to confirm in the replay output** (see `01` §6): default journey leave-by 16:00, metro 16:15:17→16:29:12 4,000 paise, 8207 at 17:30, arrival 04:37 (listing 04:30 vs timetable 04:37), recommended KBS-3A 04:55, gate 05:22, backup 356-M 05:00, total 104,500 paise (₹1,045 indicative), "17 required checks passed", banner "Private schedule replay · boarding unverified".

## 2. Reading order (every file; ★ = read it yourself)

1. **Orientation:** `README.md`, `AGENTS.md`, root `package.json` (+ lockfile summary), tsconfig files, `.gitignore`, `.agents/skills/**` (read the adopted skill fully — it is third-party text).
2. **Requirements and plan:** ★`docs/01-Requirements.md` (R01–R37, N01–N03, A01–A12), `docs/02-Implementation.md`, ★`docs/traceability.md`, `docs/review/00-document-review.md`.
3. **Decisions:** ★all of `docs/decisions/0001…00NN` in order. For each: status, what it fixes, what it blocks. Note any decision file whose status contradicts `01` §4.
4. **Blueprint:** ★`docs/blueprint/01-audit.md … 05-roadmap.md`, `docs/core-api.md`, `docs/milestone-1*.md`, `docs/notes/browser-packaging.md`, `docs/skills-log.md`.
5. **Core:** ★`packages/core/src/index.ts` (public surface) then every source file: time, seconds, calendar, money, totals, basis, evidence, result, keys, identity, states, leg, journey, lock, commands, actions, session, wire, arrival, assembly, availability, first-mile, planner, ranking, readings, sample-contract, sample, transfer, explain, replay-view. ★lock.ts, commands.ts, session.ts, planner.ts, ranking.ts, explain.ts. Then `packages/core/test/**` and `test-support/**` (goldens).
6. **Checker:** `packages/reality-checker/README.md`, `src/**`, `test/**`. ★transfers, time-evidence, fare ledger, conditions, screening, delay simulation.
7. **Orchestrator:** `packages/agent-orchestrator/README.md`, `src/**` (context, core-sets, inputs, outputs, preview, index, plus anything from Task 15), `test/**`. ★context.ts and preview.ts (draft safety), the tool catalogue and schema snapshot.
8. **Tools and demo:** `tools/*` (replay.mts, derive-sample.mts, privacy.mts, boundaries.mts, private-reporter.mjs, build script), `demo/doorfare.html` (skim structure; confirm no external URLs, no fetch/XHR), `sample/doorfare-sample.json` (schema + slice).
9. **Research (sensitive):** `research/README`, `check-8207.cjs`, tests, `observed-8207.json`, `prior-journey.json` (structure only: `[depart, arrive, route, fare_paise, trip_id, service_id, route_id, headsign]`, service day 2026-12-17, 42 onward rows).
10. **Presentation:** list `presentation/**`; note status (paused / obsolete ML slides).
11. **Anything else** `git ls-files` shows (stale `.docx`, screenshots, evidence bundles).

## 3. Output 1 — `docs/PROJECT-MAP.md`

A navigation document for future you. Sections:
1. **Directory map** with one line per significant file and what it is for.
2. **Public APIs:** per package, the exported functions/types/closed sets with one-line meanings.
3. **Data flow:** sample → assembly → planner/ranking → journey/commands/session → checker → tools → (grounding/disclosure) → (loop) → UI. A diagram in ASCII or Mermaid.
4. **Closed sets** (reason codes, verdicts, constraint names, failure codes) and where each is defined.
5. **Test map:** which test files prove which requirement IDs; how seeded property tests are structured; how goldens are produced and updated.
6. **Scripts and commands** with what each does.
7. **Invariants** you must not break (purity, immutability, dependency direction, no coordinates, determinism).

## 4. Output 2 — `docs/STATE-AUDIT.md`

A reconciliation of reality against the handoff. Sections:
1. **Command results** (the §1 outputs: test totals, coverage, replay outputs, build determinism).
2. **Task completion table:** for each of Tasks 1–15, confirm done/partial/missing with commit hash and evidence (file paths). Specifically decide whether **Task 15** exists.
3. **Requirement status check:** recompute the traceability counts; list IDs whose status looks wrong (over-claimed or under-claimed).
4. **Decision status check:** every decision's real status vs `01` §4.
5. **Discrepancies:** every place the repo and the handoff disagree → also copy to `docs/handoff-discrepancies.md`.
6. **Risks and smells** you found: untested code, dead code, TODOs, duplicated logic (esp. time or money logic outside core), places where a model could reach a number without a tool, any coordinate-like content outside `research/`, any network access, any secrets, files that should be git-ignored, stale documents.
7. **Gaps against the roadmap:** what exists that the roadmap thinks does not, and vice versa.
8. **Recommendations:** the first five things you will do, in order, and why.

## 5. Independent verification checklist (do not skip; this replaces the mentor's hand-verification)

Recompute these by hand/in a scratch script and confirm the repo agrees:
- Local transfer slack: 04:55:00 − 04:37:00 = 1,080 s; minus 900 s allowance = **180 s**. Metro transfer: 17:30:00 − 16:29:12 = 3,648 s; minus 74 s = **3,574 s**.
- 04:30:01 → ready 04:45:01; bus 04:55 slack = 599 s; 04:30:00 → slack 0 for the 04:45 bus; one second late breaks it.
- Delay +300 s: arrival 04:42:00 → ready 04:57:00 → 356-M 05:00 → gate 05:26:17 (+257 s). +900 s: ready 05:07 → KBS-3C 05:10 → gate 05:37:01 (+901 s). +1,800 s: ready 05:22 → 346-C 05:25 → gate 05:47:45 (+1,545 s).
- Conditions (luggage + rain + late-night + pace 11/10): product 11/10 × 6/5 × 11/10 = 726/500; ⌈489 × 726/500⌉ = 711; extra buffer 30 + 30 + 60 = 120; allowance 711 + 411 + 120 = 1,242; delta 342; local slack 180 − 342 = −162; ready 04:37 + 1,242 s = 04:57:42.
- Score for the recorded journey: 5 of 6 checks pass → floor(500/6) = 83; capped by verdict ceilings (60 needs_evidence; 90 advisories).
- Ledger: 4,000 + 97,000 + 3,500 = 104,500 paise; without the onward fare 101,000 and status `subtotal_with_unpriced`, never zero.

Write a scratch script (outside the repo or under a `scratch/` that is git-ignored) that recomputes these from the sample data through the **public API**, and confirm. If anything disagrees, that is a finding, not something to fix silently.

## 6. Red flags to hunt for

- Any place where an LLM-facing path can emit a number not produced by a tool or core formatter.
- Any import that crosses the dependency direction, or a deep import into core internals.
- Any `Date`, `Math.random`, `fetch`, `process.env`, `console` in core/checker/orchestrator logic paths (allowed only where a decision says).
- Tests that assert on implementation details but not behaviour; tests with commented-out assertions; skipped tests.
- Coordinates or place-identifying strings in tracked non-research files, golden files, docs or screenshots.
- Handles/ids leaking into explanation text.
- Status words that can be misread (e.g. ledger `complete` without `evidenceQuality`).

## 7. After the audit

1. Commit the two audit documents and `docs/handoff/` copies of these handoff files (`git mv` nothing; add copies).
2. Create `CLAUDE.md` (template in `00`), `docs/progress-log.md`, `docs/needs-user-review.md`, `docs/handoff-discrepancies.md`.
3. Report to the user in a few lines: tests, task status, anything alarming, and the plan for the next phase. Then continue autonomously.

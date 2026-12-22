# DoorFare — Architecture, Domain Rules and Contracts

A digest of decisions 0001–0019. For exact wording and edge cases, read the decision files; this is the map. If this file and a decision disagree, the decision file wins.

## 1. Architecture in one picture

```
apps/web (React+Vite+Tailwind)        [Milestone 4]
   │  talks to
   ▼
packages/agent-orchestrator           tools (Zod), grounding ledger + slots, disclosure filter, loop,
   │                                  provider adapter (OpenAI-compatible), confirmation, memory port
   ├──► packages/reality-checker      transfers, evidence resolution, fare ledger, conditions, screening/score, delay simulation, progress engine (M5)
   ├──► packages/storage              repository interface, in-memory + SQLite (command sourcing)  [not yet created]
   ▼
packages/core                         pure deterministic engine (time, money, evidence, journey, locks, commands, planner, ranking, explanations)
```
Allowed dependencies: apps → orchestrator → {checker, storage} → core. Core imports nothing. Checker imports only core's **public entry**. Orchestrator may import core, checker, storage, `zod`, and `node:`-prefixed built-ins. No package imports from `apps/`. Third-party imports allowed only where a decision says. Enforced by `tools/boundaries.mts` (scans static, dynamic and type imports; proven with fixture-text tests). Extend its rule table when adding packages.

## 2. The ten modules (decision 0008) and where they live

| # | Module | Type | Where | Status |
|---|---|---|---|---|
| 1 | Central supervisor orchestrator | LLM agent | orchestrator | tools done; loop = Task 16 |
| 2 | Two-tier memory (hard state exact; experiential via Hindsight) | storage | storage + memory port | not started |
| 3 | Multimodal door-to-gate routing core | deterministic | core | built (one corridor) |
| 4 | Commitment-lock replanner | deterministic | core (+0014) | locks built; disruption replanning not |
| 5 | Multi-source truth arbiter | deterministic | core + checker | later-of-two arrival rule + conservative resolver built |
| 6 | Transfer-cliff simulator | deterministic | checker | built |
| 7 | Context/friction modeller | deterministic | checker | built (conditions with assumed numbers) |
| 8 | Honest fare ledger | deterministic | core + checker | built (indicative only) |
| 9 | Reality checker (feasibility gate) | deterministic | checker | built (8 checks + score) |
| 10 | Disruption sentinel and one-tap rescue | event-driven | orchestrator + checker | not started (Tasks 19–20) |

Only #1 is an agent. The others are deterministic tools it calls. Hindsight is an external memory product behind `MemoryPort`.

## 3. Domain rules digest (decisions 0002, 0003, 0005, 0006)

- **Money:** integer paise. Totals through core's money/totals; no floats; rupee display via core's formatter (₹1,045 = 104,500 paise).
- **Time:** service day plus unbounded integer seconds (28:37 = 103,020 s = 04:37 next day). Display zone Asia/Kolkata fixed +05:30. Years 0001–9999; hours unbounded in storage; canonical decimal strings for seconds in wire formats; `Seconds` is BigInt-wrapped. Edit parser validates real calendar days (2100-02-29 must be rejected).
- **Transfer feasibility:** feasible iff departure ≥ arrival + allowance (equality qualifies; one second short fails). The allowance **includes** the walk; never add the walk twice. First-mile leave-by is computed as scheduled departure − allowance − walk (16:15:17 − 900 − 17 = 16:00:00). First-mile is **not** a transfer record (D52).
- **Source conflicts:** later of two approved arrival sources wins (operator listing 04:30 vs static timetable 04:37 → 04:37). For departures, the conservative bound is the **earlier** reading. Unknown ages carried and flagged; optional caller-supplied max age marks readings stale.
- **Ranking (D10):** (1) earliest gate arrival, (2) fewer changes, (3) strictly cheaper (compared across the whole tied group), (4) latest leave-by. Backup = rerun excluding the primary trip.
- **Weekday mask:** both orientations must agree (Thursday = bits 3 and 4). Scenario edits never enter committed legs. Privacy filter applies on outputs.
- **Locks:** immutable once set; no unlock command; a lock freezes the whole service and original departure. Only walks may omit a cost component; a non-walk leg with no fare is **unpriced**, never zero.
- **Idempotent command table (D12), checked in this order:** (1) invalid payload; (2) same key + same payload → replay stored receipt; (3) same key + different payload → conflict; (4) stale revision; (5) invalid action or lock violation; (6) valid → apply. Receipts (including rejected ones) are kept for the session and must be restored by replay.
- **Wire/serialisation:** `Session` is not serialisable; persistence = ordered command log + receipts, rebuilt through the pure core.
- **Evidence labels** carried per value: kind (scheduled / estimated / observed / published), source reference, age (or "age unknown"). Fare quality: `indicative_only` (no fare is "verified" without approved matching proof — decision 0016).

## 4. Reality-checker contracts (Tasks 9–13)

All outputs: plain data, deeply frozen, deterministic, JSON-serialisable, no coordinates, no private references, no free-text numbers, closed-set reason codes exported for reuse by Zod schemas.

- `transferRecords(journey)` → ordered boarded-change records: ids, arrival/departure instants (service day + seconds), allowance, walk (counted once), signed slack, feasibility flag (from core), evidence labels, latest missed departure. Two records on the recorded journey.
- Time evidence: `resolveTime(readings, 'arrival'|'departure', maxAge?)` → bound, readings used, disagreement seconds, reason (`single_source`, `sources_agree`, `disagreement_conservative_bound`, `no_evidence`); `resolveRecordedArrival()`.
- `fareLedger(journey)` → per-leg classification (`verified`/`estimated_range`/`unpriced`/indicative), totals, `status` (`complete`, `subtotal_with_unpriced`, `nothing_priced`) **and `evidenceQuality`** (`indicative_only` etc.) which every consumer must show next to the status. Reason codes: `indicative_exact`, `estimated_range`, `missing_fare`, `walk_no_cost` + rejection codes.
- Conditions (0017, **assumed placeholders**, rules are data): luggage ×11/10 +30 s; rain ×6/5 +30 s; heat ×11/10 +15 s; late-night +60 s (a supplied flag, never derived from the clock); pace multiplier range 1/1–3/2 (default 1/1; larger = slower); maximum combined multiplier 3/2; maximum extra buffer 120 s. Adjusted allowance = adjusted walk + adjusted buffer, never below the original; ceiling rounding; reason codes `no_conditions`, `applied`, `unsupported_condition`, `duplicate_condition`, `out_of_range`, `lowers_allowance`. Conditions are **supplied inputs**, never guessed.
- Screening (0018): checks `transfers_feasible` (hard), `locks_preserved` (hard), `time_evidence` (required), `terminal_cutoff` (required), `deadline`/`budget_cap`/`max_changes`/`max_single_walk` (hard, run only when supplied). Verdicts: `blocked`, `needs_evidence`, `admissible_with_advisories`, `admissible`, `no_checks`. Score = floor(100 × passed / run) capped by verdict: blocked 25, needs_evidence 60, admissible_with_advisories 90, admissible 100, no_checks 0; "high" ≥ 80; a high score never co-occurs with a hard failure or an unknown required check. **Acknowledged unknowns:** caller may acknowledge a named required check as unknown for a specific journey (explicit, never defaulted); status stays `unknown`, reason `acknowledged_unknown`, caps verdict at `admissible_with_advisories`; cannot acknowledge a failed check; hard-severity unknowns (e.g. budget with an unpriced leg) not acknowledgeable by default.
- Delay simulation (0019): default offsets 1, 300, 900, 1,800 s applied to the **inbound** arrival; first-break delay = slack + 1 (0 if already failing); fragile if slack ≤ threshold (default 300 s, assumed; zero slack always fragile); continuation from core's planner/retained options; codes `missing_continuation` ("none in the retained sample", never "services ended") and `continuation_unavailable_with_conditions` (not needed now since core exposes 42 onward options). Cross-validated against core's planner by tests (400 comparisons, zero mismatches).

## 5. Tool catalogue (Task 14, Zod 4.6.7)

Result envelope: `{ok:true, tool, data, reasonCodes}` or `{ok:false, tool, code, field}`. Failure codes (closed): `invalid_input`, `unsupported_request`, `internal_invariant`, `malformed_handle`, `unknown_handle`, `wrong_owner`, `stale_revision`, `scenario_not_committable`, `not_available_yet`. No exceptions escape. Strict objects (unknown keys rejected). Enums derived from exported closed sets (drift test). Handles are opaque and deterministic (monotonic counter + content hash via `node:crypto`), bound to owner and session. Every tool except `planJourney` requires a plan handle.

Implemented: `planJourney`, `explain`, `checkFeasibility`, `simulateDelays`, `listAlternatives` (includes zero-delay best continuation under conditions), `readItinerary` (read); `createJourney`, `lockLeg` (**draft only**: handle, exact command that would be sent, base revision, preview, screening; session revision unchanged). Pending: `replanUnlocked` (19), `acceptReplan` (20), `readPreferences`, `writePreference` (21). Tool catalogue with JSON Schemas (from Zod) is exported for provider adapters. Each tool description tells the model: only repeat values from returned data. Unsupported requests (another corridor/date/mode, coordinates, seat availability, bookings) return `unsupported_request`.

## 6. Orchestrator loop (blueprint 03)

Goal → plan → tool call → observe → iterate; max 8 iterations; on tool error: surface the closed code, never invent; if the model proposes a number no tool returned: reply withheld or replaced by the deterministic fallback; mutating tools need explicit human confirmation (R31): a one-use approval bound to owner, proposal content, evidence version, operation and base revision; refusal, silence, expiry, restart before acceptance or changed evidence invalidates it; recheck current revision and feasibility inside the write boundary; a lock records a declaration, never proof of boarding; never unlock or submit a booking; until atomic multi-leg commands exist a compound change stays a preview. Conversation turns are stored as records (blueprint 04).

## 7. Storage design (blueprint 04; decision 0013)

**Command sourcing** over snapshots: persist each accepted command and its receipt in order, **including rejected receipts** (before-create rejections and conflicts); rebuild by replay through the pure core; verify exact lock and receipt equality after restore. Entities: itineraries, command log with receipts, locks, conversation turns, preferences, experiential-memory entries (source, time, confidence). Repository interface so SQLite can later be swapped for PostgreSQL (hosted Hindsight needs PostgreSQL in deployment anyway). After a crash and restart: no lost accepted commands, no half-applied multi-leg edits, receipts intact; proven by Windows crash tests.

## 8. Privacy, disclosure and honesty

- No coordinates in tracked content or tool output (0009). `research/` holds private evidence with coordinates — untouched, repository private, rights review pending. A coordinate-free claim needs a separate approved migration.
- Disclosure (0010): deny-by-default allowlist; internal ids aliased; own start/destination place names aliased; fail closed; cloud off by default, enabled only by env on deployment, filter mandatory on every call (local too — one code path). The traveller's typed text is sent as typed (document it; scan for coordinate pairs). Hindsight's internal LLM calls fall under the same policy (state if enforcement is impossible for hosted Hindsight).
- Visible banner on every journey screen: **"Private schedule replay · boarding unverified"**. Unknown list: reporting cut-off, boarding rights, accessible path, seat availability, terminal cut-off. "No checkout total is known." Never show an unknown as zero.
- Explanations come from core's templates with reason codes: 14 reason codes in `explain.ts` (gate comparison, bus too early, earliest feasible chosen, later departure chosen, no feasible option, source disagreement later wins, scenario arrival, single source, arrival unavailable, connection unknown, backup available, no backup, fare summary, invalid arrival). Text is a pure function of facts.

## 9. Assumption tables (all labelled "assumed", pending the user's review)

| Where | Values |
|---|---|
| 0017 conditions | luggage 11/10 +30 s; rain 6/5 +30 s; heat 11/10 +15 s; late-night +60 s; pace 1/1–3/2; caps 3/2 and 120 s |
| 0018 score | ceilings 25 / 60 / 90 / 100; high band ≥ 80 |
| 0019 | fragility threshold 300 s; offsets 1, 300, 900, 1,800 s (R25) |
| Task 15 (to write) | literal allowlist, number words, slot syntax |

Never present these as measured or researched. Memory (Hindsight) may later tune only the bounded preference keys (buffer margin, walking pace).

## 10. Tooling facts

- `npm.cmd --offline test` runs everything (core, checker, orchestrator, boundary tests, both TypeScript checks) with the private reporter `tools/private-reporter.mjs`. An empty reporter result must exit non-zero.
- `npm.cmd --offline run replay [-- --arrival HH:MM[:SS]]` — 17 mandatory checks, fails closed; invalid arrival exits 1.
- `npm.cmd --offline run build:demo` — writes `demo/doorfare.html` (deterministic).
- `npm.cmd --offline run coverage` — native Node coverage.
- npm install needs network once; then everything runs offline. Pin exact versions.
- TypeScript 5.9.3; `@types/node@24.10.1` dev-only; source tsconfig `types: []`, test tsconfig has Node types.

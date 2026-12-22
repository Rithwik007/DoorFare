# DoorFare handover at Task 15

Sections A–I describe the tagged snapshot. The post-freeze note at the end records two separate commits made during preparation.

The frozen tree contains the standalone replay, the reality checker, local tool contracts, a conversation fact ledger and offline disclosure checks. No provider is enabled. The tag predates Task 16. Keep the backup private. It includes the original research history.

## A. Git snapshot

- Repository `C:/Rithwik/Projects/DoorFare` on `master`. Local tag `handoff-2026-12-22` points to `ba9b29662e95b2835bad12a9782d56a61e3851eb`. No push.
- `git bundle create C:\Rithwik\Projects\DoorFare-handoff.bundle --all` saved all 68 commits through the tag. `git bundle verify` reported “The bundle records a complete history.” HEAD, master and the tag all resolve to the same commit in the bundle.
- Size **1,346,426 bytes**. SHA-256 `9D836B718C990B21ABEF45072A9FEF7AF9C271C3376C06D57551B9946D55D0F6`.
- Tracked files and index were clean at freeze. The eight existing untracked files in section F remain local by instruction. The bundle excludes them, ignored output and this subsequent report. The documentation commit for this report is titled `Add Codex state report for handover`. Read its hash in the working repository with `git log -1 --format="%H %s" -- docs/handoff/codex-state-report.md`. A commit cannot include its own final hash here.

### Full history through the freeze

Oldest first, full hashes and subjects from Git.

```text
fd092084adaca1e8581c874ce46d56ca3db91b0f Baseline: initial DoorFare decision record and research
7ac0871e457ffd1aeaea5f787353131e2fef7e2f Document DoorFare engineering rules and offline milestone
63e050a6fadfdb3d8f2568f13eb8c5d199361607 Audit milestone scope, evidence limits and acceptance gaps
d5abb44733f2bcc04a7af6e1d8db326857b0c75c Map all 31 requirements and acceptance cases to evidence and future tests
2c7b3fd29e6fab7a6b38554582b288ce9a3dc06a Compare three offline stack options and the cost of OpenTripPlanner
10278912eda287707a3fa29cb5bf8ab8f268cbec Log tooling review and pin a project-local verification checklist
b8e4f401a5a26c8c5f3fab38215e582a44249d9d Accept the offline TypeScript stack and define Stage 1 and 2 rules
6e0dfad062955eb79be560c02f6aafe77b4d0911 Define three disconnected milestone checks and their requirement coverage
88b53637614336433dee7b4ed89de96d013925b7 Scaffold a pure TypeScript core with a native offline Node smoke test
562a2a0b5a2682d2924e64a902431704317e68eb Align the working rules, coverage matrix and tooling log with Milestone 1
94e911ad6027d01217f1aebed7c5c4afb063e352 Validate service days, elapsed seconds, transfers and UTC observations
48f8a54c969ea3620c274b166cc1466936077990 Validate integer paise and preserve incomplete and estimated fare totals
af9af95dc57e1bf81da7843fcd754bcbe779a14f Attach source evidence and calculate explicit and combined ages
f18b71c5d2ece5021af8e1c7be75d449f45316f3 Validate edit dates at runtime and check exact rendering boundaries
e8e7ae391155379acfdb627e8013a683a7d3223f Record value boundaries and document the public core API
f960989e97b7218007d303b08d18481856e1f94d Mark four value-type requirements in progress without changing milestone scope
b30a8530cf302a48bb83c9179ebab6162525f927 Document offline file trials with TypeScript and Node stripping
579fddd480b02cc8d46eb8a1507761e4bdca5f66 Separate Node test declarations from the browser-safe source check
b6195d611fa40e2646450bff371e0ef0e57076e5 Validate opaque IDs and reviewed place keys at runtime
92e18fda27aad0cb19bcc71d9e5784583a51415c Distinguish complete transit identities from pinned incomplete references
4a7bed0bf6f37c95f8916ac718a1bc4e9df59d22 Validate connected versioned journeys, leg costs and independent state records
9a266669889dc4da88554beff43ed44b8231e146 Freeze explicit reservations and verify each field of a lock snapshot
62270b4056cb83e09a977776884e1d3184af3265 Process immutable revisioned commands with replay-safe receipts and read-only previews
2bf73a55e23998d2b99a3280ca57e725417c12fe Keep hypothetical inputs out of legs and receipt deferred lock rejections
9ae001f794f734993407590e2a1d84cadd4b7f32 Record journey, lock and retry decisions and the Stage 1 core API
060f72188f06174f05fb31746cee700e1acac9ab Track five partial Stage 1 requirements and pending replay checks
723faf572d0f22a99a9c56390d141440f810425c Derive and validate the private pinned sample and filter offline test diagnostics
e7bd74f47060b1fffb650ddb3f29c699f076aff2 Check Gregorian weekdays and both mask orientations for the retained Thursday
36d1b8851cc3da0fb084874b1de163c49ef0767a Calculate feeder margins and isolate the passenger scenario from dated schedules
299d43908c748affee731e85da7ff349d0d6c256 Rank complete gate arrivals, explain transfer exclusions and assemble the recorded journey
402f1038ac789dccabce14ee1db34908b536a77c Guard approved arrival records, privacy diagnostics and deterministic transfer selection
6ac65d942a26060ef695135937a368d88335dde6 Fail closed on missing test diagnostics and exercise remaining input boundaries
b28e64b0375b0d435032fb79245d87afac25d238 Document the sample calculation, evidence limits and nine partial requirements
96fa3ecb46b780b1dc8d573f734efd682b874947 Explain source disagreement, missed connections and indicative fares in the shared core
74264c80c8cefca2f77410886d48ed80ba1c0498 Run the offline replay only after both required test families pass
b3c890dd6bebcafb64a21788e8de6ac6dbf6cefe Verify each milestone clause against named R16 and A05-core checks
9fd48784041fb28c3e3875c5d30cba231a495a7e Pin reviewed replay text and verify real commands with a forced mandatory failure
5f5ae701f69d094a3eadada731bddec0ebd12bbe Document Check 1, source labels and milestone-only coverage
fd9b1ed8653344cc65eb0df147e602de35a1a85c Generate the guide proposal facts from a passing suite and the pinned planner
90d5cd2f91cced46d6a6c6098edb9f36ffa88e91 Run the private planner in offline Chrome and verify transfer changes
7b5f5eb4fcffda98506477be96978e6081f65af5 Present a 16-slide approval talk with an offline planner and linked technical appendix
3ebbc56c99c7b277702afcfb16a132d80048f6ed Build an editable PowerPoint with linked sections and three offline fallbacks
40d8b221605787a32740dbb9edbcf28cadc959a7 Export the 40-page proposal and the one-page A4 guide brief
240810397c2ce7f68a403513bd92f7a5e927abf7 Map slide evidence and prepare the timed script, title choices and questions
9aee4730a76414075d2c45174aab1aad23f6cf18 Document how to present and reproduce the offline checks
b0df22aba680a4a3ac2da525d53ee409bc3caf9b Archive the original long proposal and its supporting files unchanged
6c2ca0675ae598eee006be53847a679f81b8ade6 Present DoorFare for title approval in six editable slides and a matching PDF
249e02f790f9bdb8883af1ce0fe17dd1d5c55abd Present the proposed agentic trip planner and verified transit example
b885cd93d7b47d133f5a3eb55db0b090417082bd Render offline trip explanations from typed facts and closed reason codes
fe89c0b604a68315721c7a307c6ac2659c512bd3 Record the DoorFare neuro-symbolic direction, requirements and four milestones
4eedc70557e04c472aeb96ceab9982d2c37aa6c6 Audit DoorFare and propose the Milestones 2 to 4 blueprint
39622dd2b3f70dce54c24fd5cc26766ac018a6c8 Accept decisions 0009-0013 and update roadmap
c77021bf0105c8197c5c4b73d985065da2e49f5c Deliver Milestone 1 offline browser demo
7806ab9c859fa0d3bef6dbe018fc315b06ee93cc Record offline Chrome edit and cold restart checks
cec542fcdc58235702aa6848f4c941a5c7b6acc3 Confirm Milestone 1 browser checks
cbfe84629493f5ef55f1939933657abe5827c97c Plan progress tracking and slack reporting
bb87dcacf68dfb217d68057f12f6466fc36741cc Add reality-checker package with ordered transfer records
6e94f43a6ef04b5b5f32501bfe8f2c5d6bbdc3f7 Resolve conservative arrival and departure bounds from dated evidence
5130e336a995a63050262402c8e7b41927e38109 Separate indicative fares, estimates and missing costs in the evidence ledger
bc09d665fd9b463d7fbfec1d4ab23541f819a4f0 Make ledger evidence quality explicit
c85309ca604518bdf8b24eb2d9a514a9d9b57370 Add transfer conditions and walking pace adjustments
7815ceaa194367711a54f195d2416d56213a3f1f Accept decision 0017 assumed placeholders
e6e1d5eb6db3320a9bbd0c4e8094ad59a135fe99 Add candidate screening and feasibility score
eddba5a29688ba2440fcd83eb259cd62b5401c98 Accept decision 0018 and add acknowledged unknowns
bc166dcad1f420b0f501efb487a9173a610b4dc7 Add independent delay simulation
c3d556e947cb1cad067b4f9090937a0bde762695 Accept decision 0019 assumed fragility threshold
a38c6df2b420ee0c2519cc4d12f491dc3b4e0f53 Add agent-orchestrator tool layer with Zod contracts
ba9b29662e95b2835bad12a9782d56a61e3851eb Ground replies in current tool facts and gate provider disclosure
```

## B. Tests and scripts

Both commands ran from the root with the installed dependencies and returned exit code 0. These are the handover runs before writing this file. Durations belong to those runs.

### `npm.cmd --offline test`

```text
ℹ tests 275
ℹ suites 0
ℹ pass 275
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 43360.2683
```

### `npm.cmd --offline run coverage`

```text
ℹ tests 275
ℹ suites 0
ℹ pass 275
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 71259.3335
ℹ file                  | line % | branch % | funcs % | uncovered lines
ℹ all files             |  99.87 |    94.66 |   99.78 |
```

The summary omits the file rows. The only uncovered lines reported were in `packages/agent-orchestrator/src/disclosure.ts` (117–118) and `packages/agent-orchestrator/src/index.ts` (152–153 and 188–189). The report measures package source files. It does not measure the tools, research script or browser interaction.

### All npm scripts

- `package.json` has four scripts.
- `packages/agent-orchestrator/package.json` has no scripts.
- `packages/core/package.json` has no scripts.
- `packages/reality-checker/package.json` has no scripts.

| Script | What runs |
|---|---|
| `build:demo` | Type-check the demo, then generate the standalone HTML with the embedded sample and core. |
| `replay` | Require the mandatory replay checks, then print the private sample result as text or JSON, with an optional arrival edit and an output privacy check. |
| `test` | Run the three source checks, three test checks and demo check in sequence, then Node test discovery with the private reporter. |
| `coverage` | Run Node tests with the same reporter and native coverage restricted to packages/*/src/*.ts. This script does not run tsc. |

## C. Decision register

All 20 files in `docs/decisions/`. Status text includes the original Markdown. Where the file lacks a Status line, the opening text is explicitly identified.

| Number | File and title | Exact Status line |
|---|---|---|
| 0001 | [Technology stack for DoorFare](../decisions/0001-technology-stack.md) | `**Status** — accepted` |
| 0002 | [Domain rules for the first offline journey](../decisions/0002-domain-rules.md) | `**Status** — accepted for Stages 1–2, 17 December 2026. Provisional rules below are executable defaults for the private replay. They make no assertion about operating conditions. Revisit a rule in a new numbered decision when its evidence changes.` |
| 0003 | [Core value boundaries](../decisions/0003-core-value-types.md) | `**Status** · Applied in Task 3 for the private offline milestone. This record refines [0002 D04, D05, D08 and D09](0002-domain-rules.md) without changing their arithmetic or authorising a provider lookup. [Core API](../core-api.md) lists the exact wire formats.` |
| 0004 | [Separate compiler environments for source and tests](../decisions/0004-test-typing.md) | `**Status** · Accepted for Task 4. The browser-safe source check remains first and unchanged.` |
| 0005 | [Journey contracts and session safety](../decisions/0005-journey-contracts.md) | `**Status** · Applied in Task 4. This record refines [D03, D11 and D12](0002-domain-rules.md) and [D17–D20](0003-core-value-types.md) for the private, in-memory milestone. All examples in the new tests are synthetic. [Core API](../core-api.md) specifies the wire fields and failure codes.` |
| 0006 | [First journey calculation](../decisions/0006-first-journey-calculation.md) | No Status line. Opening text — `**Applied in Task 5** · Private sample v1. This implements [D01–D10](0002-domain-rules.md) under the [value types](0003-core-value-types.md) and [journey contracts](0005-journey-contracts.md). One adult, fixed endpoints, Asia/Kolkata. Identity, schedule and fare approval here applies only to this offline comparison.` |
| 0007 | [Replay and explanations](../decisions/0007-replay-and-explanations.md) | No Status line. Opening text — `**Task 6 · Milestone 1, Check 1**. [Check 1](../milestone-1.md) uses the [pinned calculation](0006-first-journey-calculation.md) and [mandatory test audit](../milestone-1-coverage.md). Browser delivery and offline restart are still pending.` |
| 0008 | [Neuro-symbolic direction](../decisions/0008-neuro-symbolic-direction.md) | `**Status** · Accepted on 19 December 2026. This decision changes the plan. It authorises no installation, data transfer or implementation.` |
| 0009 | [Coordinate boundary](../decisions/0009-coordinate-boundary.md) | `**Status** — Accepted by Rithwik on 20 December 2026.` |
| 0010 | [Local development and configurable model providers](../decisions/0010-model-disclosure.md) | `**Status** — Accepted by Rithwik on 20 December 2026, with the Task 8B amendment. This approves the design. Implementation and the manual trial belong to Task 16b.` |
| 0011 | [Hindsight behind MemoryPort](../decisions/0011-experiential-memory.md) | `**Status** — Accepted by Rithwik on 20 December 2026, with the Task 8B amendment. Task 21 owns implementation. No service is required by the replay.` |
| 0012 | [Web workspace and disconnected calculation](../decisions/0012-web-framework.md) | `**Status** — Accepted by Rithwik on 20 December 2026.` |
| 0013 | [First durable store](../decisions/0013-hard-state-database.md) | `**Status** — Accepted by Rithwik on 20 December 2026.` |
| 0015 | [On-device tracking boundary](../decisions/0015-on-device-tracking-boundary.md) | `**Status** — Proposed on 20 December 2026. Takes effect only after Rithwik approves it. P1 records that decision. Only the Milestone 5 tracking work is gated. Task 9 and all of Milestone 2 can proceed with supplied inputs. Decision 0014 remains reserved for Task 19.` |
| 0016 | [Evidence age and indicative fares](../decisions/0016-evidence-policy.md) | `**Status** · Applied to the offline checker in Task 10, 21 December 2026. No checkout verifier or new evidence source is authorised.` |
| 0017 | [Supplied transfer conditions and walking pace](../decisions/0017-transfer-conditions.md) | `**Status** · Accepted by Rithwik as assumed placeholders for later tuning. All numbers remain labelled assumed.` |
| 0018 | [Feasibility verdicts and score bands](../decisions/0018-feasibility-score.md) | `**Status** · Accepted by Rithwik. Amended in Task 13 to cover explicit acknowledgements. The ceilings and high-score threshold are assumed placeholders. They have no empirical calibration.` |
| 0019 | [Independent transfer delays and fragility](../decisions/0019-independent-delays.md) | `**Status** · Accepted by Rithwik. The 300-second fragility threshold remains an assumed placeholder.` |
| 0020 | [Local tool contracts](../decisions/0020-local-tool-contracts.md) | `**Status** · Applied in Task 14. Checked 2026-12-21.` |
| 0021 | [Local facts, reply slots and disclosure](../decisions/0021-fact-slots-and-disclosure.md) | `**Status** · Proposed. Task 15 exercises the candidate policy offline. No provider has been enabled.` |

- **0014 is unwritten.** Decision 0015 explicitly reserves the number for Task 19.
- **0016** sets conservative time bounds (latest usable arrival, earliest usable departure), makes unknown age visible and separates indicative money from verified checkout evidence. A complete ledger can still have no verified total.
- **0020** defines eight local Zod tools, generated input schemas, owner/session-scoped handles and revision-bound drafts. The tool layer can preview creation and locking. It cannot apply a command.
- **0021** proposes conversation-scoped facts, slot-based replies, deterministic fallback and a strict outbound projection. Its broader field policy is exercised offline only. Acceptance of 0010 does not approve that expansion.

## D. Traceability

From the Status column of [the matrix](../traceability.md), counting each ID once. There are 52 rows (37 R, 3 N, 12 A), 51 active and one superseded. Completion here is limited to Milestone 1, including only the core of A05. No item is release complete.

| Status | Count | IDs in matrix order |
|---|---:|---|
| complete for Milestone 1 | 2 | R16, A05 |
| in progress | 23 | R01, R02, R03, R04, R05, R07, R09, R17, R18, R22, R23, R24, R25, R26, R27, R28, R29, R33, R34, R36, A01, A08, A09 |
| not started | 26 | R06, R08, R10, R11, R12, R13, R14, R15, R19, R20, R30, R31, R32, R35, R37, N01, N02, N03, A02, A03, A04, A06, A07, A10, A11, A12 |
| superseded | 1 | R21 |

## E. Package inventory

Each private workspace exports `./src/index.ts`. Names below are the public names from that entry point, grouped by the declaration file. Paths and line numbers in each package refer to its `src/` directory. The file lists include internal modules too. The two other test entries are `research/check-8207.test.cjs` and `tools/demo/demo.test.mts`.

### `packages/core/`

- `src/` (31 files) — `actions.ts`, `arrival.ts`, `assembly.ts`, `availability.ts`, `basis.ts`, `calendar.ts`, `commands.ts`, `evidence.ts`, `explain.ts`, `first-mile.ts`, `identity.ts`, `index.ts`, `journey.ts`, `keys.ts`, `leg.ts`, `lock.ts`, `money.ts`, `planner.ts`, `ranking.ts`, `readings.ts`, `replay-view.ts`, `result.ts`, `sample-contract.ts`, `sample.ts`, `seconds.ts`, `session.ts`, `states.ts`, `time.ts`, `totals.ts`, `transfer.ts`, `wire.ts`.
- `test/` (26 test files) — `arrival.test.ts`, `boundaries.test.ts`, `calculation-review.test.ts`, `calendar.test.ts`, `commands.test.ts`, `evidence.test.mjs`, `explain.test.ts`, `golden.test.ts`, `host.test.mjs`, `identity.test.ts`, `journey.test.ts`, `keys.test.ts`, `locks.test.ts`, `milestone-audit.test.ts`, `milestone.test.ts`, `money.test.mjs`, `planner.test.ts`, `ranking.test.ts`, `replay-integration.test.ts`, `replay-options.test.ts`, `review.test.ts`, `sample.test.ts`, `sequences.test.ts`, `structured-explanations.test.ts`, `time.test.mjs`, `tooling.test.mjs`.
- `test-support/` (9 files) — `assertions.ts`, `commands.ts`, `forced-replay-failure.ts`, `golden/0430.txt`, `golden/default.txt`, `identities.ts`, `legs.ts`, `sample.ts`, `support.mjs`.

**124 exports** across 69 functions, 52 types and 3 other values.

| Declared in | Functions | Types | Other values |
|---|---|---|---|
| `arrival.ts` | `resolveArrival` | — | — |
| `assembly.ts` | `assembleSample` | — | — |
| `availability.ts` | `checkCalendar` | — | — |
| `basis.ts` | — | `Basis` | — |
| `calendar.ts` | `daysBetween`, `parseDay`, `shiftDay`, `weekday` | `Day`, `Weekday` | — |
| `commands.ts` | — | `CommandError` | — |
| `evidence.ts` | `ageAt`, `combineAges`, `describeBasis`, `describeLabel`, `parseEvidence`, `parseLabelled` | `Evidence`, `EvidenceError`, `Labelled` | — |
| `explain.ts` | `arrivalError`, `comparePlans`, `explainArrivalError`, `explainBackup`, `explainConnection`, `explainPlan`, `explainSources`, `fareEquation`, `renderExplanation`, `sourceName` | `Explanation`, `ExplanationInput`, `PlanResult`, `ReasonCode` | — |
| `first-mile.ts` | `firstMile` | — | — |
| `identity.ts` | `identityKey`, `parseIncomplete`, `parseVerified`, `verifiedKey` | `Identity`, `IdentityError`, `Incomplete`, `Verified` | — |
| `index.ts` | — | — | `toolingReady` |
| `journey.ts` | `journeyTotal`, `parseJourney` | `Journey`, `JourneyError` | — |
| `keys.ts` | `parseJourneyId`, `parseLegId`, `parsePlaceKey`, `parseRequestId` | `IdError`, `JourneyId`, `LegId`, `PlaceKey`, `RequestId` | — |
| `leg.ts` | `parseLeg` | `Leg`, `LegError`, `Mode` | — |
| `lock.ts` | — | `Lock`, `LockError` | — |
| `money.ts` | `addPaise`, `formatAmount`, `parseAmount`, `parseComponent`, `parsePaise` | `Amount`, `Component`, `MoneyError`, `Paise` | — |
| `planner.ts` | `plan` | `Candidate` | — |
| `ranking.ts` | `rankPaths` | — | — |
| `readings.ts` | — | `Reading` | — |
| `replay-view.ts` | `renderReplay`, `replayView` | `ReplayView` | — |
| `result.ts` | — | `Result` | — |
| `sample.ts` | `parseSample` | `Onward`, `Sample`, `SampleError` | — |
| `seconds.ts` | `durationText`, `formatElapsed`, `parseElapsed`, `parseSeconds`, `roundWalk`, `seconds` | `Seconds` | `MAX_WALK_SECONDS` |
| `session.ts` | `applyCommand`, `newSession`, `preview` | `Response`, `Session` | — |
| `states.ts` | `parseReservation` | `Plan`, `Progress`, `Reservation`, `ReservationError`, `ReservationState`, `Tracking` | `defaults` |
| `time.ts` | `addSeconds`, `align`, `canTransfer`, `compareInstants`, `parseEdit`, `parseObservation`, `parseService`, `renderObservation`, `renderService`, `subtractSeconds` | `Observation`, `ServiceInstant`, `TimeError` | — |
| `totals.ts` | `parseTotal`, `strictlyCheaper`, `sumComponents` | `Total` | — |
| `transfer.ts` | `assessConnection` | `Assessment` | — |

#### Core states and reasons

| Set | Definition | Members |
|---|---|---|
| `Basis` | `basis.ts:4` | `estimated`, `missing`, `observed`, `published`, `scheduled` |
| `Weekday` | `calendar.ts:68` | `Friday`, `Monday`, `Saturday`, `Sunday`, `Thursday`, `Tuesday`, `Wednesday` |
| `Mode` | `leg.ts:20` | `intercity_bus`, `local_bus`, `metro`, `personal_lift`, `walk` |
| `Plan` | `states.ts:16` | `active`, `completed`, `draft`, `ended`, `saved` |
| `Progress` | `states.ts:17` | `alighted`, `approaching`, `onboard`, `skipped`, `upcoming` |
| `Tracking` | `states.ts:18` | `feed_matched`, `inferred`, `phone_location`, `timetable_only`, `unavailable` |
| `ReservationState` | `states.ts:19` | `cancelled`, `provider_verified`, `ticket_imported`, `unknown`, `user_says_booked`, `walk_up_intended` |
| `Reservation.state` | `states.ts:20` | `cancelled`, `ticket_imported`, `unknown`, `user_says_booked`, `walk_up_intended` |
| `Operation.op` | `commands.ts:13` | `create`, `replaceLeg`, `lockLeg` |
| `Response.outcome` | `session.ts:12` | `applied`, `rejected` |
| `Response.reason` | `session.ts:12–15` | `applied` or a member of `CommandError` |
| `Assessment.reason` | `transfer.ts:17` | `calendar_unverified`, `eligible`, `invalid`, `too_early` |
| `PlanResult.status` | `planner.ts:67` | `no_feasible`, `recommended`, `unresolved_arrival` |
| `unverified` | `planner.ts:19` | `reporting_cutoff`, `boarding_rights`, `accessible_path`, `seat_availability`, `terminal_cutoff` |
| `ReasonCode / Explanation.code` | `explain.ts:90–99` | `arrival_unavailable`, `backup_available`, `bus_too_early`, `connection_unknown`, `earliest_feasible_chosen`, `fare_summary`, `gate_comparison`, `invalid_arrival`, `later_departure_chosen`, `no_backup`, `no_feasible_option`, `scenario_arrival`, `single_source`, `source_disagreement_later_wins` |

`provider_verified` belongs to the state vocabulary. The current reservation parser defers it. `PlanResult` re-exports the plan result type from `explain.ts:12` under an alias.

#### Core failures

These are the literal unions in the signatures, including inherited errors. A plus sign denotes set union. A particular call may return fewer errors than its declared type permits.

| Set | Definition | Members |
|---|---|---|
| `TimeError` | `time.ts:8` | `day_format`, `day_range`, `day_shift`, `edit_format`, `elapsed_format`, `epoch_integer`, `hour_range`, `invalid_day`, `minute_range`, `observation_shape`, `second_range`, `seconds_finite`, `seconds_format`, `seconds_fraction`, `seconds_negative`, `seconds_type`, `seconds_unsafe`, `service_shape`, `underflow`, `walk_finite`, `walk_limit`, `walk_positive`, `walk_type` |
| `MoneyError` | `money.ts:19` | `amount_basis`, `amount_kind`, `amount_shape`, `basis`, `component_name`, `component_shape`, `components_type`, `inverted_range`, `missing_total`, `paise_finite`, `paise_fraction`, `paise_negative`, `paise_overflow`, `paise_type`, `paise_unsafe`, `scenario_basis`, `source_ref`, `subtotal`, `total_shape` |
| `EvidenceError` | `evidence.ts:11` | `basis`, `epoch_integer`, `evidence_shape`, `label_basis`, `label_shape`, `observation_shape`, `scenario_basis`, `scenario_time`, `source_ref` |
| `IdError` | `keys.ts:10` | `id_characters`, `id_empty`, `id_length`, `id_namespace`, `id_type` |
| `IdentityError` | `identity.ts:17` | `IdError` + `absent_fields`, `alight_position`, `board_position`, `day_format`, `day_range`, `day_shift`, `incomplete_identity`, `incomplete_shape`, `invalid_day`, `missing_alight`, `missing_board`, `missing_day`, `missing_direction`, `missing_operator`, `missing_route`, `missing_stops`, `missing_trip`, `stop_order`, `stop_sequence`, `verified_shape` |
| `ReservationError` | `states.ts:22` | `IdError` + `epoch_integer`, `observation_shape`, `provider_verification_deferred`, `reservation_shape`, `reservation_state` |
| `LockError` | `lock.ts:14` | `IdentityError` + `TimeError` + `already_locked`, `lock_departure`, `lock_mismatch`, `lock_required`, `lock_shape`, `lock_source`, `lock_state`, `lock_transit` |
| `LegError` | `leg.ts:27` | `LockError` + `MoneyError` + `ReservationError` + `EvidenceError` + `cost_required`, `identity_day`, `identity_endpoints`, `identity_forbidden`, `identity_operator`, `identity_required`, `leg_order`, `leg_shape`, `mode`, `progress_state`, `scenario_cost_forbidden`, `scenario_time_forbidden`, `tracking_state` |
| `JourneyError` | `journey.ts:14` | `LegError` + `disconnected`, `duplicate_leg`, `journey_legs`, `journey_order`, `journey_revision`, `journey_shape`, `plan_state` |
| `CommandError` | `commands.ts:19` | `JourneyError` + `command_shape`, `expected_revision`, `fresh_leg_required`, `invalid_session`, `leg_not_found`, `locked_leg`, `operation`, `preview_shape`, `replacement_id`, `request_id_conflict`, `revision_conflict` |
| `SampleError` | `sample.ts:11` | `sample_alias`, `sample_day`, `sample_fare`, `sample_identity`, `sample_intercity`, `sample_metro`, `sample_observation`, `sample_places`, `sample_provenance`, `sample_row`, `sample_shape`, `sample_time`, `sample_version`, `sample_walk` |
| `checkCalendar` | `availability.ts:7` | `calendar_unverified` |
| `firstMile` | `first-mile.ts:8` | `TimeError` + `invalid_sample`, `sample_walk` |
| `resolveArrival` | `arrival.ts:9` | `TimeError` + `arrival_sources`, `invalid_sample` |
| `assessConnection` | `transfer.ts:19` | `invalid_arrival`, `invalid_sample`, `transfer_walk_exceeds_allowance`, `underflow` |
| `rankPaths` | `ranking.ts:83` | `invalid_path` |
| `plan / replayView` | `planner.ts:67` | `TimeError` + `MoneyError` + `arrival_sources`, `invalid_arrival`, `invalid_path`, `invalid_sample`, `missed_feeder`, `missed_intercity`, `sample_walk`, `transfer_walk_exceeds_allowance` |
| `assembleSample` | `assembly.ts:28` | `CommandError` + `plan` + `no_recorded_path` |

`applyCommand` rejects an invalid session at the outer boundary. For a valid session, inspect `response.outcome`, `reason`, `replay`, `resultRevision` and `currentRevision` separately. A retry can return an older result revision.

### `packages/reality-checker/`

- `src/` (11 files) — `conditions.ts`, `constraints.ts`, `delays.ts`, `index.ts`, `ledger.ts`, `reasons.ts`, `rules.ts`, `score.ts`, `screening.ts`, `time-evidence.ts`, `transfers.ts`.
- `test/` (11 test files) — `acknowledgement.test.ts`, `boundaries.test.ts`, `conditions.test.ts`, `continuations.test.ts`, `delays.test.ts`, `ledger.test.ts`, `quality.test.ts`, `score.test.ts`, `screening.test.ts`, `time-evidence.test.ts`, `transfers.test.ts`.
- `test-support/` (2 files) — `evidence.ts`, `screening.ts`.

**39 exports** across 8 functions, 20 types and 11 other values.

| Declared in | Functions | Types | Other values |
|---|---|---|---|
| `conditions.ts` | `adjustTransfers` | `AdjustedTransfer` | — |
| `delays.ts` | `listContinuations`, `simulateDelays` | `DelayError`, `DelayOptions`, `DelaySeries`, `TransferSimulation` | `continuationCodes`, `defaultDelayOffsets`, `defaultFragility`, `delayKinds` |
| `ledger.ts` | `fareLedger` | `FareLedger`, `FareLine` | — |
| `reasons.ts` | — | — | `evidenceReasons` |
| `rules.ts` | — | `AdjustmentReason`, `Ratio`, `TransferRules` | `assumedTransferRules` |
| `score.ts` | — | `Check`, `CheckReason`, `Constraint`, `Screening`, `Verdict` | `constraintNames`, `defaultRequired`, `feasibilityReasons`, `feasibilityVerdicts`, `scoreBands` |
| `screening.ts` | `screenCandidates` | `ScreenCandidate`, `ScreeningPolicy` | — |
| `time-evidence.ts` | `resolveRecordedArrival`, `resolveTime` | `TimeReading`, `TimeResolution` | — |
| `transfers.ts` | `transferRecords` | `TransferRecord` | — |

#### Checker codes

| Set | Definition | Members |
|---|---|---|
| `evidenceReasons.time` | `reasons.ts:1` | `single_source`, `sources_agree`, `disagreement_conservative_bound`, `no_evidence` |
| `evidenceReasons.ledger` | `reasons.ts:1` | `indicative_exact`, `estimated_range`, `missing_fare`, `walk_no_cost` |
| `evidenceReasons.errors` | `reasons.ts:1` | `invalid_time_input`, `invalid_journey`, `inverted_range`, `paise_overflow`, `paise_unsafe` |
| `TimeResolution.event` | `time-evidence.ts:20` | `arrival`, `departure` |
| `FareLine.classification` | `ledger.ts:61` | `estimated_range`, `indicative`, `not_applicable`, `unpriced` |
| `FareLedger.evidenceQuality` | `ledger.ts:68` | `indicative_only`, `mixed`, `verified_only` |
| `FareLedger.basis` | `ledger.ts:68` | `estimated`, `indicative-mixed`, `missing`, `observed`, `published` |
| `FareLedger.status` | `ledger.ts:68` | `complete`, `nothing_priced`, `subtotal_with_unpriced` |
| `AdjustmentReason` | `rules.ts:29` | `applied`, `duplicate_condition`, `lowers_allowance`, `no_conditions`, `out_of_range`, `unsupported_condition` |
| `defaultRequired` | `score.ts:6` | `transfers_feasible`, `locks_preserved`, `time_evidence`, `terminal_cutoff` |
| `constraintNames / Constraint` | `score.ts:9` | `transfers_feasible`, `locks_preserved`, `time_evidence`, `terminal_cutoff`, `deadline`, `budget_cap`, `max_changes`, `max_single_walk` |
| `feasibilityVerdicts / Verdict` | `score.ts:12` | `blocked`, `needs_evidence`, `admissible_with_advisories`, `admissible`, `no_checks` |
| `feasibilityReasons / CheckReason` | `score.ts:15` | `transfer_holds`, `transfer_missed`, `missing_continuation`, `no_evidence`, `unsupported_condition`, `duplicate_condition`, `out_of_range`, `lowers_allowance`, `no_locks`, `lock_preserved`, `lock_changed`, `lock_missing`, `missing_lock_baseline`, `time_supported`, `disagreement_conservative_bound`, `acknowledged_unknown`, `cutoff_unknown`, `cutoff_met`, `cutoff_missed`, `gate_unknown`, `deadline_met`, `deadline_missed`, `missing_fare`, `range_crosses_cap`, `within_budget`, `over_budget`, `changes_allowed`, `too_many_changes`, `walk_unknown`, `walk_allowed`, `walk_too_long` |
| `Check.status` | `score.ts:48` | `fail`, `pass`, `unknown` |
| `Check.severity` | `score.ts:48` | `advisory`, `hard`, `required` |
| `delayKinds` | `delays.ts:14` | `holds`, `breaks` |
| `continuationCodes` | `delays.ts:15` | `not_needed`, `found`, `missing_continuation` |
| `DelaySeries.status` | `delays.ts:107` | `broken`, `feasible`, `missing_continuation` |
| `transferRecords errors` | `transfers.ts:70–71` | `plan` errors + `journey_mismatch` |
| `adjustTransfers errors` | `conditions.ts:86` | `invalid_transfer` |
| `ScreeningError` | `screening.ts:162–164` | `acknowledgement_check_not_run`, `acknowledgement_duplicate`, `acknowledgement_not_required`, `acknowledgement_not_unknown`, `acknowledgement_wrong_journey`, `invalid_screening_input` |
| `DelayError` | `delays.ts:24–26` | `transferRecords` errors + `duplicate_condition`, `duplicate_offset`, `invalid_threshold`, `invalid_transfer`, `lowers_allowance`, `offset_not_integer`, `offset_not_positive`, `out_of_range`, `unsupported_condition` |

`TimeResolution.reason` and `FareLine.reason` use the time and ledger lists respectively. Time resolution can return `invalid_time_input`. The other four evidence failures apply to the fare ledger. `Check.constraint`, `Check.reason` and `Screening.verdict` use the score lists. The default offsets are 1, 300, 900, 1800 seconds. `delays.ts:13` labels the 300-second fragility threshold assumed.

### `packages/agent-orchestrator/`

- `src/` (9 files) — `context.ts`, `core-sets.ts`, `disclosure.ts`, `index.ts`, `inputs.ts`, `ledger.ts`, `outputs.ts`, `preview.ts`, `reply.ts`.
- `test/` (4 test files and 2 fixtures) — `boundaries.test.ts`, `grounding.test.ts`, `recorded-payload.json`, `reviewed-fields.json`, `sets.test.ts`, `tools.test.ts`.

**25 exports** across 9 functions, 6 types and 10 other values.

| Declared in | Functions | Types | Other values |
|---|---|---|---|
| `context.ts` | `createContext`, `discardDraft`, `withSession` | `ToolContext` | — |
| `core-sets.ts` | — | — | `coreSets` |
| `disclosure.ts` | `buildPayload` | — | `disclosureCodes` |
| `index.ts` | `callTool`, `recordTool` | `ToolResult` | `failureCodes` |
| `inputs.ts` | — | `Args`, `ToolName` | `catalogue`, `inputSchemas`, `pending`, `sets` |
| `ledger.ts` | `makeAlias`, `resolveAlias` | `Fact`, `Ledger` | `registry` |
| `outputs.ts` | — | — | `outputSchemas` |
| `reply.ts` | `renderReply` | — | `replyCodes` |

#### Agent tools and failure codes

| Set | Definition | Members |
|---|---|---|
| `ToolName` | `inputs.ts:51–63` | `checkFeasibility`, `createJourney`, `explain`, `listAlternatives`, `lockLeg`, `planJourney`, `readItinerary`, `simulateDelays` |
| `pending` | `inputs.ts:65` | `replanUnlocked`, `acceptReplan`, `readPreferences`, `writePreference` |
| `failureCodes` | `index.ts:21` | `invalid_input`, `unknown_handle`, `malformed_handle`, `wrong_owner`, `unsupported_request`, `scenario_not_committable`, `stale_revision`, `not_available_yet`, `internal_invariant` |
| `recordTool rejections` | `index.ts:165–189` | `failureCodes` plus `invalid_scope` (the wrapper returns a string code) |
| `success reasonCodes` | `index.ts:41–44` | Core explanation codes, checker reasons, verdicts, delay kinds and continuation codes plus `draft_ready`, `itinerary_present`, `itinerary_absent` |
| `replyCodes` | `reply.ts:5` | `ungrounded_literal`, `unknown_slot`, `stale_slot`, `malformed_slot`, `empty_reply`, `scenario_slot_without_label` |
| `disclosureCodes` | `disclosure.ts:6` | `forbidden_field`, `coordinate_detected`, `private_reference_detected`, `payload_not_allowlisted` |
| `provider input` | `disclosure.ts:14` | `scripted`, `ollama`, `openai`, `groq`, `gemini` |
| `Fact.kind` | `ledger.ts:18` | `count`, `display_name`, `duration`, `instant`, `paise`, `reason`, `score`, `verdict` |
| `Fact.provenance` | `ledger.ts:18` | `adjusted`, `recorded`, `scenario` |

`core-sets.ts:3` mirrors `ReasonCode`, `Basis`, `Mode`, `ReservationState`, `Tracking`, `Plan`, `Progress`, `PlanResult` from core (only the status values for PlanResult). `inputs.ts:15` wraps core explanation codes and the checker lists as `explanation`, `constraint`, `reason`, `verdict`, `kind`, `continuation`. Constraint names validate the inputs separately from the success codes. `Fact.tool` uses the active tools. A failed envelope can name a pending tool or `unknown`. The field allowlist is `ledger.ts:74` and the success schemas start at `outputs.ts:120`.

## F. Working directory

At the tagged revision Git tracked 207 files. These are the root entries including hidden directories, with each immediate child. Directory names end in a slash.

| Root entry | Immediate children | State |
|---|---|---|
| `.agents/` | `skills/` | Tracked advisory checklist and licence inside skills/. |
| `.git/` | `COMMIT_EDITMSG`, `HEAD`, `config`, `description`, `hooks/`, `index`, `info/`, `logs/`, `objects/`, `refs/` | Local Git metadata. Contents can change with Git operations. |
| `.gitignore` | — | Tracked ignore rules. |
| `AGENTS.md` | — | Tracked project instructions. |
| `README.md` | — | Tracked overview. See the status discrepancy in H. |
| `demo/` | `doorfare.html` | Tracked, generated standalone HTML. Rebuilt by build:demo. |
| `docs/` | `01-Requirements.docx`, `01-Requirements.md`, `02-Implementation.docx`, `02-Implementation.md`, `blueprint/`, `core-api.md`, `decisions/`, `handoff/`, `milestone-1-browser-checks.md`, `milestone-1-coverage.md`, `milestone-1.md`, `notes/`, `review/`, `skills-log.md`, `traceability.md` | Markdown is authoritative. The older Word copies are stale. Handoff exceptions below. |
| `node_modules/` | `.bin/`, `.package-lock.json`, `@doorfare/`, `@types/`, `typescript/`, `undici-types/`, `zod/` | Ignored local installation and workspace links. |
| `package-lock.json` | — | Tracked npm-generated lock, format v3. |
| `package.json` | — | Tracked private workspace manifest. |
| `packages/` | `agent-orchestrator/`, `core/`, `reality-checker/` | Tracked source, tests and package configuration. |
| `presentation/` | `DoorFare-Proposal.pdf`, `DoorFare-Proposal.pptx`, `Trip-Management-Agentic-Architecture.pptx`, `archive-long-deck/` | Tracked slide files and archive, with ignored build output below. |
| `research/` | `README.md`, `check-8207.cjs`, `check-8207.test.cjs`, `observed-8207.json`, `prior-journey.json` | Tracked private evidence and experiment. The live lookup was never needed for this handover. |
| `sample/` | `doorfare-sample.json` | Tracked private derived data. See tools/derive-sample.mts. |
| `tools/` | `boundaries.mts`, `demo/`, `derive-sample.mts`, `privacy.mts`, `private-reporter.mjs`, `replay.mts` | Tracked build, replay, privacy, boundary and test utilities. |

### Local files excluded from the bundle

The eight files already present in `docs/handoff/` were untracked at freeze. The freeze excluded them from the bundle. See the post-freeze note for a subsequent change in the shared checkout. The final report commit touches only `docs/handoff/codex-state-report.md`. The ZIP and text file are local artifacts alongside the six notes.

- `docs/handoff/00-HANDOFF-READ-FIRST.md`
- `docs/handoff/01-PROJECT-STATE.md`
- `docs/handoff/02-ROADMAP-REMAINING.md`
- `docs/handoff/03-ARCHITECTURE-AND-RULES.md`
- `docs/handoff/04-EXPLORE-AND-VERIFY.md`
- `docs/handoff/05-SKILLS-AND-UI-DIRECTION.md`
- `docs/handoff/task-15/DoorFare-Task-15.zip`
- `docs/handoff/task-15/DoorFare—Task15complete.txt`

Git reported two ignored trees, `node_modules/`, `presentation/archive-long-deck/build/`. No additional untracked temporary files appeared at freeze.

### Presentation state

Git tracks 30 files here. The three PowerPoint counts below count slide XML parts, including any alternate slides. No slides were edited or re-rendered for this report.

| Presentation file | Bytes | State |
|---|---:|---|
| `archive-long-deck/DoorFare-Minor-Project-Proposal.pdf` | 305673 | Tracked PDF in archive |
| `archive-long-deck/DoorFare-Minor-Project-Proposal.pptx` | 358731 | Tracked original, 41 slides including the alternate slide described in its README |
| `archive-long-deck/one-pager.pdf` | 70510 | Tracked PDF in archive |
| `DoorFare-Proposal.pdf` | 175707 | Tracked PDF for the short proposal |
| `DoorFare-Proposal.pptx` | 48733 | Tracked short proposal, 6 slides |
| `Trip-Management-Agentic-Architecture.pptx` | 71009 | Tracked architecture proposal, 14 slides |

- `presentation/archive-long-deck/` contains 27 tracked files. In addition to the archived PowerPoint and PDFs above, it has `.gitignore`, `audit.py`, `bundle.mts`, `check-facts.mts`, `claims-ledger.md`, `deck-config.json`, `demo.mts`, `doorfare-deck.html`, `env.mjs`, `facts.json`, `facts.mts`, `handouts.mts`, `html.mts`, `layout.mjs`, `links.py`, `offline.mts`, `powerpoint.mts`, `print.mts`, `README.md`, `rebuild.ps1`, `speaker-script.md`, `story.mjs`, `title-options.md`, `verify.mts`.
- Its ignored `build/` tree has 223 local artifacts (31 .cjs, 1 .html, 1 .js, 2 .json, 1 .log, 1 .md, 1 .ndjson, 176 .png, 3 .pptx, 5 .txt, 1 .zip). They are absent from the backup. The archive README calls the material private. Presentation proposals are separate from implementation evidence.

## G. Dependencies

The root and three workspace manifests plus `package-lock.json` contain these external packages. All three direct declarations pin exact versions.

| Package | Version | Declaration and use |
|---|---|---|
| `typescript` | `5.9.3` | Root devDependency. Runs tsc and provides the compiler API in `tools/boundaries.mts`, `tools/demo/build.mts`, `packages/core/test/host.test.mjs` and the archived `bundle.mts`. |
| `@types/node` | `24.10.1` | Root devDependency. Node declarations for core/checker tests, the demo via the core test config, and orchestrator source and tests. Core and checker production configs exclude ambient Node types. |
| `zod` | `4.6.7` | Runtime dependency only in `packages/agent-orchestrator/package.json`. Contract checks and schema generation in `src/index.ts`, `src/inputs.ts`, `src/outputs.ts` and `src/disclosure.ts`. Type-only import in `src/context.ts` and test import in `test/grounding.test.ts`. |
| `undici-types` | `7.16.0` | Transitive development dependency, locked from `@types/node`'s `~7.16.0` range. No direct declaration. |

**Zod is confined to agent-orchestrator** in runtime imports and dependency declarations. Its installed root directory is the hoisted copy. Core and checker have no declared package dependencies. The three `@doorfare/*` packages resolve as local workspace links without published versions. Checker imports core and the orchestrator imports both through those links. The lockfile has no separately pinned workspace versions.

## H. Known issues and open questions

### Amount formatting checked against the code

The golden `packages/agent-orchestrator/test/recorded-payload.json` fact `f9` reads **₹1045**. It matches the public core formatter exactly. Running `formatAmount` on a parsed exact amount of 104500 paise produced `₹1045`. The digits are split into rupees and paise and a zero fractional part is omitted in `packages/core/src/money.ts:84–96`. The agent calls that formatter directly in `src/ledger.ts:191`.

The longer replay equation reads `4,000 + 97,000 + 3,500 = 104,500 paise (₹1,045 indicative)`. Core’s `src/explain.ts:231–251` runs a separate grouping step on digit strings after formatting. The two strings differ by the comma. Both represent an indicative sum of 104,500 paise. No checkout total is known. Decision 0021 already describes this distinction.

### Where the records differ from the code or from each other

- **Milestone status.** The root README labels M2 and M3 “Not started”. The frozen source has the checker, local tools and reply safeguards. The matrix still marks A09 partial because delay and screening checks are separate, A08 partial because the chat and timeline are absent, and A11 not started. Offline disclosure tests alone cannot demonstrate recovery after restart.
- **Browser evidence.** Decision 0007 describes browser delivery as pending at Task 6. The later `docs/milestone-1-browser-checks.md` records confirmation of checks 2 and 3, “verified with DevTools Offline, network adapters connected”. No physically disconnected test is established by that record.
- **Permission gap.** Accepted 0010 excludes raw user text and exact trip values. Proposed 0021 preserves a passing message and a bounded set of rendered facts. `buildPayload` checks a policy literal and four affirmative flags from the host. The function has no means to establish that permission is current or the destination is the one approved. It has no transport. Whether to permit this wider projection remains open. The restriction includes downstream memory processing.
- **Failure wording.** The shared `errorText` in `packages/core/src/explain.ts` says “The last valid result is kept.” That applies to the open browser page. A failed `tools/replay.mts` invocation exits with an error and retains no prior command’s page state.

### Integration risks and deferred work

- **Valid slots can express the wrong claim.** `renderReply` checks vocabulary, slot validity and local rendering. It cannot tell whether a valid backup value was described as the recommendation. `recordTool` registers facts and pairs a plan with an explanation. A bare `callTool` result does not advance the ledger. The host must retain the returned ledger and context together and display the fallback label with the fallback.
- **Stale branches and lifetime.** `ledger.ts` appends calls and facts, retaining superseded entries as stale. Its proof identifies an issued object, but an older issued object cannot see a newer branch. IDs start again in a fresh ledger. No host-level ordering or long-session retention bound has been demonstrated. The size guards in 0021 concern proposed messages and payloads.
- **Filtering is conservative and incomplete.** The separate `sensitive` matcher in `disclosure.ts` rejects even a slash in ordinary text. Its finite patterns cannot establish that arbitrary names, addresses or encoded secrets are absent. `tools/privacy.mts` is a separate tool-side check. The two implementations can drift.
- **One private sample.** Decision 0006 D33–D37 and D42–D43 describe 42 retained onward rows with incomplete identities. Only the pinned Thursday is checked, with both possible weekday bits required. Mask orientation, exceptions and the time zone intended by `checked_date` remain unknown. Fare observation metadata sits beside the journey. `planner.ts` fixes `changes:1` and `tripIndex:5` for its onward comparison. The checker counts two boarded changes over the entire itinerary.
- **Evidence limits.** T08 checks the derived journey date label and selected listing fields. It does not settle the meaning of `checked_date`. T10 uses minute precision and the first matching row. It cannot prove second-level eligibility or ranking. Seat availability, the MGBS reporting cut-off and actual boarding remain unverified. Acknowledging a required unknown changes screening treatment only. `FareLedger.status` describes coverage. Check evidence quality separately. Decisions 0017–0019 label adjustment factors, score thresholds and fragility as assumptions.
- **State and roadmap.** `packages/core/src/session.ts` stores immutable in-memory sessions and receipts. Replaying only successes would lose receipted rejections. There is no JSON session hydration, durable repository, provider adapter, conversation loop, memory service or chat page at this tag. The roadmap defers activation and atomic replacement to 20a/20b, subject to decision 0014 at Task 19. Tracking decision 0015 is proposed. No live operator use or wider data rights are established here.

### Working copy during handover

After the tag and backup, a separate edit to `packages/agent-orchestrator/src/index.ts` and new files `src/conversation.ts`, `src/provider.ts`, `test/conversation.test.ts` and `zz.mts` appeared under that package. These were observed in Git status during report preparation. They are outside the frozen inventory and test claims. Their authorship is unknown. The later commit is listed below. This report does not change or stage them. The eight local files in F are a separate, pre-existing exception.

## I. Environment

- Microsoft Windows NT 10.0.26300.0, x64 Node `v24.16.0`, npm `11.13.0`, Git `2.54.0.windows.1`, PowerShell Core `7.7.0`. The root manifest requires Node `24.x`.
- Use `npm.cmd` from the root in PowerShell to select the Windows command shim explicitly. Use UTF-8 for the rupee sign and Unicode filenames. `git -c core.quotePath=false status --porcelain=v1 -uall` shows the em dash in the local Task 15 filename. Git reported `core.autocrlf=false`.
- [The skill log](../skills-log.md) records a single project-local installation, `verification-before-completion` from `obra/superpowers` at `522986dabe61efd8bee711a6ffe30df679cf6195` (MIT). The tracked `.agents/skills/verification-before-completion/` directory contains `SKILL.md` and `LICENSE`. It is an advisory checklist with no scripts. No new skill was installed for this handover.

## Post-freeze note · shared master

During verification another commit landed on master after the tag. It is outside the 68-commit bundle. This and the additional commit at the end extend the history above through the parent of the final report commit.

```text
62181ee94eb8c78344e2df25eb02151d823ecbcf Add bounded conversation loop with scripted provider and traveller confirmation
```

- That commit tracked the six Markdown notes listed in F. Only the Task 15 ZIP and text file of the original eight were still untracked at this check. This handover does not reverse the other commit.
- It added `CLAUDE.md` at the root and `PROJECT-MAP.md`, `STATE-AUDIT.md`, `core-gaps.md`, `handoff-discrepancies.md`, `needs-user-review.md` and `progress-log.md` under `docs/`. It modified the matrix, root manifest, orchestrator README and package entry point.
- New decision `0022-conversation-loop-and-confirmation.md` is titled **Conversation loop and traveller confirmation**. Its exact status is `**Status** · Proposed — autonomous default, pending user review. Task 16 implements it offline with a scripted provider only.`
- The R31 row moved from not started to in progress. All other status memberships in D stay the same. At that commit the **rows** give 2 complete, 24 in progress, 25 not started and 1 superseded. The matrix introduction still says 23 and 26.
- A fifth root script, `converse`, runs `node tools/converse.mts` for a scripted local conversation. The orchestrator gained `test/conversation.test.ts` and two source files. `src/conversation.ts` exports start, say, confirm, decline, stopPrefixes and the types Conversation, Pending, TurnResult, TurnRecord and Outcome. `src/provider.ts` imports Zod, exports scriptedProvider and proposalSchema and supplies the types Payload, Provider, Proposal and ScriptStep. Both modules are re-exported by the package. No dependency manifest changes beyond the root script were present.
- `conversation.ts:19–21` defines stopPrefixes — replied, confirmation_needed, reply_rejected, tool_error, disclosure_denied, provider_timeout, provider_error, invalid_proposal, arrival_not_in_message, unknown_leg_alias, repeated_call, iteration_limit and internal_invariant. Outcome statuses are applied, replayed, rejected and declined.

### Restore check on Windows

The temporary bundle checkout inherited `core.autocrlf=true` and materialised 199 files with CRLF, including the sample and evidence. The first restored `npm.cmd --offline test` exited 1 with “Privacy check failed. Test output withheld.” A diagnostic run limited to test names, categories and counts reported 274 passes and one failure in the deterministic sample regeneration test. The source checkout uses LF. For a byte-preserving restore use `git clone -c core.autocrlf=false C:\Rithwik\Projects\DoorFare-handoff.bundle DoorFare-restored` in an empty destination context. The tests and evidence require no edits.

The LF restore matched the SHA-256 digests of both original evidence JSON files and the sample. The following are the final results of `npm.cmd --offline test` with the report present, before recording these results. No tests or source files were edited for verification.

**Frozen bundle, restored with LF** (same 275 tests as section B).

```text
ℹ tests 275
ℹ suites 0
ℹ pass 275
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 72440.3906
```

**Shared checkout at `62181ee`** (18 additional conversation tests from the separate commit).

```text
ℹ tests 293
ℹ suites 0
ℹ pass 293
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 122599.6136
```

### Additional concurrent commit before finalisation

```text
6c17e949adce3bfa5ae547f1036403407977c36b Add Codex state report and Task 15 handoff bundle
```

This second external commit picked up the draft of this file and the remaining Task 15 ZIP and text file while verification was in progress. All eight files listed in F are now tracked on master through those two separate commits. None is in the frozen bundle. The final report-only commit records the test results and this history without undoing either commit. There were no source or test changes in this second commit.

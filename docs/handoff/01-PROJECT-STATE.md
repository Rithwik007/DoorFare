# DoorFare — Project State (what is exactly complete)

Written 22 Dec 2026 from the mentor's review of the builder's (Codex) reports. **Verify against the repo** (`git log`, `docs/traceability.md`, `docs/decisions/`). Test counts and commit hashes below were copied from the builder's reports.

## 1. Headline

- Tasks **1–14 are complete**. **Task 15** (numeric grounding and disclosure filter) was **issued to the builder but its report had not been reviewed** when this handoff was written — treat it as *unknown/maybe done*; check `git log` and `packages/agent-orchestrator`.
- Last confirmed test total: **261 passing, 0 failing** (end of Task 14, commit `a38c6df`).
- Coverage at Task 14: lines 99.95%, branches 95.40%, functions 99.75%.
- Milestone 1 (deterministic core + replay + offline browser page): **complete**, browser checks run with Chrome DevTools "Offline" while adapters stayed connected (the record must say so).
- Milestone 2 (reality-checker): **complete at checker level** (Tasks 9–13). Tool/orchestrator integration pending.
- Milestone 3 (agent, storage, recovery, memory): **started** (Task 14 tools done; Task 15 pending/unknown).
- Milestone 4 (web workspace): **not started**. Milestone 5 (progress tracking): planned, not started.
- Overall: roughly 14 of ~35 tasks done (≈40%); the deterministic backend is largely finished; the agent runtime, storage, memory, recovery and the whole UI remain.
- No language model has been called yet. There is no database. The only UI is the offline demo page `demo/doorfare.html`.

## 2. Repository layout (as expected — verify)

```
DoorFare/
├─ AGENTS.md                      rules for the previous agent (still valid), golden rule section added in Task 7
├─ CLAUDE.md                      (you will create)
├─ README.md
├─ package.json                   npm workspaces root; scripts: test, coverage, replay, build:demo, typecheck…
├─ .agents/skills/verification-before-completion/   (obra/superpowers, pinned commit 522986d…, MIT)
├─ docs/
│  ├─ 01-Requirements.md          R01–R37, N01–N03, A01–A12 (R21 superseded by R28/R29)
│  ├─ 02-Implementation.md        milestones (rewritten in Task 7)
│  ├─ traceability.md             52 IDs with statuses
│  ├─ core-api.md                 public surface of packages/core
│  ├─ milestone-1.md, milestone-1-coverage.md, milestone-1-browser-checks.md
│  ├─ skills-log.md               adopted skills/dependencies with sources and dates
│  ├─ review/00-document-review.md
│  ├─ notes/browser-packaging.md  the 29 KB packaging spike
│  ├─ blueprint/01-audit.md … 05-roadmap.md   (Task 8)
│  ├─ decisions/0001 … 0019       (see §4)
│  └─ *.docx                      STALE copies of early docs — do not regenerate; .md is truth
├─ packages/
│  ├─ core/                       pure deterministic engine (frozen until decision 0014)
│  ├─ reality-checker/            transfers, time evidence, fare ledger, conditions, screening, delay simulation
│  └─ agent-orchestrator/         Zod-validated tools (8) [+ Task 15 grounding/disclosure if done]
├─ sample/doorfare-sample.json    hash-pinned derived sample, no coordinates
├─ research/                      private evidence (HAS COORDINATES; compliance gap; repo must stay private)
├─ tools/                         derive-sample.mts, privacy.mts, private-reporter.mjs, replay.mts, boundaries.mts, build-demo script
├─ demo/doorfare.html             145,956-byte offline page (Task 8B)
└─ presentation/                  paused pitch-deck work (see §7)
```
Not yet created: `packages/storage`, `apps/web`, `packages/*/` for memory.

## 3. Task-by-task history

Each task was done by the builder from a detailed prompt, then reviewed. Counts are test totals at the end of the task.

| # | Task | Result | Tests | Commit(s) |
|---|---|---|---|---|
| 1 | Document review, traceability, stack decision, AGENTS.md, skill adoption | `docs/review/00-document-review.md`; traceability of 31 IDs; decision 0001 (stack); `docs/skills-log.md`; adopted `verification-before-completion` skill | — | — |
| 2 | Domain rules, Milestone 1 definition, scaffold | decision 0002 (D01–D12); `docs/milestone-1.md`; root workspace; `packages/core` skeleton; stack accepted (Option B) 17 Dec 2026 | tooling test | — |
| 3 | Time, money, evidence value types | time/seconds(BigInt-wrapped)/calendar/money/totals/basis/evidence/result; decision 0003 (D13–D20); `docs/core-api.md`; browser packaging spike (TypeScript compiler emit + inline module table, 29 KB, ran in Chrome/Edge offline, zero requests). Bug caught: edit parser accepted 2100-02-29 | 41 | — |
| 4 | Identity, journey, locks, commands | keys, identity, states, leg, journey, lock, commands, actions, session, wire; decisions 0004 (test typing/@types/node), 0005 (D21–D31); idempotent command table; 500 seeded sequences. Bugs caught: scenario evidence leaking into committed legs and priced components; provider_verified command rejected before storing receipt | 78 | 060f721 |
| 5 | Sample and first planner | sample + derivation + privacy scanner; planner, ranking, first-mile, transfer, arrival, assembly; decision 0006 (D32–D44); 7-leg journey accepted by `create` at revision 1 (104,500 paise). Bugs: wrong scheduled arrival passed validation; privacy scanner missed quoted decimal pairs; duplicate paths disagreed on backup-exclusion trip; Readonly dropped a brand; empty reporter exited 0 | 115 | b28e64b |
| 6 | Replay and explanations | `npm.cmd --offline run replay` (runs 17 mandatory checks first, fails closed); `explain.ts` with **14 reason codes** and structured facts (text is a pure function of facts); `replay-view.ts`; source human-name table; `docs/milestone-1-coverage.md`; decision 0007; golden files | 144 | b885cd9 |
| 7 | Direction change recorded (docs only) | decision 0008 (neuro-symbolic); R22–R34, A08–A11; new milestones M1–M4; traceability 48 IDs | 144 | fe89c0b |
| 8 | Blueprint | `docs/blueprint/01…05`; proposed decisions 0009–0013; roadmap | 144 | 4eedc70 |
| 8B | Accept decisions; offline browser demo | decisions 0009–0013 accepted (0010/0011 amended by user); roadmap updated (16b real provider, 20a/20b approved, 0014 reserved); `demo/doorfare.html` built by `npm.cmd --offline run build:demo` (deterministic, identical hashes on two builds); browser checks run by the builder (DevTools Offline, adapters connected) — evidence in `docs/milestone-1-browser-checks.md` | 152 | 39622dd (A), c77021b (B), 7806ab9 (checks), cec542f (Milestone 1 confirmed) |
| 9 | Progress-tracking plan + checker package | R35–R37, A12, decision 0015 (Proposed), Milestone 5; `packages/reality-checker` with `transferRecords()`; `tools/boundaries.mts` dependency enforcement; D52 (first-mile excluded from transfers). Bug: different service identity could pass on matching clocks | 173 | cbfe846 (A), bb87dca (B) |
| 10 | Evidence resolution | `resolveTime()`, `resolveRecordedArrival()`, `fareLedger()`; decision 0016 (observed 97,000-paise fare classed **indicative**, no fare is "verified" without matching proof) | 198 | 6e94f43, 5130e33 |
| 11 | Conditions and walking pace | `evidenceQuality` guard on ledger; transfer conditions (luggage, weather, late-night, pace) with exact-rational multipliers; decision 0017 (Accepted, **assumed** placeholder numbers). Bug: signed-zero JSON | 215 | bc09d66 (A), c85309c (B) |
| 12 | Screening and feasibility score | 8 checks, verdicts, integer score; decision 0018 (Accepted; band ceilings assumed) | 236 | 7815cea (accept 0017), e6e1d5e |
| 13 | Delay simulation + acknowledged unknowns | `acknowledged_unknown` mechanism (decision 0018 amended); delay matrix (offsets 1 s, 5 min, 15 min, 30 min) with continuations; decision 0019 (fragility threshold 300 s, assumed, Accepted) | 249 | eddba5a (A), bc166dc (B) |
| 14 | Local tools with Zod | `packages/agent-orchestrator`: 8 tools (planJourney, explain, checkFeasibility, simulateDelays, listAlternatives, readItinerary; draft-only createJourney, lockLeg); **Zod 4.6.7** (MIT, official release checked 21 Dec 2026), pinned; handles deterministic (counter + hash); drafts never mutate session; zero-delay continuation under conditions added | 261 | c3d556e (A), a38c6df (B) |
| 15 | Grounding + disclosure filter | **Prompt issued; result unknown at handoff** (see `02`) | ? | ? |

## 4. Decisions index (verify statuses in files)

| # | Title | Status (as last known) |
|---|---|---|
| 0001 | Technology stack (pure TypeScript core, Node 24, `node:test`, React/Vite later) | Accepted 17 Dec 2026 |
| 0002 | Domain rules D01–D12 | Accepted |
| 0003 | Core value types D13–D20 | Accepted |
| 0004 | Test typing, `@types/node` dev-only | Accepted |
| 0005 | Journey contracts D21–D31 | Accepted |
| 0006 | First journey calculation D32–D44 | Accepted |
| 0007 | Replay and explanations | Accepted |
| 0008 | Neuro-symbolic direction (ten modules; no custom ML) | Accepted |
| 0009 | Coordinate boundary (no coordinates in tracked content/tool output; research evidence is a tracked gap) | Accepted |
| 0010 | Model providers and disclosure: Ollama dev; OpenAI-compatible adapter; env `LLM_PROVIDER`, `LLM_API_KEY`; cloud off in tests and by default, on when deployed; disclosure filter mandatory | Accepted (user amended) |
| 0011 | Experiential memory: **Hindsight** primary behind `MemoryPort`; local no-op/JSON fallback | Accepted (user amended) |
| 0012 | Web framework: **React + Vite + Tailwind**, separate Node API, offline mode (Next.js rejected) | Accepted |
| 0013 | Hard-state DB: SQLite first behind a repository interface, **gated by Windows crash/durability tests**; command sourcing | Accepted with gate |
| **0014** | **RESERVED**: atomic multi-leg replacement and activation command (core change) — write at start of Task 19 | Not written |
| 0015 | On-device tracking boundary | **Proposed** |
| 0016 | Evidence policy (observed fare = indicative; stale-age policy) | verify |
| 0017 | Transfer conditions (assumed numbers) | Accepted (placeholders) |
| 0018 | Feasibility score + acknowledged unknowns | Accepted (placeholders) |
| 0019 | Fragility threshold 300 s | Accepted (placeholder) |
| 00xx | Task 15 policy decision (slots, literal allowlist, wrong-slot limitation) | verify / maybe missing |
| 00xx | Zod dependency record | verify (may be in `docs/skills-log.md`) |

## 5. Requirements traceability

52 IDs: R01–R37, N01–N03, A01–A12 (R21 superseded). At last confirmed count (after Task 13): **2 complete (R16 and A05-core), 17 in progress, 32 not started, 1 superseded**. After Task 14, R22, R24, R34 moved to in progress — re-derive the exact counts from `docs/traceability.md`. Rule: nothing is "complete" until its integration exists end to end.

New requirements added with the direction change: R22 model never computes; R23 every number traces to a tool result; R24 explanations use validated facts and reason codes; R25 delay simulation (1 s, 5, 15, 30 min); R26 feasibility score with named conflicts; R27 supplied conditions (luggage, weather, late-night); R28 conflicting sources resolved conservatively; R29 verified/estimated/unpriced fares separated; R30 recovery never moves locked legs; R31 explicit human confirmation for commitments; R32 exact state vs experiential memory separated; R33 limit what is sent to model providers; R34 deterministic offline operation; R35 traveller progress report and "no change needed" with slack; R36 walking pace condition; R37 optional on-device tracking. Acceptance A08 numeric grounding, A09 sensitivity, A10 recovery, A11 memory/privacy, A12 progress report.

## 6. Verified golden values (regression anchors)

**Recorded journey (16–17 Dec 2026, service day 2026-12-16 → 17):**
- Leave from the street outside Next Galleria Mall, Punjagutta by **16:00:00** (zero slack: 16:15:17 − 900 s allowance − 17 s walk).
- Metro WK_169003 PUN1 16:15:17 → MGB1 16:29:12, **4,000 paise** (published).
- Walk 74 s to MGBS Arm A; terminal reached 16:30:26. Reporting cut-off **unknown**.
- Intercity service 8207 leaves MGBS **17:30** (16 Dec); operator listing arrival **04:30**, static timetable arrival **04:37** (420 s disagreement) → plan on the later, **04:37** (103,020 s of service day). Fare **97,000 paise** (observed, indicative).
- Transfer at Kempegowda: allowance **900 s** including the **489 s** walk (counted once). Onward KBS-3A **04:55** → Muneshwara Devasthana 05:19:08 → walk 171.5 s → Gate 1 **05:22:00**. 42 retained onward BMTC rows, **3,500 paise** each.
- Backup (rerun excluding primary): 356-M 05:00 → gate 05:26:17.
- Indicative total **104,500 paise** (₹1,045, `indicative_only`; verified total Unknown).

**Five arrival scenarios (planner):**

| Arrival | Ready | Primary | Gate | Backup | Transfer slack |
|---|---|---|---|---|---|
| 04:30:00 | 04:45:00 | KBS-3A 04:45 | 05:12:00 | KBS-3A 04:55 | 0 s |
| 04:30:01 | 04:45:01 | KBS-3A 04:55 | 05:22:00 | 356-M 05:00 | 599 s |
| 04:37:00 | 04:52:00 | KBS-3A 04:55 | 05:22:00 | 356-M 05:00 | 180 s |
| 05:00:00 | 05:15:00 | 347-C KBS-LMG-CKBR 05:15 | 05:38:25 | 352-B 05:20 | 0 s |
| 08:00:01 | 08:15:01 | none (`no_feasible`) | — | — | unknown |

Transfer 1 (metro → intercity): arrival 16:29:12, departure 17:30, walk = allowance = 74 s, slack **3,574 s**.

**Delay matrix, recorded journey (baseline gate 05:22:00):**

| Transfer | Delay | Slack after | Result | Continuation | Gate | Gate delay |
|---|---|---|---|---|---|---|
| metro→intercity | 1 s / 5 m / 15 m / 30 m | 3,573 / 3,274 / 2,674 / 1,774 | holds | — | 05:22:00 | 0 |
| intercity→local | 1 s | 179 | holds | — | 05:22:00 | 0 |
| intercity→local | 5 m | −120 | breaks | 356-M 05:00 | 05:26:17 | 257 s |
| intercity→local | 15 m | −720 | breaks | KBS-3C 05:10 | 05:37:01 | 901 s |
| intercity→local | 30 m | −1,620 | breaks | 346-C 05:25 | 05:47:45 | 1,545 s |

First-break delays: 181 s (local transfer), 3,575 s (metro transfer). Fragile (≤300 s slack): local transfer yes.

**With conditions** (luggage, rain, late-night, pace 11/10): walk 489→711 s, allowance 900→1,242 s (delta 342), local-transfer slack −162 s (04:55 bus missed by 162 s even at zero delay); ready 04:57:42; best continuation 356-M 05:00, gate 05:26:17; with delays: 04:37:01→356-M 05:00 (gate 05:26:17); +5 m→KBS-3A 05:05 (05:32:00); +15 m→347-C 05:15 (05:38:25); +30 m→346-M 05:30 (05:53:25). Metro transfer adjusted slack 3,420 s. 39 additional eligible departures after 04:57:42.
Pace boundary for the local transfer: max multiplier 669/489 = 223/163 (669 s walk feasible with slack 0; 670 s infeasible).

**Screening scores (recorded journey):** without acknowledgement `needs_evidence` **60**; with traveller-acknowledged unknown terminal cut-off `admissible_with_advisories` **83**; with the example conditions `blocked` **25**. 08:00:01 scenario: `blocked` 25 with `missing_continuation`.

**Replay explanation sentence (anchor):** "Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest." and for 04:30:01: "…leaves you ready at 04:45:01, so the 04:45 bus is one second too early and the 04:55 bus gets you to the gate soonest."

## 7. Other state and loose ends

- **Pitch deck:** the user asked for a pitch deck for his guide to approve the project title. Work was paused; the in-progress 7-slide deck described two ML models (now dropped) and is obsolete. Files may exist under `presentation/` (possibly an `archive-long-deck/` folder and WIP commit). **Rebuild after the UI exists** (roadmap item), as a short deck (5–7 slides) built from what truly exists. Prefer the Slides artifact type if the platform offers it; otherwise a `.pptx` via the pptx skill. Never claim ML models, accuracy numbers, bookings, seat availability or live data.
- **Hindsight (decision 0011):** verified from its repository at pin **v1.3.3**, MIT licence; supports Windows development and PostgreSQL; has configurable internal LLM processing and memory-bank deletion. **Actual installation, inference and hosted disclosure controls are untested.**
- **Providers (0010):** Ollama, Gemini, Groq and OpenAI document OpenAI-compatible tool calling (verified by the builder from official docs). Plan: our own thin HTTP adapter, no SDK.
- **SQLite (0013):** Node 24.16's `node:sqlite` is a release candidate API; a Windows probe succeeded; durability and crash tests (Task 18) must pass before relying on it, else a pinned library behind the same repository interface.
- **Known core limits (flags carried forward):** `Session` is not serialisable (storage design: command sourcing — persist accepted commands and receipts, including rejected-command receipts, rebuild by replay); single editable transfer; 42 retained onward options; ranking projection has constants (`changes:1`, `tripIndex:5`) in places; legacy `.mjs` tests untyped; the privacy scanner's decimal-pair scan may false-positive; fare observation metadata sits beside components (D42); the custom reporter buffers output; a single-leg `replaceLeg` cannot atomically change a bus and its following walk (hence decision 0014).
- **Data oddity (D35):** observed_utc 2026-12-15T21:12:02Z (= 16 Dec 02:42:02 IST) versus `checked_date` 2026-12-15 — handled by decision 0006.
- **Rights/privacy:** rights review of the operator/timetable data is pending; keep the repo private.

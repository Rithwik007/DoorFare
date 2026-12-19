# DoorFare · What the next milestones can reuse

Audit of `fe89c0b` · 19 December 2026 · [Layout](02-layout.md) · [Tools](03-tools-and-orchestrator.md) · [Storage](04-storage.md) · [Roadmap](05-roadmap.md)

A one-second delay changes the onward bus in the replay. The next engineering question is whether DoorFare can explain that change at **each** transfer, preserve a booked service and reproduce the same decision after a restart. The current code answers only part of that question.

## Evidence by module

Read the accepted decisions on [coordinates](../decisions/0009-coordinate-boundary.md), [model access](../decisions/0010-model-disclosure.md), [memory](../decisions/0011-experiential-memory.md), [the web client](../decisions/0012-web-framework.md) and [the database](../decisions/0013-hard-state-database.md) alongside this review.

The names and status follow [0008](../decisions/0008-neuro-symbolic-direction.md). “Covered” identifies a narrow working behaviour. Four modules have partial implementations, six have yet to start and none has full platform coverage. The [matrix](../traceability.md) remains unchanged. Targets below are proposals. All source paths are relative to [core/src](../../packages/core/src/index.ts) unless marked otherwise.

| Module and IDs | File and public entry point | Covered in this sample | Partial or reusable behaviour | Missing work → target |
|---|---|---|---|---|
| Multimodal routing core · R01 R02 R03 R05 R16 R34 | `sample.ts` parseSample, `planner.ts` plan, `ranking.ts` rankPaths, `first-mile.ts` firstMile | One adult, seven legs, primary and backup | Fixed feeder and 42 retained onward rows with incomplete identities | General search, calendars and boarding evidence → core, deferred |
| Commitment lock and replanner · R07 R09 R17 R30 R31 | `session.ts` newSession, applyCommand, preview over `actions.ts`, `lock.ts` | Frozen locks, single replacement and retry order | One in-memory history, no automatic recovery | Confirmation and constrained recovery → agent-orchestrator, core remains mutation authority |
| Multi-source truth arbiter · R18 R28 | `arrival.ts` resolveArrival, `time.ts` compareInstants | Later of two comparable scheduled arrivals, single and missing cases | One stop and date | Earlier departure conflicts and comparability across transfers → reality-checker |
| Honest fare ledger · R04 R29 | `money.ts` parseComponent, `totals.ts` sumComponents, `journey.ts` journeyTotal, `evidence.ts` ageAt | Exact, range, missing, subtotal and overflow rules | Indicative one-adult sum with observation metadata alongside | Verification evidence and component linkage across edits → reality-checker |
| Transfer-cliff simulator · R25 A09 | `transfer.ts` assessConnection, `time.ts` canTransfer | No simulator | Inclusive threshold and single edits | Independent delay runs, first failure and fallback → reality-checker |
| Friction modeller · R27 A09 | `first-mile.ts` firstMile, `seconds.ts` roundWalk | No condition model | Fixed walk and entry allowances | Supported condition deltas and conflict checks → reality-checker |
| Reality checker · R26 R28 R29 A09 | `journey.ts` parseJourney, `availability.ts` checkCalendar | No aggregate check | Structural ordering and sample calendar | Constraint evidence, score and veto → reality-checker |
| Orchestrator · R22 R23 R24 R31 R33 R34 A08 | `explain.ts` explainPlan, renderExplanation | No conversation loop | Typed facts, codes and local sentences | Tool dispatch, consent and number tracing → agent-orchestrator |
| Two-tier memory · R17 R32 R34 A11 | `session.ts` applyCommand, `journey.ts` parseJourney | No durable memory | Exact current revision and receipts in memory | Restore and preference separation → storage and agent-orchestrator |
| Disruption sentinel · R09 R30 R31 A10 | `planner.ts` plan, `session.ts` preview | No disruption handler | Explicit what-if and single-leg difference | Supplied disruption, risk and approved response → agent-orchestrator |

## Reuse boundaries

- Call plan for the unchanged sample. Keep firstMile, resolveArrival, assessConnection and rankPaths as the authorities for their existing inputs. Use align, addSeconds and canTransfer for supported variations. Rank **after** hard filtering. The constant changes count and trip index describe the onward projection only (D52).
- Use parseLeg and parseJourney for detached input. Route every write and retry through applyCommand and keep its returned session even on rejection. Preview consumes no key. assembleSample starts a fresh session, so never swap it for an existing one.
- Use journeyTotal or sumComponents and strictlyCheaper. Carry D42 observation records with the matching component. Use ageAt, combineAges and describeLabel with supplied evaluation times. Reuse explainPlan codes and facts, explainArrivalError and deterministic rendering locally.
- Reuse [unsafe](../../tools/privacy.mts) on complete test and replay output through the private reporter. Its pattern checks cannot enforce a provider field allowlist. D53 facts include trip references and source keys. Even rendered sentences may identify a journey.

## Gaps and estimated effort

| Gap | Size | Smallest useful next step |
|---|---|---|
| Validated public shapes | Small | Keep the [public exports](../core-api.md). Validate tool inputs with existing parsers and closed field lists. PlanResult and Explanation are typed results with no general wire decoders. Recompute from validated inputs. |
| Delay and adjusted allowance inputs | Medium | plan accepts one wall edit and source selector. assessConnection uses the fixed sample allowance. Compose time primitives in the checker for other thresholds. Never alter the pinned sample. |
| Multiple editable transfers | Medium | Supply an ordered transfer list and candidate continuations. A second editable stop and general rerouting remain outside the planner. |
| More than 42 rows | Large | sample-contract.ts fixes the count, dates and aliases. Defer a versioned dataset and broader calendars until rights and evidence exist. |
| Serialisable history | Medium | Restore by replay. A parsed journey cannot replace a genuine Session or recreate rejected receipts. |
| Active state and compound replacements | Large | create starts a draft. No activation command exists. A bus change may also move the final walk. A single replaceLeg cannot safely commit both as one revision. Require a later core decision or keep the proposal read-only. |

## Risks in priority order

1. **Private evidence leaves the device.** Require a fresh, closed projection and consent check at the last boundary before every send.
2. **Restart changes retry outcomes.** Record each new receipt, including rejected commands, in the same transaction as the head.
3. **Recovery changes a commitment or only half a route.** Reject unsupported edits atomically and compare every locked leg before accepting a proposal.
4. **A plausible number has the wrong source.** Render chat and timeline from the same turn, option, field and unit.
5. **An incomplete schedule appears safe.** Label the replay, withhold recommendations with missing required evidence and report untested alternatives as unknown.

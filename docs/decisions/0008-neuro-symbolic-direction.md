# 0008 · Neuro-symbolic direction

**Status** · Accepted on 19 December 2026. This decision changes the plan. It authorises no installation, data transfer or implementation.

## Context

At Kempegowda, a passenger arriving at 04:30 can just make the 04:45 bus in the private replay. One second later the recommendation moves to 04:55. A traveller can describe that delay in conversation, but eligibility still depends on an exact calculation. The same rule must hold across turns and after a change of plan.

## Decision

A foundation-model orchestrator interprets intent, asks follow-up questions, recalls preferences, weighs trade-offs between feasible options and explains decisions. Deterministic code owns timestamps, midnight rollover, transfer buffers, commitment locks, schedule conflicts, sensitivity simulations and integer-paise totals. The model may only repeat values returned by tools. It must never generate or calculate a timestamp, fare or transfer gap. The explanation layer receives only checked facts and reason codes. DoorFare trains no custom machine-learning models from scratch.

**Dependency direction.** Apps depend on the orchestrator. The orchestrator depends on the reality checker and core. The reality checker depends on core. Core depends on nothing and remains pure, offline and deterministic. The offline replay uses core directly without a model. The pending Milestone 1 browser bundle must do the same.

## Existing coverage

Coverage describes reusable [core code](../core-api.md) at the end of Task 6. No module has full platform coverage.

| Module | Core coverage | What exists or remains |
|---|---|---|
| Multimodal routing core | Partly | `planner.ts`, `transfer.ts` and `ranking.ts` compare one pinned journey and 42 onward options. |
| Commitment lock and replanner | Partly | `lock.ts`, `actions.ts` and `session.ts` protect booked legs and preview edits. Automatic recovery is pending. |
| Multi-source truth arbiter | Partly | `arrival.ts` preserves two dated schedules and selects the later arrival. |
| Honest fare ledger | Partly | `money.ts` and `totals.ts` separate exact amounts, ranges and missing costs. The replay cannot verify a checkout price. |
| Transfer-cliff simulator | Not started | A single arrival edit does not test delays at every transfer. |
| Friction modeller | Not started | The sample has fixed walks and allowances only. |
| Reality checker | Not started | Local eligibility checks exist. A plan-wide score and named diagnostics are pending. |
| Orchestrator | Not started | `explain.ts` already supplies facts and reason codes. There is no model loop. |
| Two-tier memory | Not started | Session history lasts one run. Persistent hard state and preference recall are pending. |
| Disruption sentinel | Not started | A manual replay does not detect disruption or coordinate recovery. |

## Consequences and amendments

Keep all of `packages/core`, the offline replay and structured explanations. The [four milestones](../02-Implementation.md) add deterministic feasibility checks, orchestration with bounded memory and a split-screen workspace. The arrival-time and fare-range model plans are superseded. [R28 and R29](../01-Requirements.md) replace the two parts of R21.

- **Amends 0001** on delivery order. Keep TypeScript, Node 24 and the disconnected first milestone. Milestone 4 owns the full web workspace. The Android schedule and web framework remain open.
- **Amends 0002** on deferred work. The old training evaluation and stage assignments no longer govern delivery. D01–D12 still govern the replay.
- **Amends 0007 D45** on task numbering. The browser bundle remains pending. Task 7 records this change. D53 still governs deterministic wording.

## Open decisions

1. Do distance checks need coordinates, given that the sample deliberately omits them and the recorded coordinates stay in the private repository?
2. Which model providers are allowed, and exactly which data may leave the device for a cloud model?
3. Should experiential memory use an existing product or an interface we implement ourselves?
4. Which web framework should we use, given the earlier React with Vite plan and the single-file approach tested in the offline browser packaging experiment?
5. Which database should hold hard state first, and how can we persist and restore the current non-serialisable Session without losing locks or retry receipts?

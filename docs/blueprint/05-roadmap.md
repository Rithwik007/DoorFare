# Delivery order

One task per review. S, M and L mean small, medium and large single-session changes. “After” lists dependencies. Only the named independent work may overlap. Task 8B delivered the replay page. Rithwik confirmed [Milestone 1 checks 2 and 3](../milestone-1.md) on 20 December 2026 (verified with DevTools Offline, network adapters connected).

## Milestone 2 · Which transfers survive?

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 9 · M · Checker boundary | 8B, 0009 and layout, current exports → pure workspace and ordered transfer records | R16 R25 R34. Reject forbidden imports. Find both boarded changes once and preserve overnight days. | None |
| 10 · M · Resolve evidence | 9, dated readings and D42 fare records → conservative time bounds and labelled ledger | R28 R29. Test earlier departure, later arrival, single and absent evidence, indicative, missing and subtotal cases. | 11 |
| 11 · M · Apply conditions | 9, transfer walks and supplied rules → original allowance and supported changes | R27 R36. Define bounds, default and rounding for the supplied walking pace multiplier. Apply it only to the walk inside the allowance. Test bounds, absent, unsupported, repeated and combined inputs. | 10 |
| 12 · M · Screen candidates | 10–11, hard rules and locks → admissibility, score counts and named conflicts | R26 R28 R29. A single veto or missing required fact blocks a high score. Test changed locks and an empty check set. | Tool contract review |
| 13 · L · Simulate delays | 12, baseline and candidate continuations → independent delay matrix and alternatives | R25 R26 R27 R36 A09. Report slack in seconds for every transfer. Flag zero and near-zero feasible slack as fragile using a supplied threshold. Keep negative slack infeasible. Test four offsets with and without conditions, equality, first break, missing continuation and unchanged baseline. | None |

## Milestone 3 · Can the traveller trust a change?

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 14 · M · Local tools | 13, [catalogue](03-tools-and-orchestrator.md) and core → checked read tools and draft commands in memory | R22 R24 R34. Match replay, return conditioned alternatives at zero delay and reject malformed handles, scenario commits and unsupported facts. | 17 |
| 15 · M · Grounding and disclosure | 14 and 0010, typed facts → local ledger, templates and deny-by-default filter | R23 R24 R33 A08. Inject swapped times, unsupported fares and nested private keys. Check two turns and zero denied sends. | 17 |
| 16 · L · First conversation | 15, scripted provider and temporary session → bounded loop with human confirmation | R22 R25 R26 R31 R33 R34. Test refusal, stale decision, valid lock, duplicate request, timeout and iteration limit. | 17 |
| 16b · M · Provider adapter and local trial | 16 and 0010 → Node-only OpenAI-compatible HTTP adapter, provider and key environment switch, placeholder example and tracked-secret test. Record the selected local model, size and version in this task. | R22 R23 R33. Manually replay the first conversation on explicitly enabled Ollama. Challenge the actual reply with a wrong number and prove suppression. Keep tests scripted, rejecting cloud selectors. Optional separate hosted trial only after explicit approval, settings, traveller permission and successful allowlist checks. | 17 |
| 17 · M · Replay repository | 13 and 0013, D12 histories → repository interface and memory adapter | R17 R32. Restore successes, before-create rejections and conflicts in order with exact lock and receipt equality. | 14–16 |
| 18 · L · Durable adapter | 17 and the turn contract from 16, approved runtime → transactional file store and turn records | R17 R32 A11. Gate the driver on [crash tests](04-storage.md#crash-and-restart-evidence-required), two writers and corrupted history on Windows. | 19 |
| 19 · M · Disruption preview | 16, approved 0014, supplied disruption or progress report (time, leg or stop, delay seconds, bounded pace) and immutable locks → checked slack and status | R09 R28 R29 R30 R35 A12. Return “No change needed” with slack where the plan holds. Preview only broken connections or hard failures. Test missed and unknown cut-offs, subtotal, no recovery and compound preview with zero writes. | 18 |
| 20 · L · Confirm recovery | 18–19, exact proposal and base revision → one supported replacement through the repository | R17 R30 R31 A10. Decline, race, confirm, retry and restart. Preserve locks byte for byte. Block compound edits. | 21 |
| 20a · M · Activation | 20 and 0014 → explicit activation command | R07 R17 R31. Test refusal, stale approval and replayed activation. | 21 |
| 20b · L · Atomic multi-leg replacement | 20a and 0014 → one revision for all reviewed changes | R09 R17 R30 R31 A10. Move bus and walk together. Reject the whole edit for a locked member. Test conflict, retry and restart. | 21 |
| 21 · M · Memory port and Hindsight adapter | 18, 0010 and 0011 → first the MemoryPort with empty in-memory and JSON test fallbacks, then the primary Hindsight adapter. | R32 R33. Test bounded values, malicious and malformed output, deletion, revocation, downstream disclosure controls and “No memory used” without services. Deterministic features never depend on memory. | 20–20b |
| 22 · M · Restore and disconnect | 20b and 21, saved trip and conflicting preference → M3 acceptance replay | R23 R30 R31 R32 R33 R34 A08 A10 A11. Compare exact records after restart. Deny provider, remove storage and compare supplied-input facts with zero network attempts. | Web design review |

**First end-to-end demo at Task 16.** Use a scripted conversation and no real provider. Show the recorded 04:37 arrival and the 04:55 recommendation. Ask about a 04:30 arrival. Show how one second breaks the 04:45 connection. Return to the recorded plan before saving a draft. Decline a lock and inspect the unchanged revision. Confirm a fresh review and retry the same request. Show exactly one new revision. This demonstrates control before a database or web UI is needed.

**Command boundary.** Tasks 20a and 20b are approved. Leave packages/core untouched until Task 19. Start Task 19 by writing decision 0014 on atomic multi-leg replacement and activation. Obtain Rithwik’s approval before changing core. Task 20 covers single-leg acceptance first.

**Deployment dependency.** Hosted Hindsight needs PostgreSQL. Hard state starts on SQLite under 0013. Keep its repository replaceable so a separately authorised adapter could share the PostgreSQL deployment later.

Rithwik may later choose to insert a thin chat page over the in-memory repository after Task 16 and before durable storage. The order above stands for now.

## Milestone 5 · Progress tracking

This work follows Milestone 3 and requires approval of [0015](../decisions/0015-on-device-tracking-boundary.md) at P1. Start implementation with P2 and P3 using simulated traces. P4 supplies the same input from another source. Milestone 4 retains its existing dependencies.

| Task | After and output | Coverage and proof |
|---|---|---|
| P1 · Privacy decision | After 22, review 0015 with Rithwik before starting implementation. | R37 N01. Set permission, data age, pace quality and coordinate isolation rules. Block further tracking work without approval. |
| P2 · Pure progress engine | After P1, supply a plan and derived position events to the checker. | R35 R36. Return status, seconds behind and a bounded duration multiplier when supported. Use simulated events without coordinates or device APIs. |
| P3 · Simulated trace replay | After P2, replay baseline and delayed events deterministically. | A12 R35–R37. Test a slow walker, a 20-minute metro wait, harmless delay, missed bus, GPS dropout and underground gap. Verify slack, missing evidence and locks. |
| P4 · Browser input | After P3, connect opt-in foreground matching to the same event contract. | R37 N01. Test manual “I am here” with permission denied, revoked or an unavailable stop file. Check raw location stays on device. |
| P5 · Preview trigger | After P4, crossing a supplied lateness threshold automatically requests the Task 19 preview. | R30 R31 R35 A12. Preserve valid connections, suppress duplicate previews and require traveller confirmation before any change. |

Closed-page or locked-phone tracking is outside the browser scope and would need a separately reviewed native app.

## Milestone 4 · One account of the journey

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 23 · M · API boundary | 22 and 0012, checked tools → separate Node entry and portable browser entry | R22 R31 R33. Test owner isolation, stale approval and browser dependency closure in process. | 24 with agreed contract |
| 24 · L · Split workspace | 22 and 0012, shared ledger → chat, timeline and review controls | R23 R24 R31 N02 A08 A10. Match all visible values, keyboard flow, screen-reader labels and refusal. | 23 |
| 25 · L · Disconnected delivery | 23–24 and M1 browser evidence, packaged sample → self-contained local mode | R32 R33 R34 A11. Cold reopen, edit and reset with API, model and store absent. Compare choices, amounts, facts, codes and request count. | None |

**Scope guard.** Defer live operator access, ticket import, bookings, GPS outside the proposed foreground adapter, distance, venue hours, additional feeds, Android, multi-device sync, a second hard-state database and custom training. Do not slip a cloud trial into a demo. Wider coverage needs its own evidence and permission.

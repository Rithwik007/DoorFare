# Proposed delivery order

One task per review. S, M and L mean small, medium and large single-session changes. “After” lists dependencies. Only the named independent work may overlap. Numbering assumes the next assignment starts the checker. [Milestone 1 checks 2 and 3](../milestone-1.md) still need their own browser task. They can proceed independently and must pass before claiming the first milestone or disconnected delivery.

## Milestone 2 · Which transfers survive?

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 9 · M · Checker boundary | Approval of 0009 and layout, current exports → pure workspace and ordered transfer records | R16 R25 R34. Reject forbidden imports. Find both boarded changes once and preserve overnight days. | M1 page |
| 10 · M · Resolve evidence | 9, dated readings and D42 fare records → conservative time bounds and labelled ledger | R28 R29. Test earlier departure, later arrival, single and absent evidence, indicative, missing and subtotal cases. | 11 |
| 11 · M · Apply conditions | 9, transfer walks and supplied rules → original allowance and supported changes | R27. Check absent, unsupported, repeated and combined conditions. Count the walk once. | 10 |
| 12 · M · Screen candidates | 10–11, hard rules and locks → admissibility, score counts and named conflicts | R26 R28 R29. A single veto or missing required fact blocks a high score. Test changed locks and an empty check set. | Tool contract review |
| 13 · L · Simulate delays | 12, baseline and candidate continuations → independent delay matrix and alternatives | R25 R26 R27 A09. Compare four offsets at each transfer with and without conditions. Prove equality, first break, missing continuation and unchanged baseline. | M1 page |

## Milestone 3 · Can the traveller trust a change?

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 14 · M · Local tools | 13, [catalogue](03-tools-and-orchestrator.md) and core → checked read tools and draft commands in memory | R22 R24 R34. Match replay and reject malformed handles, scenario commits and unsupported facts. | 17 |
| 15 · M · Grounding and disclosure | 14 and 0010, typed facts → local ledger, templates and deny-by-default filter | R23 R24 R33 A08. Inject swapped times, unsupported fares and nested private keys. Check two turns and zero denied sends. | 17 |
| 16 · L · First conversation | 15, scripted provider and temporary session → bounded loop with human confirmation | R22 R25 R26 R31 R33 R34. Test refusal, stale decision, valid lock, duplicate request, timeout and iteration limit. | 17 |
| 17 · M · Replay repository | 13 and 0013, D12 histories → repository interface and memory adapter | R17 R32. Restore successes, before-create rejections and conflicts in order with exact lock and receipt equality. | 14–16 |
| 18 · L · Durable adapter | 17 and the turn contract from 16, approved runtime → transactional file store and turn records | R17 R32 A11. Run [crash tests](04-storage.md#crash-and-restart-evidence-required), two writers and corrupted history on Windows. | 19 |
| 19 · M · Disruption preview | 16, supplied disruption and immutable locks → ranked proposals and risk warnings | R09 R28 R29 R30. Test missed cut-off, unknown cut-off, subtotal, no recovery and compound preview with zero writes. | 18 |
| 20 · L · Confirm recovery | 18–19, exact proposal and base revision → one supported replacement through the repository | R17 R30 R31 A10. Decline, race, confirm, retry and restart. Preserve locks byte for byte. Block compound edits. | 21 |
| 21 · M · Preference memory | 18 and 0011, allowed keys and permission → retain, recall and reflect | R32 R33. Reject out-of-range values. Prove consent withdrawal, deletion, hard-rule priority and unchanged records. | 20 |
| 22 · M · Restore and disconnect | 20–21, saved trip and conflicting preference → M3 acceptance replay | R23 R30 R31 R32 R33 R34 A08 A10 A11. Compare exact records after restart. Deny provider, remove storage and compare supplied-input facts with zero network attempts. | Web design review |

**First end-to-end demo at Task 16.** Use a scripted conversation and no real provider. Show the recorded 04:37 arrival and the 04:55 recommendation. Ask about a 04:30 arrival. Show how one second breaks the 04:45 connection. Return to the recorded plan before saving a draft. Decline a lock and inspect the unchanged revision. Confirm a fresh review and retry the same request. Show exactly one new revision. This demonstrates control before a database or web UI is needed.

Task 20 can exercise A10 with a supported single-leg recovery. Active-state transitions and an atomic bus-plus-walk replacement require a separately approved command design. If approved, insert **20a (M)** after 20 for explicit activation and **20b (L)** after 20a for one atomic set of reviewed replacements. Both can overlap 21. Test R07, R17, R30, R31 and A10 with the same receipts, a stale base and a locked member that must reject the entire set. Require both before testing active-plan replacement in 22. Otherwise keep that case open. A real local provider trial needs model and isolation approval under 0010. It is independent of the fake-only test suite.

## Milestone 4 · One account of the journey

| Task and size | After and inputs → output | Coverage and proof | Parallel work |
|---|---|---|---|
| 23 · M · API boundary | 22 and 0012, checked tools → separate Node entry and portable browser entry | R22 R31 R33. Test owner isolation, stale approval and browser dependency closure in process. | 24 with agreed contract |
| 24 · L · Split workspace | 22 and 0012, shared ledger → chat, timeline and review controls | R23 R24 R31 N02 A08 A10. Match all visible values, keyboard flow, screen-reader labels and refusal. | 23 |
| 25 · L · Disconnected delivery | 23–24 and M1 browser evidence, packaged sample → self-contained local mode | R32 R33 R34 A11. Cold reopen, edit and reset with API, model and store absent. Compare choices, amounts, facts, codes and request count. | None |

**Scope guard.** Defer live operator access, ticket import, bookings, GPS, distance, venue hours, additional feeds, Android, multi-device sync, a second database, custom training and external memory. Do not slip a cloud trial into a demo. Wider coverage needs its own evidence and permission.

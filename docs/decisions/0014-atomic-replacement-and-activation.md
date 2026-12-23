# 0014 · Atomic multi-leg replacement and explicit activation

**Status** · Proposed — autonomous default, pending user review. 23 December 2026. This was the reserved core decision (Task 19). It ends the freeze on `packages/core` for the changes below only.

## Context

A late overnight bus moves three legs at once: the transfer walk starts later, a later local bus replaces the planned one, and the final walk follows it. Core's only edit, `replaceLeg`, changes one leg and validates the journey after each change. Replacing the local bus alone overlaps the old walk (`journey_order`), so a valid recovery could not be applied one leg at a time. Activation of a draft itinerary (Task 20a) had no command at all. The canvas also padded clock fields itself because `clockText` was not exported (core-gaps #3).

## Options

1. Several `replaceLeg` commands in sequence. Rejected: the intermediate states are invalid, and a failure halfway would leave a half-changed itinerary.
2. A new atomic command that replaces a reviewed set of legs and validates only the final journey. Chosen.

## Decision

1. **`replaceLegs`.** The command takes `{op:'replaceLegs', journeyId, requestId, expectedRevision, replacements:[{legId, replacement}]}`, with between 1 and 8 members and each `legId` at most once.

   **Member checks.** Every member is checked against the current journey with the same rules as `replaceLeg`:
   - the leg must exist;
   - it must not be locked;
   - the replacement must keep the leg's id;
   - the replacement must be fresh (no lock, unknown reservation, upcoming, timetable only) and keep the reservation.

   **Applying.** All members are substituted, then the resulting journey is validated once (order, totals). Any failing member, including a locked one, rejects the whole set. A successful set produces one revision and one receipt, and the D12 replay and conflict rules apply unchanged. Error codes added: `replacement_set`, `duplicate_replacement`.
2. **`activate`.** The command takes `{op:'activate', journeyId, requestId, expectedRevision}` and moves the plan from `draft` to `active`. Legs and locks are unchanged. Any other plan state gives `plan_state`. It is a traveller control. It is never offered to a model.
3. **`previewReplacements(session, {journeyId, replacements})`.** Zero writes. It returns the base revision, the proposed journey, the before and after of each changed leg, and both totals. A locked member is reported as `locked_leg` with the leg id and `lockedAffected: true`, exactly as acceptance would reject it.
4. **`clockText`** is exported.

Everything else in core is unchanged, and all 141 earlier core tests pass. The offline demo page bundles core, so it was rebuilt.

## Recovery built on it (Tasks 19, 20, 20a, 20b)

- **Checker.** `proposeRecovery` takes a traveller-reported delay in whole seconds on the intercity bus.
  - **No change needed.** If the planned local bus is still catchable, it returns "no change needed" with the slack (R35).
  - **Locked leg at risk.** If a leg that would have to move is locked, it warns and proposes nothing.
  - **Otherwise.** It ranks up to three later local buses by earliest gate arrival, then fare. Each comes with a three-leg replacement set. The walk start is labelled `policy:reported_delay` (estimated), and bus times are labelled with their timetable row (scheduled).

  The booked bus is never touched.
- **Orchestrator.**
  - **Preview.** `previewRecovery` previews each set through core with zero writes and offers each option with its own one-use approval.
  - **Accept.** `acceptRecovery` recomputes the proposal and requires the same base revision and byte-identical content (otherwise `stale_confirmation`). It then writes through the command log, so a retry replays and a restart restores it.
  - **Start trip.** `activateTrip` uses a fixed request id, so a repeated tap replays.
- **API and web.**
  - **Routes.** `POST /api/recover` (preview only), `/api/recover/confirm` and `/api/activate`. All of them commit to the store before acknowledging.
  - **Sample night.** The page has a "Re-plan around a delay" panel with ranked options, a "Switch to this bus" button and "Start trip".
  - **Canvas and hero.** These show the re-planned bus from the saved journey.

## Consequences

- **Locks.** Locked legs are provably unchanged byte for byte in tests at core, checker, orchestrator and API level.
- **Validity checks.** Recovery applies only to the recorded corridor's sample journey. The checker's transfer screening matches the recorded legs, so after a recovery the feasibility and delay gauges for the moved connection are not shown rather than shown wrong. Re-screening a recovered journey would need the checker to accept a replaced onward leg; it is recorded as a follow-up.
- **Door-to-door planner.** The door-to-door planner (0025) re-plans the last mile from live timetables and does not use these commands.

## Blocks

Nothing.

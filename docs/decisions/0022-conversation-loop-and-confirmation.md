# 0022 · Conversation loop and traveller confirmation

**Status** · Proposed — autonomous default, pending user review. Task 16 implements it offline with a scripted provider only.

## Context

Task 14 built draft-only tools. Task 15 built the fact ledger, reply slots and disclosure filter. Something must now run a turn: choose tools, observe, stop safely, and make sure only the traveller can commit a change.

## Decision

1. **Opening.** `start` runs the recorded plan locally, with no model call, so a ledger always exists before the first payload.
2. **Turn.** At most eight iterations. Each builds the payload with `buildPayload` (denial means zero sends), asks the provider for one strict proposal, then runs one tool or renders one reply. The traveller's message is the only input; later iterations differ only by fresh facts.
3. **Proposals.** A closed union: a tool call or a reply template. The host binds the plan handle, request ID, expected revision, delay threshold (300 s, decision 0019) and the lock reservation (`user_says_booked`, source `policy:traveller_declared`). A model cannot supply handles, approvals or unknown tools (`invalid_proposal`).
4. **Typed-time guard.** A non-null arrival proposed by the model must equal a clock time the traveller typed in that message (`arrival_not_in_message`). This does not stop a wrong choice among typed times; the rendered what-if label shows the planned time.
5. **Stop reasons (closed family).** `replied`, `confirmation_needed`, `reply_rejected:<code>`, `tool_error:<code>`, `disclosure_denied:<code>`, `provider_timeout`, `provider_error`, `invalid_proposal`, `arrival_not_in_message`, `unknown_leg_alias`, `repeated_call`, `iteration_limit`, `internal_invariant`. Every stop other than a reply or a confirmation shows core's checked explanation with its plan label, never model text.
6. **Confirmation.** A draft tool ends the turn with a locally written sheet and a one-use approval bound to owner, draft content, evidence (scope, plan, revision), operation and base revision. Only the host functions `confirm` and `decline` act; no model proposal or chat message can. A new turn, a changed revision or changed evidence retires the approval. Inside `confirm`: a stored approval replays through core's D12 path first; otherwise the base revision, evidence and draft content are rechecked, a `blocked` screening refuses, and only then `applyCommand` runs. Exactly one revision results; a repeat confirmation returns `replayed` with no new receipt. Locks record a declaration, never boarding.
7. **Records.** Turn records hold codes and tool names only: no message, prompt, payload, handle or fact value.
8. **Timeout.** The host races the provider against a timer (default 30 s). On timeout or error the local fallback shows.

## Known limits

- Leg aliases carry no mode label to the model, so it can only choose a leg to lock by position (`leg_a` is the first leg). Task 24/16b should add a quotable label. Recorded in `docs/core-gaps.md`.
- Turn records are in memory only (Task 17 persists them).
- Compound edits remain previews until decision 0014.

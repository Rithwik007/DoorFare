# 0027 · Intent-only copilot for the door-to-door plan

**Status** · Proposed — autonomous default, pending user review. 23 December 2026.

## Context

The slot-grounded conversation (decisions 0021, 0022) works on the recorded sample's fact ledger. The door-to-door plan (0025) is built from live timetable searches with no ledger. Travellers still ask in their own words: "my bus is an hour late", "what if I miss the city bus", "how much will it cost".

## Decision

1. **The model chooses an intent, never words.** A Zod schema allows exactly `summary`, `leave`, `arrive`, `fare`, `report`, `miss`, or `late` with whole minutes 1–600, and no other field. Anything else — extra text, invented fields, out-of-range minutes — is refused and the deterministic rule reader answers instead (tested with a hostile fake model).
2. **Deterministic code answers.** `answerDoor` fills fixed sentence frames with strings the plan already holds: timetable results formatted by core, or the traveller's own entries. No model ever writes a time, fare or duration. This is stricter than slot grounding: there is no reply text for a model to get wrong.
3. **"Late" re-plans.** A late intent shifts the entered arrival on the host and re-plans only the last mile (0025); the answer describes the new plan.
4. **What leaves the machine.** With a provider configured (0023), only the typed question is sent, plus a fixed instruction. Questions with a coordinate-like pair are never sent. The plan, stop names and fares are not sent. Without a provider, or on any failure or timeout (20 s), the rule reader handles every question.
5. **UI.** The ask dock appears on the Door to door page once a plan exists ("answers come from your plan"), with suggested questions. It is hidden when showing an offline saved plan.

## Consequences

- The project's agentic layer now works on real trips, while the golden rule holds by construction.
- Questions outside the seven intents get the summary. Wider intents (for example "earliest train home" or "change my destination") would be new schema members with new deterministic handlers.

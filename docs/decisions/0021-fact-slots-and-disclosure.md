# 0021 · Local facts, reply slots and disclosure

**Status** · Proposed. Task 15 exercises the candidate policy offline. No provider has been enabled.

## What can a reply claim?

A model might see 05:12 for an earlier scenario and use it for the recorded journey. A bag of permitted numbers would accept that error. Instead, start a local ledger per conversation and issue a fresh fact ID for each registered field. Keep the call number, tool, turn, field path, native value, rendering, plan handle, owner/session scope, revision and provenance with the local record. The original frozen result supplies the evidence trail. Every new plan also runs `explain` for the same handle to supply the fallback.

A change of turn alone retires nothing. A change of plan or revision retires prior facts. A new result for a tool replaces its earlier projection, including omitted fields. The two draft tools share a replacement scope. Never revive an old ID when switching back to a plan. Resolve replies against the latest ledger for that conversation. The caller must advance it serially and refresh the plan after an external revision change. A historical immutable value cannot detect a change in another process. Retain no transcript, message or prompt in the ledger.

Use the replay row for its clocks, including the overnight conversion. For same-day continuation times on the drop day, use core's full elapsed text after checking the date with `renderService`. Use `durationText` and `formatAmount` directly. The latter prints ₹1045 without the grouping comma of the longer core fare equation. Only the complete indicative sum is eligible here. Nothing establishes a verified fare. Local place labels match the two reviewed endpoints of the replay. A repeated service name can denote separate departures, so option aliases bind to individual pinned references.

## What may the model write?

- Plain text with at least one slot such as `{{f12}}`. IDs start at one. No leading zero, alternative spelling, escape, nesting, adjacent interpolation or format specifier. Keep a space or newline before each slot unless it starts the reply. Allow punctuation after a slot. Treat a request to remove a what-if label (`|raw`) as a rejection.
- Scan the whole template before substitution. There is no numeric literal exception, even for step numbers. Accept only the English connecting vocabulary in [reply.ts](../../packages/agent-orchestrator/src/reply.ts), spaces, line breaks and the punctuation `.,!?:`. Names, times, amounts, scores, counts and durations must use slots. Reject unsupported input instead of rewriting it. The first offending span uses zero-based half-open UTF-16 offsets. Accepted bindings refer to the rendered output.
- The explicit number-word list covers zero through nineteen, twenty through ninety by tens, hundred, thousand, million, billion, lakh, crore, dozen, half, quarter, double, triple, first, second, third and fourth through fifth. The restricted vocabulary also rejects other number words, currencies, Roman numerals, non-English scripts and invented proper names. This conservative first version rejects some harmless prose. It does not understand natural language.
- The local renderer adds a visible what-if marker to edited or proposed values and an adjusted marker for conditions. A rejection returns the current core connection explanation unchanged with a separate plan label. Always display the label beside the fallback. Never display rejected prose. A rejection for an invalid ledger cannot quote any fallback.

**Remaining risk.** A model can still choose the wrong current slot or describe it incorrectly. Labels distinguish the recommended departure from the backup. Provenance separates a proposed change from the recorded plan. Use deterministic fallback on any failed check. Task 24 must always show the deterministic journey card beside chat. A08 remains partial until both surfaces are checked together.

## What can go to a provider?

[Decision 0010](0010-model-disclosure.md) excludes raw messages and exact facts. Task 15 asks for both in a new candidate projection. This proposal does not retroactively approve that expansion. Use the [disclosure table](../blueprint/03-tools-and-orchestrator.md#grounding-and-disclosure) and the reviewed [golden object](../../packages/agent-orchestrator/test/recorded-payload.json) for the offline trial. No live destination may use the expanded policy until it is approved. Keep Hindsight restricted to approved categories at every hop.

1. The trusted host supplies current approval for the destination and the field set, explicit enablement, traveller permission and the precise policy on each call. Missing, false, stale or extra inputs fail closed. Cloud remains off by default. The host must check revocation and the actual destination at dispatch. Environment settings grant no consent.
2. Build a fresh strict object. Keep tool names and descriptions. The host binds arguments locally because the original tool schemas include internal reference names and patterns. Send only current allowed fact IDs, kinds, labels, rendered values, provenance and closed codes. Replace private service and leg details with scoped aliases and the two endpoints with `origin` and `destination`. Store the reverse mapping locally. Never send the ledger or raw tool schemas.
3. Preserve the current typed message exactly on success. Reject coordinate-like pairs, known private names, identifiers and paths. Ask the traveller to remove coordinates before trying again. Never silently redact and send. Pattern checks cannot recognise every arbitrary address, name, encoded secret or identifying statement. Permission and minimisation remain essential.
4. Limit messages and templates to 4,096 UTF-16 units each, facts to 192, reason codes to 96, verdicts to eight and the serialized object to 32 KiB UTF-8. These are proposed conservative ceilings for this sample, not measured provider limits. Reject overflow. There is no logging path or transport.

Revisit the vocabulary, limits, per-conversation slot scope and exact field approval before Task 16b. Test real display behaviour and wrong-slot handling in Task 24.

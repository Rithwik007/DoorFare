# DoorFare local tools

The Node entry validates eight local tools with [Zod](../../docs/decisions/0020-local-tool-contracts.md). It runs on a trusted, parsed corridor sample. There is no provider, user interface or command application here.

## One call

```ts
const ctx = createContext(sample, {
  owner: 'local_owner', sessionId: 'local_session', journeyId: 'journey:recorded'
});
const step = callTool(ctx, 'planJourney', { arrival: null });
if (step.result.ok) {
  const alternatives = callTool(step.context, 'listAlternatives', {
    planHandle: step.result.data.planHandle,
    conditions: [{ kind: 'weather', label: 'rain' }]
  });
}
```

The host retains the returned immutable context and reads only `result` as the tool envelope. Success returns `{ok:true, tool, data, reasonCodes}`. Failure returns `{ok:false, tool, code, field}` and the old context. Use `catalogue` for descriptions and generated JSON Schema. Use `inputSchemas` and `outputSchemas` for runtime contracts. The local results contain private evidence. Never pass the context or results to a provider.

## Tools

Every tool except planJourney requires `planHandle`. Optional conditions are the checker’s supplied luggage, weather, late-night and pace inputs. Times use native service day and decimal seconds. Paise and offset counts are safe integers.

| Name | Access | Other inputs | Returned data |
| --- | --- | --- | --- |
| planJourney | Read | arrival as HH:MM, HH:MM:SS or null for recorded | Handle, status, arrival sources, ready time, earliest, primary, backup, selected gate and indicative fare ledger or null |
| explain | Read | None | Core sources, connection, backup, comparison and fare, preserving facts, codes and template text |
| checkFeasibility | Read | Optional constraints, conditions and journey/check acknowledgements | Score, verdict, checks, conflicts, unresolved and acknowledged unknowns |
| simulateDelays | Read | Required fragilityThresholdSeconds, optional offsets and conditions | Task 13 ordered original and adjusted series |
| listAlternatives | Read | Optional conditions | Zero-delay readiness, allowance, slack against the original departure, best retained onward service and remaining eligible alternatives in departure order |
| readItinerary | Read | None | Current journey, revision, locked leg IDs and ledger. An absent journey has revision zero and null journey and fare. |
| createJourney | Draft | requestId, expectedRevision of zero | Recorded seven-leg command and preview |
| lockLeg | Draft | requestId, expectedRevision, legId, reservation with state, source and observedAt | Declaration or import command and preview |

Constraints allow a deadline and terminal cutoff as service instants, budgetCapPaise, maxChanges and maxSingleWalkSeconds. An acknowledgement names exactly one journeyId and checkId. Only the traveller may supply one. Acknowledgements stay local to that screening call.

An onward continuation only demonstrates timetable feasibility. The original fare is indicative, including when all components have prices. This sample has one common onward fare. No seat, access right or reporting cutoff is inferred. A missing continuation only describes the retained sample.

## State and failures

Use a distinct host session key per logical session. The optional `session` is a trusted core session for that owner. The template comes from a separate recorded assembly. New plans and drafts are immutable context updates. Identical calls reuse their handles. A changed draft replaces the one pending proposal. `discardDraft` explicitly removes it. `withSession` lets the host supply updated core state. References to older revisions become stale. Never log the local owner, session, plan or draft.

A draft includes its handle, exact command, base revision and preview of changed legs, previous and proposed lock IDs and screening. A detached validation has no command receipt. The host session is unchanged. Task 16 must require fresh human approval and recheck the command before any write. A scenario is barred even if its edited time equals the recorded arrival.

- Any call can fail with `invalid_input`, `unsupported_request` or `internal_invariant`. The field is a fixed diagnostic name. No untrusted input or validator message is echoed.
- Handle consumers can also return `malformed_handle`, `unknown_handle`, `wrong_owner` or `stale_revision`.
- Both drafts reject `scenario_not_committable` and stale revisions. Invalid lock targets use `invalid_input` with `leg_not_found`, `already_locked`, `lock_transit` or `lock_departure` in the field.
- Pending names return `not_available_yet`. Task 19 owns replanUnlocked, Task 20 owns acceptReplan and Task 21 owns readPreferences and writePreference.

## Review

The public core unions generated in `src/core-sets.ts` are checked for exact equality at compile time. The checker supplies its enums at runtime. Review changes to the emitted catalogue before updating its digest. Run `npm.cmd --offline test` and `npm.cmd --offline run coverage` from the root. [Boundary rules](../../docs/blueprint/02-layout.md) apply to every package.

## Grounding a local reply

Start one ledger per conversation. Pass the last successful ledger and its returned context to the next call. A new plan always records its own explanation. Keep both objects local. Bind the active ledger to the current host session before rendering. On a revision change record the new plan first. Retain no turn text in the ledger.

```ts
const step = recordTool(null, ctx, 1, 'planJourney', {arrival: null});
if (step.ok) {
  const { ledger } = step;
  const departure = ledger.facts.find(f => !f.stale && f.field === 'primary.departure.value');
  if (departure) {
    const reply = renderReply(ledger, 'Departure at {{' + departure.id + '}}.');
    // Success carries text and traceable bindings. On rejection display
    // fallbackLabel alongside the unchanged local fallback.
  }
}
```

Slots have the form `{{f12}}`. Never use a literal number, place or service name. No escaping is supported. Use only the restricted linking vocabulary in [reply.ts](src/reply.ts). The renderer marks what-if and adjusted values. Unknown, stale and malformed slots reject the entire response. See [0021](../../docs/decisions/0021-fact-slots-and-disclosure.md) for limits and the remaining risk of a model choosing the wrong valid slot.

### Registry and disclosure

| Tool | Quotable fields and meaning | Kinds |
|---|---|---|
| planJourney | arrival.planning.value, ready.value, earliest.departure.value, primary.route, primary.departure.value, primary.gate.value, backup.route, backup.departure.value, fare.indicativeTotalPaise | Planning, ready, earliest, recommended, gate and backup instants, service names and complete indicative amount |
| explain | connection.facts.allowance.value, connection.facts.primary.slack, connection.facts.missed.shortBy.value, sources.facts.disagreement.difference.value | Transfer allowance, spare time, shortfall and recorded disagreement as durations |
| checkFeasibility | score, verdict, counts.run, counts.passed, counts.failed, counts.unknown | Feasibility score, verdict and check counts |
| simulateDelays | Each original.firstBreakSeconds and adjusted.firstBreakSeconds | First breaking delay per transfer as a duration |
| listAlternatives | best.route, best.departure, best.gateArrival, allowanceSeconds, alternatives.length | Best service, continuation instants, allowance duration and count of other eligible departures |
| readItinerary | journey.legs first from, last to and each mode, lockedLegIds.length | Endpoint and mode names, lock count |
| createJourney | command.legs first from, last to and each mode, plus the preview fields below | Endpoint and mode names, preview facts |
| Both drafts | preview.screening.score, preview.screening.verdict, preview.lockedAfter.length | Proposed score, verdict and lock count |
| Every success | reasonCodes entries | Closed tool reasons |
| Everything else | All other [reviewed fields](test/reviewed-fields.json), including missing amounts, raw explanations, internal references, evidence and command metadata | Local only, never quotable |

Task 16b must call `buildPayload(ledger, request)` immediately before each potential send. Only a successful `payload` can be used. Never merge in caller fields, tool arguments, private references, transcript, prompt history, raw catalogue schemas or alias maps. Bind arguments on device. Never log the payload or user input. A refusal means zero sends. For `coordinate_detected`, ask the traveller to remove the coordinate pair. Keep local replay available.

The [golden payload](test/recorded-payload.json) shows the entire proposed field set. The caller supplies the current message, policy `slots_v1`, provider, enabled flag, provider approval, field-set approval and current permission. All four flags must be true. The test sink is local. Decision 0010 currently excludes raw user text and exact trip values, so no live provider may use this proposal without a policy change. There is no adapter, environment access or model call here.

## Conversation loop (Task 16)

`start(sample, host)` opens a conversation on the recorded plan. `say(conversation, message, provider, {timeoutMs, maxIterations})` runs one bounded turn (default eight iterations) and returns a new immutable conversation plus a `TurnResult` (`stop`, locally rendered `text`, `label`, `calls`, `pending`). `confirm(conversation, approval)` and `decline(...)` are traveller controls; nothing a provider returns can call them. See [decision 0022](../../docs/decisions/0022-conversation-loop-and-confirmation.md). `scriptedProvider` is the only provider so far; it records each payload it was handed and can inject failures. Run the scripted demo with `npm.cmd --offline run converse`.

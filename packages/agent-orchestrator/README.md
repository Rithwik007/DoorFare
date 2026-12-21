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

# 0006 · First journey calculation

**Applied in Task 5** · Private sample v1. This implements [D01–D10](0002-domain-rules.md) under the [value types](0003-core-value-types.md) and [journey contracts](0005-journey-contracts.md). One adult, fixed endpoints, Asia/Kolkata. Identity, schedule and fare approval here applies only to this offline comparison.

## Evidence boundary

| Question | Choice | Reason | Revisit when |
|---|---|---|---|
| D32 · What feeds the browser? | Commit [one UTF-8 sample](../../sample/doorfare-sample.json) derived by [the Node tool](../../tools/derive-sample.mts) from the two exact file hashes at `fd09208`. Copy only named fields. | Regeneration detects byte drift. A parser validates structure and relationships. Provenance strings alone cannot authenticate a replacement dataset. | The pinned files change or external loading is proposed. |
| D33 · What does an alias mean? | Resolve each `sample:` key through a file name under research and a JSON Pointer. Empty pointer means the listing root. Use original zero-based selected_options offsets 00–41 before sorting. Keep raw IDs in research only. | The tool checks that the 42 original trip IDs are distinct. A pointer can recover the original without a mixed-case or unstable key. | Another dataset or duplicated trip needs a reviewed crosswalk. |
| D34 · Which identity fields are missing? | All lack direction, stop sequence, board and alight indices. Metro also lacks row operator, day and route ID. Listing lacks a trip ID. Onward rows lack explicit operator and day. Static supplies timing evidence only. | Dated context and local provider aliases do not verify missing service fields. Route text, headsign and calendar mask cannot supply them. | Verified operators, dates, ordered stops and trip mappings exist. |
| D35 · Which observation day and precision apply? | Drop .599 seconds from the UTC listing timestamp. Render 15 Dec 21:12:02 UTC as 16 Dec 02:42:02 IST. Keep the 15 Dec checked_date informational. | The check date equals the UTC date and differs from the local date. Its intended zone is unknown. D04 uses elapsed whole seconds. | The provider defines that date or subsecond evidence is required. |
| D36 · What was observed? | Mark listing times scheduled with the listing observation attached. Mark its price observed. Static, metro and onward times are scheduled. Mark walks, readiness, gate and edits estimated. | D09 distinguishes a schedule observation from a physical arrival. There is no evaluation instant, so ages are unknown. The displayed seat count is isolated and unverified. | There is an explicit evaluation instant or approved movement evidence. |
| D37 · Which calendar bits count? | For 17 Dec 2026 only, require Thursday bits 3 and 4 (zero-based) both set in the seven digits. Otherwise return `calendar_unverified`. | Monday-first and Sunday-first must agree. Orientation and exceptions are unverified. | An authorised calendar and exceptions become available. |

## Calculation boundary

| Question | Choice | Reason | Revisit when |
|---|---|---|---|
| D38 · Where do walks belong? | Round each walk up when used. Street walk and 900 s entry are separate. The 900 s transfer includes its walk. Flag a longer mandatory walk as a conflict. Use 16:00 as the default feeder attempt and null spare time for a miss. | Equality qualifies. The rounded feeder has zero slack. MGBS reporting and terminal access remain unknown. | A different walk, access need or terminal rule is approved. |
| D39 · Who owns an edit? | Use the later of the two approved scheduled arrivals, or the only approved record, or no transfer when unresolved. A valid explicit edit supplies only that calculation’s input. Pass null to reset. Keep the last valid result on failure. | A passenger assumption cannot change recorded times or session history. | A new dated source is approved or an editor lifecycle is assigned. |
| D40 · What is a distinct option? | Collapse matching dated leg references and endpoints. Preserve conflicting aliases, prefer the later known gate time and break equal representative times by alias. Reject inconsistent designated trips for one path. Exclude the primary dated onward reference for the backup. | D10 compares all tied complete amounts before eliminating any. A fare interval touching another, a subtotal or a missing amount cannot decide a tie. | A future feed presents conflicting fares for one path or multiple transfers. |
| D41 · How many legs commit? | Use seven legs and eight places. Assemble the default recorded calculation only. Submit fresh legs through create with caller-supplied journey and request IDs and fixed sample leg aliases. | The brief counts six but names four walks and three rides. Combining either terminal walk with a ride would discard an endpoint and its timing evidence. No prior session or scenario is an input. | The owner changes the endpoint list or assigns persistence. |
| D42 · How does a fare keep its observation? | Retain the existing component shape. Return the matching component, observation and age alongside the journey, linked by source. Use journeyTotal for the one-adult sum. | D08 requires integer money and distinct bases. Task 4 rejects extra fields on components and leg labels. A mixed sum has unknown age. | A versioned cost contract includes observation metadata or party pricing. |
| D43 · What can the result say? | Use “Private schedule replay · boarding unverified”, “No backup in this sample” and “No feasible onward bus in this sample”. Report readiness and the latest eligible-calendar departure when blocked. | The 42 retained direct rows cannot prove real-world access, seat availability, service exhaustion or campus entry. | The sample or authorised scope changes. |
| D44 · What can reach diagnostics? | Check generated bytes and source text. Buffer the root suite’s rendered output before release. Reject a detected pattern without echoing it. Exempt only the exact pre-existing invalid web literal once in each of two legacy source tests. | The research files remain private. The existing negative tests must remain unchanged. The rights review remains separate. | Another reporter, encoding or distribution surface is introduced. |

## Reproduction

From the repository root in PowerShell, with the pinned files in their original LF form and Node 24 installed, use the following commands. Only the first command writes the sample. The suite regenerates it in memory and compares bytes.

```powershell
node tools/derive-sample.mts
npm.cmd --offline test
```

No new dependency, network access, live lookup, replay command or browser page is required for this calculation. Distribution remains subject to the original rights and privacy review.

# 0007 · Replay and explanations

**Task 6 · Milestone 1, Check 1**. [Check 1](../milestone-1.md) uses the [pinned calculation](0006-first-journey-calculation.md) and [mandatory test audit](../milestone-1-coverage.md). Browser delivery and offline restart are still pending.

| Question | Decision and reason | Revisit when |
|---|---|---|
| D45 · Who writes the explanation? | Keep sentences, labels, comparison rows and the plain-text rendering in the pure core. The command selects an edit and releases the same public view the page will use. | Task 7 needs a different layout. Retain the shared text. |
| D46 · Which times and amounts appear? | Use local HH:MM, adding seconds only when nonzero. Use dated headings and say next day across midnight. Use whole minutes and seconds including “one second”. The explicit no-feasible template keeps seconds on the latest departure and uses “1 second”. Group paise and the digits returned by formatAmount for readable sums. Label missing components and subtotals. | A new locale or non-pinned date is approved. |
| D47 · How are sources and comparisons explained? | Keep the requested sentences intact and append readable source, basis and age notes. Ages remain unknown. Show only the latest missed departure, selected by aligned time, and its deficit through 60 seconds. Base the comparison on actual gate times and rejections. | Other approved schedules or evaluation instants arrive. |
| D48 · Which input changes the printout? | Default displays the recorded comparison and the listing as a scenario. An explicit edit replaces the second row and selects its detail. Accept one --arrival HH:MM[:SS] and one --json in either order. Invalid edits fail without a journey. Use npm’s --silent option for a clean JSON stream. | The interface supports more than one editable input. |
| D49 · When may output appear? | Run both required families in a child of the same Node executable first. Require successful exit and named passes in both families. Withhold output on process errors, failures, skips or no matches. A test-only additive failure fixture cannot remove any checks. Reuse the existing privacy filter on the entire proposed output before writing. | Check 1 requirements or Node’s test output change. |
| D50 · How is output encoded? | Write UTF-8 to the Node output streams. PowerShell 7 supports the rupee sign and middle dot. Avoid modifying the user’s console settings. | A supported terminal cannot display UTF-8. |
| D51 · When can goldens change? | Compare complete default and listing-scenario text with two committed UTF-8 files, normalising only line endings. The changing test count belongs to the command. Review deliberate wording changes against the decision and expected table before replacing a golden. Never update during tests. | The owner changes wording or evidence. |
| D52 · What does the ranking projection count? | The fixed changes value of 1 counts the direct onward service. The zero-based tripIndex of 5 selects that service in seven legs. There are two changes between the three boarded services across the whole journey. All retained options share this projection. D42 fare observations stay beside the components. | Multi-transfer or different boarding patterns are introduced. |

## Names visible to the traveller

| Source key | Human name |
|---|---|
| sample:metro_trip | metro timetable reference |
| sample:listing_8207 | operator listing |
| sample:static_8207 | static timetable |
| sample:onward_00 through sample:onward_41 | onward timetable reference |
| sample:transfer | transfer allowance |
| sample:walk_start | street walk estimate |
| sample:walk_metro | terminal walk estimate |
| sample:walk_transfer | transfer walk estimate |
| sample:walk_end | final walk estimate |
| policy:comparison | schedule comparison |
| policy:feeder | metro connection calculation |
| policy:transfer_margin | transfer calculation |
| scenario:edit | your what-if edit |

These keys are private implementation details. The printed replay and JSON use human source names. Generic age annotations apply to every value on the line. The replay describes the retained schedule only. Boarding conditions, reporting rules, access, seats, fees and checkout remain unverified.

## D53 · How can another caller explain the same decision?

`explainPlan(sample, result, baseline?)` projects the planner’s selections into frozen records. Each record has a closed reason code, the typed facts for that reason and the sentence rendered from those facts. The renderer has no access to a planner, a clock or a previous sentence. The existing text functions use the same templates. Invalid edits have their own record because no new plan exists.

- Keep labelled service instants on their original days. The time module aligns days and returns slack from readiness to the recommended departure. Zero qualifies. No recommendation means no slack. A missed trip carries the planner’s positive shortfall separately.
- Keep the reference of each pinned trip and the source keys inside the core. They identify evidence in this sample only. The public replay and its JSON still use human names. Exact seconds serialize as decimal strings under D04. The fare record includes the already calculated amount and components.
- Name the reason for the connection separately from the source decision. When departures differ, explain the gate ranking first. Otherwise identify the latest miss if one exists. The five golden scenarios check the wording and exact margins. An exhaustive template test exercises every reason code.

Revisit the projection when the sample gains verified trip identities or the owner approves a different public data contract.

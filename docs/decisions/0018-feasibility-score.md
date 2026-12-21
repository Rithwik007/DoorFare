# 0018 · Feasibility verdicts and score bands

**Status** · Accepted by Rithwik. Amended in Task 13 to cover explicit acknowledgements. The ceilings and high-score threshold are assumed placeholders. They have no empirical calibration.

## What does a score mean?

[Blueprint 03](../blueprint/03-tools-and-orchestrator.md) proposes a passed-check fraction. [R26](../01-Requirements.md) requires a single hard failure or missing required fact to prevent a high score even if hundreds of other checks pass. Task 12 specifies zero for the empty case in place of the blueprint’s earlier suggestion of an absent score.

Run one check per subject. Exclude unsupplied optional constraints. Count each check once, including each required unknown and each advisory check. An observation on a passing check does not add another check. With no checks, return `no_checks` and 0. Otherwise use integer division to compute `floor(100 × passed / run)`. Take the smaller of that percentage and the ceiling from the first matching row. Only the counts of check outcomes, severities and advisory flags matter. A score measures rule coverage and success. It cannot predict the chance of making a connection.

| First applicable result | Verdict | Maximum | Basis |
| --- | --- | ---: | --- |
| Any hard failure | blocked | 25 | assumed |
| Required failure or unacknowledged unknown, including any hard unknown | needs_evidence | 60 | assumed |
| Any advisory issue or resolved disagreement | admissible_with_advisories | 90 | assumed |
| All run checks pass without advisories | admissible | 100 | definition of the scale |

**High** begins at 80 inclusive, assumed. The single policy object is [scoreBands](../../packages/reality-checker/src/score.ts). The bands separate vetoes from missing evidence and reserve the maximum for clean results. Revisit these choices with Rithwik before exposing them as policy.

Adding one failure or unknown holds the numerator fixed and increases the denominator. It can only retain or lower the ceiling. From an empty set the first non-pass also scores zero. Both veto ceilings are below the high threshold. Check order has no effect. The [score tests](../../packages/reality-checker/test/score.test.ts) include a single veto among 200 passes.

## Which facts decide the verdict?

- All hard checks stay mandatory when applicable. The two evidence checks default to required. A caller can explicitly make either advisory by omitting it from a supplied required set. Every applicable check still runs. Hard failures always block. An unacknowledged unknown mandatory check withholds recommendation. A missed required reporting cutoff is a failed required check. It also withholds recommendation.
- A transfer gets one timing check and one evidence check covering both events. Apply [0016](0016-evidence-policy.md) to the supplied comparable readings. The latest arrival and earliest departure control the margin. A disagreement remains visible even on a successful check. The replay’s explicit what-if arrival replaces only the calculation input. A missing selection fails the transfer and leaves the departure evidence unknown. A rejected [0017](0017-transfer-conditions.md) condition withholds dependent conclusions.
- The reporting cutoff is the latest acceptable terminal-ready instant. Compare it with incoming arrival plus the applicable allowance. No evidence means unknown. A hard deadline instead compares the final gate arrival. Equality qualifies throughout.
- A cap covers the supplied journey’s ledger. Compare the full range when present. If the cap lies inside a range below its upper bound, the outcome is unknown. Any missing component also yields unknown, even when the subtotal already exceeds the cap. Retain evidence quality and coverage together. No checkout proof is inferred.
- Compare each locked leg against the caller’s trusted original committed journey. [D26–D27](0005-journey-contracts.md) preserve the full leg alongside the compact lock. The public core identity key and canonical validated leg cover the native service day, both times, fare, endpoints and lock. A missing leg, removed lock, different service in a scenario, or unrecognised new lock conflicts. A locked candidate without a baseline lacks evidence. An unlocked journey with no prior locks passes explicitly. A detached proposal cannot authorise a booking.
- Use boarded changes over the full journey. Time every walk, replacing only covered transfer walks with their adjusted durations. A known excessive walk fails even if another walk is unknown. Missing durations otherwise withhold the check.

## Recorded result

Five of six checks pass. The terminal cutoff is unknown. The raw score is 83 and the accepted ceiling gives 60. The 420-second arrival disagreement is an advisory on a passing evidence check. The [screening tests](../../packages/reality-checker/test/screening.test.ts) also cover the five fixed selections with and without conditions. No candidate is ranked or changed.

## Task 13 amendment · Explicit acknowledgement

A traveller can accept a named unknown for one journey and one screen. Submit its exact check ID and the current journey ID on that candidate. No consent is inferred, persisted or copied between options. Only a check that ran with required severity and unknown status qualifies. Reject unmatched journeys, unrun IDs, duplicates, known outcomes and any hard or advisory check. In particular an unpriced budget remains a hard unknown. Accepting a missing time reading cannot waive the separate hard transfer check.

Retain the check, its facts, required severity and unknown count. Set its reason to `acknowledged_unknown` and flag it as an advisory. List it in `acknowledgedUnknowns` instead of the unresolved `missingEvidence`. All other blockers still apply. The score formula is unchanged. An acknowledged unknown caps the score at the assumed advisory ceiling of 90 even with hundreds of passes. The high-score veto still covers all hard failures and unresolved mandatory gaps.

On the recorded journey explicit acceptance of `terminal_cutoff/leg:intercity` gives `admissible_with_advisories` and 83 from five passes in six checks. The reporting cutoff is still unknown and the 420-second disagreement remains visible. No acknowledgement establishes a boarding right.

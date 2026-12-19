# Milestone 1 · R16 and A05 coverage

This audit concerns the core and the offline replay in [Check 1](milestone-1.md). The disconnected page and restart checks are separate. The replay runs all tests beginning with R16 or A05-core before releasing a journey. The table names the proofs for each clause.

| ID | Clause | Exact test names |
|---|---|---|
| R16 | All 14 leg fields across create, replaceLeg elsewhere, lockLeg elsewhere and strict JSON | `R16 every untouched leg field survives creation, another replacement, another lock and JSON` |
| R16 | Revisions advance and earlier versions retain their data | `R16 every untouched leg field survives creation, another replacement, another lock and JSON` |
| R16 | Leg and journey wire fields, optional seller, costs, time order and continuity | `R16 journey preserves every leg field and round trips through strict JSON` · `R16 strict journey and leg wire formats reject derived data and malformed input` · `R16 continuity and temporal order use aligned seconds without guessing unknowns` |
| R16 | Full dated identity, repeated stops and ordered positions | `R16 complete identity preserves the native overnight day and repeated stops` · `R16 zero-based boarding and alighting must exist in order` · `R16 canonical key includes every field and the ordered loop indices` · `R16 transit requires identity, provider, correct day and the selected stops` |
| R16 | Reject missing fields, service number alone and incomplete references used for verification | `R16 verified identity rejects each missing field individually` · `R16 replay references are never accepted as verified services` |
| R16 | Original service date survives overnight rendering | `R16 complete identity preserves the native overnight day and repeated stops` |
| A05 | 28:37 renders as 04:37 the next day and both competing edit orders protect the booked leg | `A05-core lock survives both orderings and 28:37 rollover on the original day` |
| A05 | Both sides of the inclusive 15-minute threshold and the one-second miss | `A05-core both transfer outcomes are selectable with the lock tests` |
| A05 | Both actual planner recommendations on the pinned sample and recorded service day | `A05-core pinned overnight service and both recommendations across the one-second boundary` |
| A05 | Default, reset, disagreement and row order | `A05-core default, reset, unresolved arrival, invalid edit and stop difference` · `A05-core 200 seeded permutations preserve the complete serialised planner result` |

### Audit notes

The earlier leg round trip covered a detached record. It did not follow one untouched leg through the command sequence. The synthetic threshold check used transfer arithmetic. The pinned five-row test used a different prefix and would not run in the replay gate.

The new R16 test covers id, mode, provider, optional seller both present and absent, from, to, departure, arrival, identity, cost, lock, reservation, progress and tracking at revisions 1, 2 and 3. The untouched leg starts fresh. The third leg gets a lock, which survives strict JSON. A separate A05-core test protects a non-null lock in both competing edit orders.

The pinned A05-core test checks the original date, overnight rendering, 900-second allowance, the earlier departure, a one-second miss, the later departure and the default. This proves the sample calculation only. The calendar, boarding conditions and access remain unverified.


### Browser evidence for R16 and A05

**2 of 2 Milestone 1 targets complete** — R16 and the core of A05. Rithwik confirmed both browser checks on 20 December 2026 (verified with DevTools Offline, network adapters connected). The [page tests](../tools/demo/demo.test.mts) execute the embedded code against the replay, the two golden transcripts and all five expected rows. They check invalid edits, reset and a fresh execution. The [manual checklist](milestone-1-browser-checks.md) records both confirmations.

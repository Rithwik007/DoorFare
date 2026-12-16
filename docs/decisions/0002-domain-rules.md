# 0002 · Domain rules for the first offline journey

**Status** — accepted for Stages 1–2, 17 December 2026. Provisional rules below are executable defaults for the private replay. They make no assertion about operating conditions. Revisit a rule in a new numbered decision when its evidence changes.

[0001](0001-technology-stack.md) records the owner’s choices. This record resolves [review §§1–2](../review/00-document-review.md) for the first milestone. Scope is defined by the [three exit checks](../milestone-1.md), independently of the later release cases in [requirements §7](../01-Requirements.md). No acceptance case has run against a product yet.

## What the offline replay may claim

### D01 · Where does the edit run and what is being changed?

**Decision.** Stage 2 runs the TypeScript calculation in a disconnected browser from a self-contained local file. Edit the assumed arrival at Kempegowda BS on 17 December 2026. The initial view compares sources. An explicit edit selects a what-if scenario for that stop only. Keep both original times visible and allow reset. A cold open starts at the source comparison. No saved passenger state, location of any kind, live call, server, prediction or notification is required or allowed here.

**Reason.** A passenger can test a delay without changing the reservation, the final deadline or the source observations. A cached result alone cannot answer a new input.

**Provisional?** No for this milestone. **Revisit if** the owner changes the delivery platform or authorises persisted edits. Covers review §1, milestone blocker 1 and the permission and cache questions.

### D02 · Which journeys and evidence are eligible?

**Decision.** Replay one adult from the street by Next Galleria Mall in Punjagutta (also written Panjagutta in the evidence) via MGBS and Kempegowda BS to CHRIST Central Campus Gate 1. Use [the prior record](../../research/prior-journey.json) and [the listing](../../research/observed-8207.json) pinned at Git commit `fd092084adaca1e8581c874ce46d56ca3db91b0f`. Use the dated recorded metro, intercity and retained direct onward options only. The 15 December position samples cannot verify the 16 December departure or 17 December onward trip.

Eligible means passing the recorded sample’s time and stop constraints. Reject invalid times, impossible ordering, mismatched dates, mismatched endpoints and any known hard-constraint violation. Do not relax constraints automatically. If a requested constraint needs missing evidence, report it as unverified and withhold a recommendation for that request. Missing reporting time, boarding rights, accessible paths, actual seats and terminal cut-offs remain unknown for the example. Always label the result “Private schedule replay · boarding unverified”. Never treat it as a confirmed real-world trip. Keep recorded coordinates private and out of the page, tests’ output and logs.

**Reason.** The onward rows are preselected direct trips with a 3,500-paise fare. The full datasets, rights, alternative candidates and the 700 m / 500 m Hebbal search are unavailable for independent regeneration.

**Provisional?** Yes. **Revisit if** authorised calendars, stops, full candidates, accessibility and operator rules are supplied. Covers R01–R03, A01 and the worked-case assumptions.

### D03 · What identifies a service, leg and observation?

**Decision.** Give a journey a stable local ID and revision. Preserve each leg’s unique ID, mode, provider, endpoints, time bounds, cost basis and lock state across unchanged revisions. A transit identity requires operator, original service date, route, direction, trip and ordered stop sequence. Include boarding and alighting sequence positions so repeated stops remain distinct. A seller is a separate source. A service number or a calendar ID cannot identify a vehicle. A walk or personal ride uses its leg ID and supplied endpoints, with no transit key.

Reject an incomplete verified service identity. The sample lacks some identity fields. Refer to its records by pinned file and record path, explicitly mark identity incomplete and never manufacture direction or sequence numbers. Keep that reference stable when sorting results. A pinned row is sufficient for a replay. It cannot authorise a live match.

**Reason.** A record can demonstrate a timing decision without proving an operator-to-feed mapping.

**Provisional?** No for service identity, yes for sample references. **Revisit if** a verified crosswalk and ordered stop data become available. Covers R16 and review §1, blocker 4.

## Time and transfers

### D04 · How are overnight times stored and compared?

**Decision.** Use a valid Gregorian service day and a non-negative, unbounded integer number of seconds from that day’s midnight. No modulo-day storage. Use arbitrary-precision integers for elapsed seconds, with base-10 integer strings if serialised through JSON. Reject negative, fractional, non-finite or imprecisely supplied seconds. Parse elapsed hours without a 23-hour cap. Minutes and seconds must each be 00–59. An omitted seconds field means 00. Render on a separate calendar day in Asia/Kolkata, fixed UTC+05:30 with no daylight saving for this scope.

Keep the native service day on each record. For comparisons align both sides to the same reference day by adding 86,400 seconds per calendar-day difference. On 16 December, 28:37 equals 103,020 seconds and renders as 04:37 on 17 December. A 17 December 04:55 departure becomes 104,100 seconds on the 16 December axis. Rendering or changing the host timezone must not change eligibility. The browser edit is a wall time on 17 December, accepting HH:MM or HH:MM:SS from 00:00:00 to 23:59:59. Reject invalid edits without replacing the last valid result.

**Reason.** After-midnight transit services and local departures can have different original service days. Wall-clock sorting would lose that distinction.

**Provisional?** No for service seconds. **Revisit if** expansion introduces other time zones or offset transitions. Covers R16, A05 and review §1, blocker 2.

### D05 · Exactly when can the passenger transfer?

**Decision.** On the common service-day axis a departure qualifies if and only if its whole seconds are greater than or equal to arrival plus the allowance, subject to D02. Equality qualifies. Reject one second short. Never round clock times down to minutes. Round a positive fractional walking duration up once to a whole second before arithmetic. At Kempegowda use 900 seconds **including** the 489-second transfer walk. Add no second walking allowance. If a known mandatory walk exceeds the allowance, reject the assumption for that connection and flag the conflict.

| Assumed arrival | Earliest allowed departure | First qualifying departure in the sample |
|---|---|---|
| 04:30:00 | 04:45:00 | 04:45:00 |
| 04:30:01 | 04:45:01 | 04:55:00 |
| 04:37:00 | 04:52:00 | 04:55:00 |
| 05:00:00 | 05:15:00 | 05:15:00, route label beginning 347-C |
| 08:00:01 | 08:15:01 | None in the retained sample |

**Reason.** The recorded 15-minute transfer budget includes movement between bays. T10 truncates seconds and cannot test the second row.

**Provisional?** No for inclusive comparison. Yes for the allowance and estimated walks. **Revisit if** field walks, access needs or a verified boarding cut-off invalidate the budget. Covers R02, A05 and review §2.

### D06 · What does the first-mile allowance include?

**Decision.** The metro station-entry allowance is 900 seconds including station access from the entrance to boarding. The street-to-entrance walk is separate. Its recorded 16.5 seconds becomes 17 seconds for scheduling. Subtract 900 and 17 from the 16:15:17 metro departure to obtain **16:00:00** as the indicative leave-by time. The raw estimate leaves only 0.5 seconds of slack. The rounded schedule leaves none. Leaving one second later misses this sample feeder. The 74-second MGBS walk follows the 16:29:12 metro arrival, giving 16:30:26 before any unverified reporting requirement.

At the other end add the separate 171.5-second walk as 172 seconds to the final bus-stop arrival. Display the walk as an estimate. Never claim campus entry. The two terminal walks, station entry and last walk have distinct endpoints.

**Reason.** The saved field is specifically a station-entry allowance. Counting the outdoor walk separately makes the half-second edge reproducible and exposes how little margin the example has.

**Provisional?** Yes. **Revisit if** a measured continuous path or station policy establishes different inclusion, duration or required margin. Covers R05 and review §2, first-mile and gate estimates.

### D07 · Which time wins when evidence disagrees?

**Decision.** Approve only the two dated Kempegowda arrival records for this private comparison. The listing is the observed operator schedule of 04:30, while the static timetable gives 04:37 for the same next-day stop. Neither is an observed physical arrival. Show both values and their seven-minute disagreement. With two approved, dated, comparable inputs use the later one, 04:37. With one use it and label single-source coverage. With none report unknown and withhold a computed transfer. Mismatched or undated inputs cannot participate.

An explicit scenario under D01 replaces the planning input only for that calculation. Restoring the comparison selects 04:37 again. A changed scenario never rewrites evidence or changes a booked departure.

**Reason.** The earlier time alone makes a tight 04:45 option look possible. Replay approval is internal and gives no external reuse rights.

**Provisional?** Yes. **Revisit if** matched arrivals establish source reliability or the criteria for “credible” and “fragile” are validated. Covers R18 and review §2.

## Prices, explanations and selection

### D08 · How are amounts combined?

**Decision.** Accept only whole, non-negative safe integer paise at every numeric boundary. Reject overflow, fractions, inverted bounds and malformed amounts. An explicit zero is known. Missing is distinct from zero and from sold out. Treat an exact amount as a closed interval with equal ends. Represent an estimate by inclusive lower and upper paise. Add lower ends and upper ends independently and preserve every component’s source and basis. The table applies in either order and to any number of components, from highest priority down.

| Inputs to the sum | Result and label |
|---|---|
| All missing, or no evidence | Missing amount. Never display a zero subtotal. |
| Some missing | Subtotal of known components only, with missing items named. Preserve the known part’s exact or range basis below. Never rank a subtotal as a complete fare. |
| Complete, at least one estimated | Estimated total range, even if the interval collapses to one amount. |
| Complete, published and observed | Indicative mixed total. Preserve the distinct bases. |
| Complete, only observed | Observed sum, indicative for this trip. No checkout claim. |
| Complete, only published | Published sum, indicative for this trip. |

Use one adult. Treat the metro and BMTC amounts as schedule-derived published references in this replay, with original tariff verification unknown. The operator price is observed. The three fare components give 4,000 + 97,000 + 3,500 = **104,500 paise**, indicative for the supplied fares. No checkout total is known. Walking has no fare component in this example. Never add a zero fee for unverified extras. An explicitly required but unpriced component changes the total to a subtotal.

**Reason.** The sample mixes timetable amounts and a booking-page observation. A numeric sum cannot establish a final payable amount.

**Provisional?** No for integer accounting and missing values. Yes for the sample tariff classification. **Revisit if** dated tariff rules, fees or checkout evidence become available. Covers R04, R06, A01.

### D09 · How are values explained and aged?

**Decision.** Label each time or price with basis, source and age. Use scheduled for timetable times, published for tariff references, observed for the recorded listing, estimated for walks and hypothetical arrivals, and missing for absent evidence. Show the operator time as a scheduled time observed on the listing. Distinguish an edited scenario from an actual arrival. Mark gate times estimated because they include a walk.

Compute age only from a recorded observation instant and an explicit evaluation instant, in elapsed whole seconds. If either is missing or the observation is in the future, age is unknown. Never use feed versions as observation timestamps. For combined values preserve source ages and show the oldest age only when all ages are known. A scenario has no observation age. Label it unknown. No clock read or network refresh is needed in the core.

**Reason.** “Scheduled” cannot accurately label the entire itinerary. The age of one price is not the freshness of a whole route.

**Provisional?** Yes for display wording and aggregate age. **Revisit if** richer provenance or usability testing warrants a different presentation. Covers R05, R18, R21, N02.

### D10 · Which journey wins and what is the backup?

**Decision.** Start from D02 and D05. Collapse identical paths with the same dated leg references and endpoints. Preserve conflicting evidence under D07. Rank over the complete remaining sample, independent of row order.

1. Earliest arrival at Gate 1 including the final walk wins. A missing final arrival cannot win a timed recommendation.
2. Among ties, prefer fewer changes. Count transitions between distinct boarded services. Walking between them adds no extra change.
3. Among remaining ties, eliminate a candidate if another complete total is strictly cheaper. For ranges this requires the cheaper upper end to be below the other lower end. Overlapping or touching ranges, unknowns and subtotals cannot establish a cheaper option. Compare the entire tied group before eliminating anyone.
4. Of the survivors prefer the latest known leave-by time. If any surviving leave-by is unknown, skip this criterion. If still tied, use ascending stable record reference as a display order only and label the substantive tie.

Display the earliest qualifying departure separately even when another bus reaches the gate sooner. For the backup, exclude the recommended onward trip, then repeat the same ranking on the remainder. Display one primary and at most one backup. If no backup qualifies say “No backup in this sample”. If nothing qualifies say “No feasible onward bus in this sample”. Never infer that all services have ended. Mention the blocking constraint without relaxing it.

**Reason.** An earlier departure can arrive later. A stable selection rule prevents pre-sorted research rows from deciding the result by accident.

**Provisional?** No for the owner’s four ranking priorities. Yes for tie display and the single-backup limit. **Revisit if** alternative journey evidence or passenger tests justify changing secondary presentation. Covers R02–R05 and review §1, blocker 2.

## Commitments and edits

### D11 · What can a replan change?

**Decision.** A local lock preserves operator, service day, trip, departure, boarding and alighting. Freeze the pinned reference when replay identity is incomplete. Reject attempts to replace a locked leg, keep its original record and revision, and never infer booking or boarding from a selected result. Changing an assumed alighting time can change the onward recommendation without changing a locked service. A known missed reporting cut-off is a conflict. An absent cut-off stays unknown. The sample has no verified booking.

**Reason.** An editable transfer estimate does not imply authority to change a commitment.

**Provisional?** No for lock protection. **Revisit if** a later task defines explicit user-authorised replacement or verified cancellation. Covers R07, R09 and A05.

### D12 · What happens on retry, conflict or concurrent edits?

**Decision.** Scope command identity to a stable local journey ID plus request ID. Require both before mutation. The payload includes operation, expected revision and all operation inputs. Compare validated values structurally, ignoring object key order. Array order, field presence and values matter. A preview is read-only and consumes neither a revision nor a request ID. Acceptance is a distinct mutation with its own request ID and the preview’s base revision.

For each journey process commands serially in the following order. An absent journey starts at revision 0 for create only. Successful create produces revision 1. Each later accepted mutation advances once. Keep outcomes for the lifetime of this in-memory journey session.

| First applicable condition | Response | State effect |
|---|---|---|
| Missing identity or invalid payload | Reject as invalid. Return latest revision if identifiable. | No mutation or receipt. |
| Known key, same payload, including after later edits | Replay the original outcome and original result revision. Return current revision separately. | No reapplication or rollback. |
| Known key, different payload | Reject request-ID conflict and return latest revision and current plan if present. | Preserve the original receipt. |
| New key, stale or future revision | Reject revision conflict and return latest revision and current plan if present. | Remember the rejection. No change. |
| New key, current revision but invalid action or lock violation | Reject with reason and latest revision. | Remember the rejection. No change. |
| New key, current revision and valid change | Apply once and return the new revision and plan. | Store the successful outcome atomically with the revision. |

A corrected command needs a fresh request ID. Two valid edits against revision 1 with distinct IDs yield one success at 2 and one conflict reporting 2. A retry of the winner after revision 3 replays result 2 and reports current 3. Neither operation can overwrite a locked leg. Replaying a rejected command returns its original rejection plus current revision. The read-only sample resets on cold open. No durable or cross-device guarantee is implied.

**Reason.** Checking identity before revision makes an authentic retry safe after intervening edits. Returning current state avoids silent lost updates.

**Provisional?** No for conflict safety. Yes for in-memory retention. **Revisit if** persistent edits or multiple devices are introduced. Covers R17, A05 and review §1, blocker 3.

## Deferred, with owner stage

All entries below are outside the first two implementation stages. “Unknown” records missing evidence. A deferral cannot enable a service or grant data rights.

| Owner stage | Deferred issue and evidence required | Rule until then |
|---|---|---|
| 3 · Passenger UI | Search aliases and road sides beyond the example, accessibility and luggage constraints, full three-choice display, relaxation policy, offline persistence and deletion. Verified UX and accessibility criteria unknown. | Fixed endpoints, one backup, text explanations, no automatic relaxation or passenger storage. |
| 3 · Tickets and handoff | Import format, group tickets, mismatch fields, return-state prompt, entitlement, walk-up confirmation, cancellation authority and approved link targets. Sources unknown. | No upload, handoff, inferred booking or replacement of an existing commitment. |
| 3 · Lifts and fares | Lift confirmation, feeder recovery order, shared capacity, split vehicles, concessions and fees. Local policies and reporting times unknown. | Single adult. Unknown contribution remains missing. No claims about feasible boarding. |
| 3–4 · Identity and editing | Informal ride identity, device ownership, receipt retention after restart, multi-device conflict resolution and stale-quote precedence. Durability needs unknown. | Session-local only. No live quotes. |
| 4 · Location and alerts | Pre-trip permission, public feed versus phone permission, 90-second freshness policy, three-minute inference window, deduplication, approach thresholds, branch scoring, recovery and unchanged-action warnings. Field accuracy unknown. | No GPS, location access, tracking or notifications. The page explains an edit inline. |
| 4–5 · Evidence and routing | Approved service mappings, completeness, “credible” and “fragile” thresholds, last services, terminal paths, transfer margins, alternative drops and verified access. Measurements and reuse rights unknown. | D02, D05–D07 apply only to the private sample. Reassess Android at Stage 4. |
| 5 · Operator access | Seller mapping, allowed query fields, licence, challenge handling, retries, rate limits, 60-second listing boundary and clock changes. Permission unknown. | R19, R20 and A06 stay gated. A disabled lookup proves no integration. Never run the research lookup. |
| 5 · Performance and pilot | N03 retains 100 representative requests, schedule p95 under three seconds, optional lookup deadline of 25 seconds and offline open within two seconds. Hardware, workload, timing protocol, further budgets and 20-pair / five-trip pilot adequacy are unknown. | Preserve the targets without claiming measurement. The five-minute walkthrough is a review procedure. |
| 5–6 · Release and learning | Emergency controls, full A01–A07 release gate, permitted labels, forecast horizons, model versus baseline criteria, A06 price restrictions, rollback and expansion thresholds. Sufficient data unknown. | No training, generated prices or predicted inventory. A milestone replay cannot establish launch readiness. |

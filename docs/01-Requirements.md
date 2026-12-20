# DoorFare software requirements

Initial specification v0.1, 16 December 2026. The original proposal covered Android travellers between Hyderabad and Bengaluru. The direction change below governs the current platform. All journey times below use India Standard Time.

## 1. What the passenger should be able to do

A passenger chooses complete journeys between two places, including how to reach the boarding point and how to get from the drop to the door. They can leave the plan open, reserve one leg elsewhere, or walk up where permitted. A change to one connection should never silently replace another commitment.

**A concrete decision.** On 16 December the [operator](https://www.tgsrtcbus.in/) listed service 8207 from MGBS at 17:30 to Kempegowda at 04:30 the following day. With 15 minutes to transfer, a 04:45 connection just fits. The [community timetable](https://github.com/reclaimchennai/tgsrtc) says 04:37. DoorFare should show the 04:55 option before the passenger commits and explain the ten-minute difference at the destination.

| Passenger situation | Expected outcome |
|---|---|
| In class, planning tomorrow’s travel | Enter two places and an arrival deadline without granting location access. See when to leave and where to board. |
| No reservation | Save a plan, find a suitable walk-up departure, confirm the bus actually boarded, then see the next stop. |
| Already holding a ticket | Keep the service and exact stops fixed. Recalculate the feeder and the onward journey. |
| Lift from a friend | Replace a single leg, supply a meeting point and time, and keep the rest of the itinerary. |
| Signal lost during the journey | Open the cached stop list and see when the last reliable observation was made. |

## Scope and release boundary

Start with a maintained set of intercity services, Hyderabad Metro, selected local buses, walking and passenger-supplied rides. Add cities, rail and commercial inventory only through tested data sources. The design supports multiple modes per city. The first release offers guidance and operator handoff. Booking, payment, cancellations, seat holds and universal cheapest-route claims are outside its scope.

---

## 2. Planning requirements

**R01. Capture the trip.** Accept an origin and destination by typed place, pin, saved stop or optional current position. Ask for departure date and either earliest departure or latest arrival with an explicit day. Confirm ambiguous place names and sides of roads. Accept party size, walk limit, luggage, accessibility needs, maximum changes and excluded modes. Show the interpreted constraints before search.

**R02. Build feasible alternatives.** Compare eligible boarding and alighting pairs for each service, then calculate access and onward travel at the actual leg times. Apply the service calendar, pickup and drop restrictions, minimum transfer, last service and operator reporting time. Do not convert the presence of a bus stop on a map into permission to board there.

**R03. Rank complete journeys.** Filter violations of hard constraints first. Offer up to three distinct choices by cost, arrival and fewer changes. Say why one wins. Keep a cheaper trip that misses a deadline out of the recommended set. If no option fits, identify the failed constraint and the smallest tested relaxation. Never relax accessibility requirements automatically.

**R04. Account for the whole party.** Store currency in integer paise. Multiply per-person fares by eligible riders, count a shared ride once per vehicle within capacity and include known fees. Show the distinction between published, observed, estimated and missing costs. A price with an unknown leg is a subtotal. Show estimates as ranges and overlap as inconclusive.

**R05. Explain and preserve choices.** Each option shows leave-by time, boarding point, direction, scheduled service, arrival date, walking distance, total, source age and fallback. Saving fixes the chosen itinerary version without reserving it. Changing one leg previews the impact on price, time, walking and locked connections before saving.

**R06. Make modes local.** Each city configures available modes, service hours, accessible transfers, fare rules and walk-up eligibility. Missing data means unknown. Only offer a friend’s lift after the passenger supplies it. An unknown contribution stays unknown. A confirmed free lift costs zero.

---

## 3. Tickets, plans and travel are separate

**R07. Track commitment per leg.** A passenger can save, leave for the station and start guidance without ever uploading a ticket. Use the following independent states.

| Record | Values and allowed evidence |
|---|---|
| Plan | Draft, saved, active, completed or ended. An explicit action begins or ends guidance. |
| Reservation | Unknown, walk-up intended, user says booked, ticket imported, provider verified or cancelled. Preserve source and time. |
| Travel progress | Upcoming, approaching, onboard, alighted or skipped. Only the rider confirms boarding. Proximity can prompt. |
| Tracking | Feed matched, inferred, phone location, timetable only or unavailable. These describe location evidence. |

**R08. Return from a provider.** Present “I booked it”, “I’ll buy there”, “Still deciding” and “Import ticket”. Support short manual entry of service, date and stops. Optionally share one ticket as text or PDF and review extracted fields locally. A provider link, seat change or proximity cannot prove a purchase. A matching ticket may have since been cancelled.

**R09. Protect a commitment.** Freeze a declared or imported reservation's operator, service date, departure and stop pair. Replan around it. If a lift arrives late, try a different feeder first. If every feeder misses the reporting time, show “Your booked bus is at risk” with the operator link. Only the passenger can adopt an alternative. Keep the original ticket record intact.

**R10. Handle a walk-up journey.** Confirm that the actual service permits boarding without an advance reservation. Otherwise say “Check boarding rules”. Show alternatives and capacity uncertainty. A passenger must still obtain valid travel entitlement. If the passenger boards another eligible bus, update from that service and stop. Reject the wrong direction and keep the previous plan available.

**R11. Handoff safely.** Open a provider-supported link, otherwise show the official page and a copyable stop pair. Ask before sharing precise locations with another app. Never submit a booking, identity document, payment, cancellation or OTP.

---

## 4. In-journey guidance and loss of signal

**R12. Give one immediate instruction.** During a trip show the current leg, direction, last reliable position with time, next stop, remaining stops, alighting point and onward connection. Offer “I’m here”, “I boarded another bus” and “Stop tracking”. Use a stop list whenever a map is unavailable. Cache this information when the passenger saves a journey.

**R13. Label the evidence.** Apply these initial thresholds to the observation time, even if the feed header is newer. The [GTFS Realtime guide](https://gtfs.org/documentation/realtime/realtime-best-practices/) recommends vehicle and trip data no older than 90 seconds. The other limits below are provisional product settings to validate with real trips.

| Observation | What the passenger sees |
|---|---|
| Trip, operator, service date and direction match. Valid fix at most 90 seconds old. | “Feed matched” with age. An ETA needs separate evidence. |
| Trip link breaks. Same vehicle, plausible route, direction and recent fixes. | “Estimated position” for up to three minutes after losing a fresh match. Require a current fix. Never infer across a conflicting trip. |
| No reliable link, phone location enabled | “Your location” and a suggested next stop if close to the route. Ask on ambiguous parallel roads or loops. |
| No fresh position or no permission | Preserve the last observed point with its age. Show scheduled times or “Unknown”. No moving marker or precise countdown. |

**R14. Recover and alert.** On reconnection, discard older fixes and rematch date, direction and remaining stops before restoring the feed label. Do not replay missed alerts. Prompt when a planned transfer becomes infeasible, when the alighting stop approaches or when a passenger decision is needed. Deduplicate by trip, leg and event. Give an editable time reminder if live alerts cannot work.

**R15. Preserve the offline route.** Keep stop order, route shape, destination, booked constraints, likely alternatives and timestamps. Let a passenger manually advance. A resync cannot silently undo a manual boarding correction.

---

## 5. System architecture and data ownership

**Original stack proposal, superseded by decisions 0001 and 0008.** Kotlin and Jetpack Compose for Android, Room for offline storage, Python with FastAPI for the service, PostgreSQL with PostGIS for transit data and [OpenTripPlanner](https://docs.opentripplanner.org/en/latest/) for local routing. Start with one backend and one routing engine. Isolate any permitted browser process from both.

| Original component | Proposed responsibility and boundary |
|---|---|
| Passenger app | Place selection, leg editor, consent, local progress, encrypted saved trip and device notifications. Sends coarse places or requested pins for routing. |
| Planning service | Validates preferences, expands stop pairs, calls local routing, prices complete options and returns a versioned plan. No arbitrary browser URLs. |
| Transit import and routing | Validate calendars, stop IDs, pickup rules and coordinates. Build versioned city graphs from GTFS schedules and OpenStreetMap. Retain the last good graph. |
| Operator lookup | Optional isolated worker accepts an allowed operator, city pair and service date. Emits validated, timestamped public fields or a reason for failure. Never receives GPS trails or tickets. |
| Tracking and ETA | Match observations to dated services. Publish vehicle evidence separately from stop estimates. The app can compute rider progress locally. |
| Evidence store | Keep source, usage conditions, feed hash, import date and expiry per version. Exclude raw tickets, passenger trails and browser session data. |

## Interfaces and invariants

**R16. Preserve identity.** A journey has versions. Every leg has an ID, mode, provider, start and end stop, time bounds, cost basis and lock status. Identify a service by operator, date, route, direction, trip and stop sequence. Retain the original date when GTFS times exceed 24:00. Never equate a service number alone with a live vehicle.

**R17. Make updates safe.** Plan, replace-leg, lock and boarding actions carry a version and request ID. Duplicate commands return the same result. Conflicting edits return the latest plan for review. Lapsed quotes cannot overwrite fresh observations. The booking website remains the authority for purchase.

---

## 6. Integration, estimates and trust

**R18. Separate the sources.** For ticket conditions prefer the operator’s selected departure over a general timetable. For movement prefer reliable trip-linked observations. For the traveller’s progress prefer explicit corrections and optional device location. Preserve disagreement when it affects a connection. When the operator lists 04:30 and a timetable says 04:37, use the later planning case for a fragile transfer.

**R19. Bound the browser lookup.** Only enable an approved source after checking its permitted use. Require a passenger action and one bounded lookup. Check origin, destination, day, service, direction, times and stops. Stop on a challenge, login, unexpected origin, ambiguity or timeout. Provide no seat claim on failure. Never bypass controls or place an order. No continuous polling.

**R20. Distinguish cost and availability.** Show “Listed at 02:42 IST” for a fresh observed price. Label an exact seat count with its observation time and suppress it when stale. Start with a 60-second freshness limit and expire the listing on date or service change. A quote does not hold a seat. Keep a dated reference price separate from the live offer. Return the operator link for current terms.

> **Historical requirement.** Superseded by R28 (decision 0008) for arrival times. Superseded by R29 (decision 0008) for fares. The original text follows for reference.

**R21. Make predictions optional.** Use a published schedule, then an observed delay or historical segment baseline where supported. Include origin, age and uncertainty. A position alone does not give a future arrival. A separate generic ride-fare model may produce a range if evidence supports it. Never infer inventory from a model.

## Release requirements

**N01. Privacy.** Default to no background tracking. Start location during an explicit active journey with a visible stop action. Delete session fixes at end and avoid raw ticket storage. Permit local deletion. Keep precise addresses, GPS, passenger details, OTPs and browser state out of logs.

**N02. Reliability.** A provider outage must leave the saved itinerary accessible. Screen readers must announce the same action and freshness as the map. No state is conveyed by colour alone. Show times with service day and currency with basis.

---

## 7. Acceptance and launch decisions

These are proposed release checks. The research folder contains separate checks of the data and browser experiment. A passing research check does not establish an implemented feature.

| Case | Demonstration required before release |
|---|---|
| A01, R01–R06 | Search Punjagutta to CHRIST for one adult. Show 40 + 970 + 35 = ₹1,045 as an indicative total. Mark unknown segments and distinguish transfers from booked seats. |
| A02, R02–R06 | Replace a feeder with a free lift. Reprice once, preserve the ticket and compare the new arrival against reporting time. Reject an inaccessible connection. |
| A03, R07–R11 | A walk-up rider starts without an upload. A booked rider returns from a handoff without being marked booked. A ticket mismatch triggers review. |
| A04, R12–R15 | Replay duplicate fixes, wrong direction, loss of service ID, airplane mode and reconnect. Show age and one next action. Never create an arrival from stale evidence. |
| A05, R16–R18 | Interpret 28:37 as 04:37 next day. With a 15-minute transfer switch the 04:45 suggestion to 04:55. Concurrent edits preserve the booked leg. |
| A06, R19–R20, R28–R29 | Test sold out, timeout, wrong date, multiple fares and a missing stop. No false availability, booking or model-generated price. |
| A07, N01–N03 | Deny location, revoke it mid-trip and stop tracking. Verify deletion, offline access, screen-reader navigation and deadline behaviour. |

**N03. Proposed performance budget.** Measure 100 representative requests on documented hardware. Target p95 under three seconds for initial schedules independent of inventory. End optional lookup after 25 seconds. Offline saved trip should open within two seconds on the pilot phone. These are targets to measure.

**Decisions before public release.** Confirm permissible data use, field-check terminal walking time and accessibility, test phone battery behaviour and validate notification thresholds. Ship schedule-only guidance for any unvalidated source. Never advertise universal coverage or guaranteed arrivals.

---

## Direction change, 19 December 2026

[Decision 0008](decisions/0008-neuro-symbolic-direction.md) keeps the deterministic planner and adds a conversational layer to the delivery plan. R28 replaces the arrival part of R21. R29 replaces its fare part. The model may ask questions and explain verified choices. The traveller retains control of commitments.

**R22. Keep calculations in code.** Use a foundation model for conversation and trade-offs. Deterministic tools alone calculate timestamps, midnight rollovers, transfer gaps and fares. The model may only repeat returned values. Withhold a proposed value if the tool supplies none or the model changes it. Train no custom models.

**R23. Trace every displayed number.** For every number a traveller sees, identify the tool result, value and unit or identifier from which it was displayed. Check chat and itinerary together. Suppress any number that cannot be traced, including one supplied only by the traveller or a recalled preference.

**R24. Explain only checked facts.** Give the explanation layer only validated facts and reason codes. Ignore a prior sentence if it conflicts with those facts. If a code or required fact is missing, withhold that explanation and indicate what is unknown.

**R25. Test every transfer for delay.** At each transfer independently, delay the incoming arrival by one second, five minutes, fifteen minutes and thirty minutes from the same baseline. Report whether the connection holds, the first tested delay that breaks it, and the resulting alternative and destination time or their absence. Preserve the baseline.

**R26. Check feasibility before display.** Return a reproducible feasibility score and name each violated constraint, affected leg and supporting fact. Identify missing evidence. A high score cannot admit a plan that violates a hard constraint or lacks evidence for a required check.

**R27. Use supplied transfer conditions.** Adjust transfer time only for supported conditions the traveller supplies. These cover luggage, late-night travel, weather and walking pace under R36. Show the original allowance and each change. Leave absent conditions unknown. Do not guess a penalty or count a walk twice.

**R28. Resolve conflicting times conservatively.** Show comparable sources, their times, age, disagreement and effect on the connection. Use the later arrival or earlier departure when either limits the transfer. Label a single source. With no usable evidence, report unknown and withhold the connection. A position alone cannot establish arrival.

**R29. Separate fare evidence.** Keep verified amounts, indicative exact prices, estimated ranges and unpriced legs distinct. Treat published, scheduled and observed amounts as indicative without matching approved proof. Show fare evidence quality beside pricing coverage. Complete coverage alone cannot establish verification. Preserve the source, basis and age of each component. A dated reference or observed listing alone cannot verify checkout. Sum in integer paise, label partial sums as subtotals and keep all-missing totals unknown. Never infer availability from price.

**R30. Recover around locked legs.** On a supplied delay or schedule conflict, identify missed connections and propose feasible changes to unlocked legs only. Preserve every locked leg exactly. If no recovery fits, identify the at-risk commitment and keep the existing plan.

**R31. Require a human decision.** Show the affected leg or itinerary and its revision. Require explicit traveller confirmation before locking a leg or replacing an active itinerary. A suggestion, silence, refusal or stale confirmation must leave the plan and locks unchanged.

**R32. Separate records from preferences.** Restore exact trip revisions, service times, paise amounts and locks from hard state. Experiential memory may tune preferences among feasible choices only. A recalled preference must never rewrite a record, override a lock or admit an infeasible journey.

**R33. Limit provider disclosure.** Send nothing to a model provider until both the provider and permitted data have been approved. For each request, send only approved data within the traveller’s permission. On refusal, revocation or a field outside those limits, block disclosure and keep local calculation available.

**R34. Keep the core offline.** With the network, model and storage unavailable, run the deterministic core on supplied inputs. Repeating the same inputs must give identical choices, amounts, facts and reason codes with zero network attempts. Confirm the same result after reopening the disconnected bundle.

### Additional acceptance cases

| Case | Demonstration required before release |
|---|---|
| A08, R22–R24 | Ask for a revised trip over two turns. Inject an unsupported departure and an altered fare. Confirm both are withheld and trace every number in the explanation and timeline to checked results. |
| A09, R25–R27 | Run all four delays at every transfer, once with supplied conditions and once without. Verify the first failed connection, score and named conflicts. A hard failure must block the recommendation. |
| A10, R28–R31 | Replay conflicting arrivals and a missing fare against a locked trip. Show the conservative choice and subtotal. Decline and then confirm a revised plan. Verify the lock survives and only the confirmed revision takes effect. |
| A11, R32–R34 | Restore a trip with a conflicting preference. Deny provider access, then replay offline. Verify exact records, unchanged locks, identical feasible results and zero outbound requests. |

## Traveller progress, 20 December 2026

**R35. Traveller progress report.** Accept supplied current time, current leg or stop, actual delay in seconds and an observed walking pace within the R36 bounds. Recheck the remaining connections with the same deterministic tools. When the plan holds, say “No change needed” and show the remaining slack in seconds at each transfer. Keep unaffected connections. Propose recovery only when the plan no longer holds or a hard rule fails. Identify missing evidence as unknown. Never move a locked leg or apply a proposal without confirmation.

**R36. Walking pace condition.** Extend R27 with a supplied, bounded duration multiplier. Apply it to the walk portion once, leaving the rest of the allowance unchanged. Show the original walk, the factor and the adjusted walk. Task 11 defines the permitted range, default and rounding. Distinguish an absent observation from a measured pace.

**R37. Optional on-device tracking.** During an active journey, the traveller may opt in to foreground location and stop it at any time. Match positions on the device using a local, ignored stop-coordinate file. Only the leg identifier, seconds behind plan, bounded pace multiplier and data age may leave the matcher. Keep raw fixes and stop coordinates out of tools, logs, trip storage and model calls. Always offer “I am here” without location. Make no tracking claim while the page is closed or the phone is locked. See [proposed decision 0015](decisions/0015-on-device-tracking-boundary.md).

### Progress acceptance case

| Case | Demonstration required before release |
|---|---|
| A12, R35–R37 | Replay a traveller reporting a 20-minute metro wait and slower walking. Include a delay that still allows the next connection and one transfer that breaks. Compare each with the baseline. Show unchanged connections and remaining slack in seconds, and propose recovery only for the broken one. Repeat the unaffected delay alone and expect “No change needed”. Keep locks and the current revision intact until confirmation. |

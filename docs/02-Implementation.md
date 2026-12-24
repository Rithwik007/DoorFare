# DoorFare implementation plan

Revised 20 December 2026 under [decision 0008](decisions/0008-neuro-symbolic-direction.md). The [roadmap](blueprint/05-roadmap.md) defines the five milestones for the Hyderabad–Bengaluru corridor. Milestone 5 follows Milestone 3 subject to approval of decision 0015.

## 1. What to build first

| Milestone | Status | Deliverable and exit test |
|---|---|---|
| 1. Deterministic core, replay and offline browser bundle | Complete for the pinned sample | Rithwik confirmed [Checks 2 and 3](milestone-1-browser-checks.md) on 20 December 2026 (verified with DevTools Offline, network adapters connected). |
| 2. Reality checker | Built | Build the reality-checker package. Use the transfer-cliff simulator to test four delays at each transfer. Apply supplied conditions including walking pace, report slack in seconds and flag fragile connections using a supplied threshold. Report a feasibility score with named conflicts. A hard failure blocks the option. |
| 3. Orchestration and memory | Built | Introduce tool contracts, a hard-state store, an orchestrator loop, disruption recovery and preference memory. Recheck supplied progress and explain when no change is needed. Demonstrate recovery without changing a locked leg or acting without confirmation. |
| 4. Split-screen web workspace | Built and deployed | Place the chat copilot on the left and the journey timeline on the right. Show that both report the same checked numbers and that the traveller controls changes to the active trip. |
| 5. Progress tracking | Built, not yet tried on a real phone | Follow [P1–P5](blueprint/05-roadmap.md) after Milestone 3. Prove progress and slack on simulated traces first. Add foreground-only local matching, manual input and confirmation before any change. |

### Original stages and their current scope

Stages 0–2 describe the work behind Milestone 1. The original Android-first sequence and the order of Stages 3–6 are superseded. Native phone work, vehicle tracking, field pilots and live operator lookup remain deferred. Milestone 5 covers traveller progress. The later sections preserve those proposals for reference.

| Original stage | Deliverable and exit test |
|---|---|
| 0. Evidence and scope | Keep only the sanitised observations and offline test cases. Run T01–T10. Mark the browser experiment as research. Validate data rights separately. |
| 1. Journey contracts | Create plan, leg, price and evidence types. Document a versioned request and response. Verify overnight times, missing fares and duplicate edits in unit tests. |
| 2. First working trip | Route Punjagutta to CHRIST using a pinned data sample. Return the stop pair, walking times, fare breakdown, leave time and one backup. Prove the 04:30 versus 04:37 change. |
| 3. Passenger interface · superseded by Milestone 4 for the workspace | Connect the result to search, save, ticket state, edit and offline view. Verify a friend’s lift, a walk-up rider and a locked ticket on a phone. |
| 4. Network and tracking · timing superseded | Import supported services. Match live observations, degrade gracefully and reconcile after losing coverage. Replay the seven samples in the evidence file. |
| 5. Field pilot · timing superseded | Run actual trips, compare predictions and measure decisions. Evaluate the optional operator adapter separately from the routing release. |
| 6. Learning and expansion · superseded by decision 0008 | Train only with usable observations. Add each new mode behind its own data checks. Keep the old baseline deployable. |

The first milestone remains model-free. The [packaging experiment](notes/browser-packaging.md) ran a small probe. The [browser review](milestone-1-browser-checks.md) records the network settings used for the final bundle.

---

## 2. Build the routing service

The current core searches a pinned sample. The following network-wide routing proposal remains outside the five milestones. OpenTripPlanner has no approval for Milestone 1.

**Data import.** Start with [Hyderabad Metro](https://hmrl.co.in/open-data/), [TGSRTC open data](https://tgsrtc.telangana.gov.in/open-data), the [community intercity supplement](https://github.com/reclaimchennai/tgsrtc) and the [BMTC dataset](https://github.com/Vonter/bmtc-gtfs). Record licence, attribution, source, hash and validity separately. Official open-data terms do not automatically cover booking results or community additions.

**Prepare the graph.** Import stops, times, exceptions, fare rules, platforms and shapes into a staging schema. Use provider-scoped stop keys. Mark ambiguous duplicates for review. Reject broken references and impossible stop ordering. Quarantine implausible intervals and retain the last healthy graph. The [GTFS reference](https://gtfs.org/documentation/schedule/reference/) allows times over 24 hours. Keep service day plus seconds since midnight until final rendering.

**Route in three parts.** Use OpenTripPlanner for city legs and a small corridor table for intercity trips. For each eligible dated service, enumerate permitted stop pairs in order. Check reservations and reporting rules. Compute the earliest onward arrival with required walking and waiting. For an arrive-by query, work backwards to the latest safe feeder, then replay forward. Drop combinations that violate constraints and keep useful differences in cost, arrival, changes and walking. Merge duplicate outcomes.

## Worked acceptance case

**Assumptions.** One adult. Leave the mall around 16:00. Metro departure 16:15, MGBS 16:29. The 17:30 intercity bus arrives next morning. The mapped walk inside the Bengaluru transfer area was about 612 metres. Allow 15 minutes in total, including walking. Field-check actual bays.

**Expected output.** At 04:30, the earliest eligible departure in the tested subset is 04:45. At 04:37, it becomes 04:55 and reaches the stop at 05:19. Allow about three more minutes to Gate 1. At 05:00, the same filters select 347-C at 05:15. Label timetable departures scheduled and gate arrivals estimated. A gate arrival does not establish that the campus is open.

---

## 3. Define interfaces and the passenger experience

The original interface proposals below are historical. The new tool contracts remain undecided. A journey ID must belong to the requesting device or account. The phone can keep a local itinerary without creating an account.

| Interface | Input, response and check |
|---|---|
| POST /plans | Place IDs, dates, constraints and party size. Return alternatives, per-leg evidence, coverage and warnings. Retain all-day dates across midnight. |
| PATCH /plans/{id} | Revision, edit ID and changed leg. Recalculate dependent timings and return a preview. Reject stale revisions. Require acceptance to save it. |
| POST /lookups | One allowed seller, route, date and service. Return listed amount, timestamp and count, or a typed unavailable result. Keep disabled pending source review. |
| GET /progress/{id} | Dated trip key and last observation ID. Return last fix, source age, match quality and optional stop estimates. Do not accept arbitrary tracking targets. |
| Local journey events | Start, board, advance, pause, resume, end and delete. Save a revision and sequence number. Replaying events must leave the same trip state. |

## Screen order

**Search and results.** Two places, day, leave or arrive preference and optional constraints. Put the arrival day, leave time, full cost basis, walking distance and critical change on the first screen. Show alternate stops and why another option lost. Explain uncovered modes.

**Plan and ticket.** Use a timeline with one editable row per leg. Allow “Friend dropping me” with meeting pin and time. A lock badge explains what stays fixed. Return from the provider to a neutral booking prompt. Accept one explicitly shared ticket and show a confirmation screen before importing. Never scan an inbox.

**Travel.** Make the next action the largest text. Show the next stop and direction above a compact map or ordered list. Put “Change my ride”, “I’m here” and “Stop sharing location” within reach. Use large targets, screen-reader labels and a text-only offline view. Avoid rerouting alerts when the recommended action is unchanged.

---

## 4. Implement location and recovery

Milestone 5 covers foreground progress under R37 and [proposed 0015](decisions/0015-on-device-tracking-boundary.md). Only the derived fields in R37 may leave the matcher. The phone and feed design below remains deferred.

**Deferred phone guidance.** Start optional navigation from a visible screen. Follow [Android location permissions](https://developer.android.com/develop/sensors-and-location/location/permissions) and current foreground service rules. Explain why a location is needed, handle approximate access and test screen lock, loss of signal and battery saver. No permission means the stop list and manual progress still work.

**Keep a small route on the device.** Save the dated route shape, ordered stop IDs, cumulative distance, scheduled offsets, planned exit and the nearest backup service. Keep the last reliable point and time, recent movement, last confirmed stop and next candidate. Persist the journey state across restart. Remove location observations at trip end. Avoid downloading public map tiles for offline storage without [permitted tile access](https://operations.osmfoundation.org/policies/tiles/).

## Decision sequence for every observation

**1. Validate.** Reject an older timestamp, implausible jump, wrong date or direction. Read fix time independently of feed publication time. A repeated fix never refreshes its age. Keep the rider’s location separate from the vehicle.

**2. Match.** Use [GTFS Realtime](https://gtfs.org/documentation/realtime/reference/) trip identity first. Otherwise project the recent GPS fixes onto nearby route segments. Score distance to the shape, direction and progress from the previous stop. Check repeated stops by sequence. Ask the rider when two branches fit. Never broadcast one phone as the operator’s bus.

**3. Lose and recover.** With a lost trip link, only infer for a short window if the same vehicle has a fresh and plausible fix. Cache the last point if all measurements stop. Mark future stops as scheduled. On reconnection require a current matching trip and plausible movement before restoring the feed label. End the inference immediately on conflicting evidence.

**4. Replan.** Add the transfer allowance to the later credible arrival. Find an eligible departure at or after that time. Alert once when the plan changes. A reserved leg stays locked even when a different service would be faster. An at-risk connection triggers a decision, never an automatic purchase.

---

## 5. Keep price checks independent

**Research only.** Keep live lookup disabled. The original proposal below is conditional on permission and a separate integration decision. [Playwright locators](https://playwright.dev/docs/locators) use the visible browser controls. A fixed sequence can check a fare without paying for an AI call on every search. For a new provider, inspect its own access terms before attempting any integration.

| Failure | Product response |
|---|---|
| Search widget loads late | Validate selected cities and date before sending the query. One bounded interaction retry is enough. A blank form is a failed check. |
| Page layout or service changes | Stop when a row is missing, ambiguous or on a different day. Suppress old counts. Offer the provider link. |
| Price range or multiple vehicle classes | Keep the class, unit and range only if the provider identifies them. Otherwise show “Check fare”. No automatic minimum. |
| Challenge, login, rate limit or policy change | Stop the worker. No retry through another identity. Disable that adapter and continue planning. |
| Operator link opened | Keep purchase status unknown. Never infer a sale from page navigation or a falling seat count. |

**Deployment gate.** The research script opens an isolated browser locally. A public implementation would need an allowed integration, a fixed host and path list, outbound network isolation, a process deadline, no stored session, bounded concurrency and operator-specific rate limits. Only pass a city pair, date and service. Exclude GPS points, names, IDs and payment data. Reject user-supplied URLs. Treat all webpage text as data.

**Fallbacks.** Return schedule results immediately. If permitted, refresh the requested quote separately and stamp the time. After expiry omit seats. Never reuse another passenger’s personalised fare. An independent fare table needs its own source and date. An external link and manual ticket entry remain usable if this worker never launches.

---

## 6. Intelligence layer

**Interpret the request.** A foundation-model orchestrator asks about ambiguous goals and recalls permitted preferences across turns. It calls deterministic tools to search schedules, compare costs and check the effects of a delay. It can weigh trade-offs among valid options. DoorFare trains no custom models.

**Check before display.** The reality checker evaluates each proposed itinerary against the supplied evidence, transfer allowances, service days and locked commitments. It returns the feasibility score and names the conflicts. Withhold an option when a hard rule fails or a required fact is missing. The explanation layer receives only validated facts and reason codes. Check each displayed number against a tool result and suppress unsupported values. The model can repeat returned times, fares and gaps but cannot calculate or invent them.

**Recover with permission.** When a delay breaks a connection, evaluate alternatives around every lock and present the effect on the trip. Ask the traveller to confirm before locking a leg or replacing an active itinerary. If no choice works, keep the plan and explain the risk.

**Bound memory and disclosure.** Hard state preserves exact revisions, amounts, times and commitments. Experiential memory can change preference order only among feasible plans. If a provider or data transfer lacks approval or consent, keep the request local. The deterministic core must work without a model, network or database.

## Validate before expanding

| Test group | Proposed decision rule |
|---|---|
| Data and routing | Reject impossible stop order, wrong service day and unverified pickup. Every case in A01–A12 must pass. |
| Passenger pilot | Collect 20 paired journey plans and at least five accompanied or volunteered journeys with consent. Measure planning time, wrong stops, actual walks, missed connections and confidence in the next action. |
| Release | Block release on a changed ticket, false booking confirmation, leaked location, silent stale inventory or inaccessible emergency controls. Disable any unreliable integration independently. |
| Expansion | Test another service and neighborhood before a new corridor. Add rail only with a timetable, stop model, entitlement rules and an independently evaluated live source. |

The sample sizes are initial learning goals. They cannot establish citywide accuracy. Publish measured results with coverage and dates, including failed trips and unknown outcomes.

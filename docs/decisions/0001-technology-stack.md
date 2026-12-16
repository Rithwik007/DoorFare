# 0001 · Technology stack for DoorFare

**Status** — accepted

**Scope** — Milestone 1 (Stages 0–2), the later passenger interface and Stage 4 tracking. This record authorises no framework, package, data import, schema or product work. No stack has been selected.

## The decision to make

Choose where the calculation runs when the network is disabled and which client is worth maintaining. The [plan, §1](../02-Implementation.md) mentions Android early and assigns the full offline editor to Stage 3. Options B and C explicitly defer native Android to Stage 4. They require Rithwik to accept a web demonstration for Milestone 1. If Stage 2 must run on a disconnected Android handset after a cold start, that changes the trade-off.

For comparison, assume the software and an authorised example are installed or loaded before disconnection. The passenger edits their **Kempegowda arrival**, sees the next eligible bus in the retained sample, and can explain the 15-minute allowance. The 04:30 and 04:37 cases lead to 04:45 and 04:55 respectively. The data only supports a subset replay. This provisional test does not establish that the real bus is available. Confirm the meaning of arrival, equality at boarding time, ordering and whether cold restart is required.

All options keep the Node 24 research suite unchanged. Run this from the repository root in PowerShell.

```powershell
node --test --test-reporter=spec research/check-8207.test.cjs
```

The suite exercises research only. Future product tests must be independent, with locally available dependencies and no network calls. No installation was tested for this comparison. Effort is relative for a solo student with MERN experience, Java algorithms experience and no prior Kotlin. Python proficiency, device availability, RAM budget and acceptable build times are unknown.

## A · Native Android plus the proposed routing backend

**Components.** Kotlin, Jetpack Compose and Room on Android. Python and FastAPI, PostgreSQL with PostGIS and OpenTripPlanner (OTP) for the proposed backend in [requirements §5](../01-Requirements.md). A literal full-stack setup has the largest upfront cost. A staged version could start with the native calculation, one screen and a bundled sample, deferring the backend and graph. That is a sequencing proposal, not approval to omit the later components.

- **Milestone 1.** Keep the small transfer calculation and data on the device. If only the server can replan, airplane mode breaks the milestone. A saved screen by itself cannot respond to a changed arrival. Room can help with restart and offline persistence. Protection of saved data still needs an explicit design.
- **Solo setup and Windows.** Java familiarity helps with algorithms and JVM tooling. Kotlin, Compose state, Gradle, SDK setup, device debugging and Room are new work. Windows supports [Android Studio](https://developer.android.com/studio/install), [PostgreSQL](https://www.postgresql.org/download/windows/) and [PostGIS](https://postgis.net/documentation/getting_started/install_windows/). Python and the OTP Java process can run locally without containers. Validate the [Android build JDK](https://developer.android.com/build/jdks) separately from the routing runtime. Having Java installed does not prove compatibility.
- **Correctness and tests.** Use checked Kotlin Long arithmetic for paise, a service date and integer elapsed seconds. Python integer and database amounts need the same range rules. Run [local JVM tests](https://developer.android.com/training/testing/local-tests) on the calculation, a disconnected handset test after provisioning, plus the Node suite. If the server repeats a rule, compare both implementations to the same reviewed expected results.
- **Later Android.** Strongest continuity for on-device state, [location permissions](https://developer.android.com/develop/sensors-and-location/location/permissions), lock-screen behaviour and accessible notifications. Native work starts before tracking is needed. Online and offline rules can drift between Python and Kotlin.
- **If wrong.** A switch to web discards the Compose UI, Room bindings and device test harness. The server and feed work can survive if still needed. The costliest early waste is an unneeded graph and database pipeline.

## B · TypeScript core, Node API and React web client

**Milestone 1.** Put the deterministic calculation in a library shared by React and Node. Run it locally in the browser against the approved sample. Preload the app assets and data. A cold offline reopen additionally needs tested local persistence and cache invalidation. A Node API can later serve shared data or saved plans. It must be unnecessary for the offline edit.

- **Solo setup and Windows.** Best immediate fit with MERN. TypeScript constraints, build tooling and offline cache behaviour still require work. Node 24 already runs the evidence checks. Local Node and a web browser work without containers. A database, a public deployment and a second language are unnecessary for the sample.
- **Correctness and tests.** Enforce [safe integers](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/isSafeInteger) on input and every paise sum or product. Reject decimals, non-finite and unsafe values. Preserve the service date and elapsed seconds as separate validated values. Static types alone cannot validate JSON. Run the Node research suite plus [Node tests](https://nodejs.org/docs/latest-v24.x/api/test.html) against the built core and manual offline UI checks including a restart if required.
- **Later Android.** Introduce the native client at Stage 4. Retain the backend. A Kotlin version of the offline decision logic would need shared example-based checks. Embedding a JavaScript runtime adds another deployment and debugging burden. Web tests cannot verify Android background restrictions or real device notifications.
- **If wrong.** Budget for a new Android UI, local persistence and device tests. Browser storage and cache work may be retired. Keep the Node service, cross-language cases and rules. A full switch to Python also strands TypeScript implementation work.

## C · Python core, FastAPI and React web client

**Milestone 1.** A Windows demonstration can run the Python calculation and React assets on the same disconnected laptop with a local process. A phone cannot reach that laptop in airplane mode. If offline means zero requests, even to loopback, a Python server alone fails the requirement. A local client calculation or packaged Python runtime would add a second implementation or distribution problem. Do not claim equivalent phone support without that demonstration.

- **Solo setup and Windows.** React is familiar. Python environment management, FastAPI validation and the interface between two languages add work. The installed Python is 3.10.11. Check the chosen versions’ supported runtimes before approving dependencies. A virtual environment and Node tooling can run natively. Containers are optional.
- **Correctness and tests.** Enforce strict integer inputs and range limits for Python, JSON, Kotlin and JavaScript. Reject booleans and implicit decimal coercion. Use a calendar day and unbounded elapsed seconds rather than a time-of-day object. Keep [time-zone data](https://docs.python.org/3/library/zoneinfo.html) available offline when conversions are needed. Run the unchanged Node suite and [Python unit tests](https://docs.python.org/3.10/library/unittest.html). Check FastAPI in-process using [its test client](https://fastapi.tiangolo.com/tutorial/testing/) without a network listener, and separately exercise the UI manually.
- **Later Android.** FastAPI can remain the server when native Android arrives. Python is convenient for future feed analysis and model evaluation. A native offline calculation still needs a port and equivalence tests. Stage 0–2 has no learning workload.
- **If wrong.** Retire the web client if Android replaces it. Switching to Node also replaces Python API bindings, validation and test tooling. Authored examples and source decisions survive. A browser-specific Python packaging experiment is especially likely to be discarded.

## Two choices that do not have to travel together

### Does this corridor need OpenTripPlanner now?

[GTFS service days](https://gtfs.org/documentation/schedule/reference/) can continue past midnight. In all three options 28:37 is 103,020 seconds from the original service day and renders as 04:37 the next day. Connect it to the correct next-day local calendar. Sorting only by clock labels, discarding seconds or converting the service date at import can break an otherwise correct connection.

| Consideration | Small search over a pinned set of options | OpenTripPlanner for local routing |
|---|---|---|
| What it can demonstrate | A transparent walk-inclusive transfer cut-off, an eligible candidate and a backup among retained rows. Scanning all rows can evaluate either departure or arrival once the objective is chosen. | Street access, transit alternatives and changes across a real graph, once valid feeds and street data exist. The [OTP tutorial](https://docs.opentripplanner.org/en/latest/Basic-Tutorial/) describes the JVM, GTFS, OSM PBF and graph build. |
| Initial cost | A bounded set of rules and offline tests. No routing service. Must check day boundaries, stop eligibility, missing data, ties, second precision and exhausted coverage. | Acquire licensed, compatible feeds, map stops to streets, build and version graphs, allocate memory and run a separate JVM. Then integrate, profile and validate the results. The two research JSON files are insufficient. |
| Recurring cost | Own changes to every additional rule. Transfers, exceptions, walking networks and many alternatives quickly increase correctness and maintenance work. | Refresh graphs, handle feed quality, monitor memory and latency, manage version upgrades and retain a last good graph. A remote engine still needs an offline fallback. |
| What remains DoorFare’s job | Explain limitations, source age, lock protection, cost basis and the change in advice. | The same responsibilities, including operator inventory, reporting time, evidence conflicts and reservations. A graph cannot fill missing permissions or checkout prices. |

There is no measured monetary, memory or engineering-hours estimate for either approach. The retained sample already excludes candidates upstream. Neither engine can recover omitted departures from it. Do not call the replay a city-wide search.

**Evidence to revisit OTP.** Collect approved local schedules and street data. Document failed journeys involving alternate boarding stops, footpaths, calendars or multiple changes. Run both approaches on the same independently reviewed cases. Compare invalid and missed connections, coverage, timing against N03, graph rebuild time, peak memory and maintenance effort on the intended hardware. Adopt OTP only if it materially improves validated routing at an acceptable operating cost. The acceptance thresholds beyond N03 remain unknown.

### What does Android-only cost before location is required?

Android-first brings the actual device, accessibility, local data and restart tests forward. It also delays feedback while one person learns the language and tooling and limits early reviewers to an installed app or emulator. A browser makes the first calculation easier to demonstrate to a reviewer. It cannot settle later permission, background execution or battery questions. The choice is whether to pay for native UI now or accept replacing a web interaction later.

## Recommendation and strongest objection

**Recommendation for Rithwik’s decision.** If a disconnected browser is acceptable, B with a small local schedule search is the shortest path to a defensible result using current skills. Keep the API out of the critical offline action. Defer OTP until a comparison justifies its cost. C is viable if a laptop demonstration is accepted and a Python backend is an explicit priority.

**Strongest objection.** The plan explicitly calls for a real Android screen. If the first user must reopen the journey in airplane mode on Android and the web interface has no long-term audience, B creates disposable UI and a future second implementation of the most important rule. In that case the staged form of A deserves priority. Rithwik has not selected an option.

## Decision

**Accepted by Rithwik on 17 December 2026.** This section supersedes the proposal language above. The comparison remains as it was when the options were open.

1. **Option B.** Use a portable TypeScript core and Node 24. React and a Node API come later. Milestone 1 excludes a database, OpenTripPlanner, Python and Android. Reconsider native Android at Stage 4.
2. **Offline client.** Stage 2 includes a self-contained browser page that works after a cold start with the network disabled. No location access of any kind, GPS, live provider calls or machine learning. The full passenger interface belongs to Stage 3.
3. **Objective.** Among feasible journeys prefer earliest arrival at the final door. Break ties by fewer changes, then lower total cost, then later required leave time. Show the earliest qualifying onward departure separately. See [0002](0002-domain-rules.md).
4. **Privacy.** Retain the recorded coordinates in the private repository. Require rights and privacy review before publishing any code, data or demonstration.

**Strongest objection.** Native Android could require replacing the web UI and porting the offline calculation, storage and tests. Platform-independent TypeScript is portable between Node and browsers. Direct Kotlin reuse is unproven. Retain reviewed cases to test parity if Android is adopted.

### Development tool for this decision

Pin [TypeScript 5.9.3](https://registry.npmjs.org/typescript/5.9.3) as the sole external development dependency (Apache-2.0). [Node 24.16 type stripping](https://nodejs.org/download/release/v24.16.0/docs/api/typescript.html) executes erasable syntax without checking types. The compiler enforces strict static checks with no output. Use the [built-in test runner](https://nodejs.org/download/release/v24.16.0/docs/api/test.html). No runtime dependency, test framework, transpiler or browser install is required for the scaffold.

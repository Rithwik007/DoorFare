# Milestone 1 · Change the arrival and explain the next bus offline

**Milestone 1 confirmed on 20 December 2026.** The [coverage audit](milestone-1-coverage.md) names the mandatory Check 1 tests for R16 and A05-core. Rithwik reviewed the [browser evidence](milestone-1-browser-checks.md) for the [local page](../demo/doorfare.html).

- [x] Rithwik confirms Check 2 (arrival edits, invalid input and zero external requests) — verified with DevTools Offline, network adapters connected.
- [x] Rithwik confirms Check 3 (cold restart, recalculation and zero external requests) — verified with DevTools Offline, network adapters connected.

A reviewer with Node 24, the project dependencies already installed and the Stage 2 deliverables on disk should be able to perform the three checks below in under five minutes. The Stage 2 delivery must include a ready-to-open, self-contained `demo/doorfare.html` and a root `replay` script. The root replay script is available now. No setup or build should be necessary during review.

Use [0001](decisions/0001-technology-stack.md) and [0002](decisions/0002-domain-rules.md) for the decisions. Reference the original [prior journey](../research/prior-journey.json) and [observed listing](../research/observed-8207.json) at `fd09208`. All dates are in Asia/Kolkata. Results apply only to the private, pinned sample.

## Check 1 · Replay the journey in PowerShell (about one minute)

Disable Wi-Fi and disconnect any wired network. From the DoorFare folder run the offline command below.

```powershell
npm.cmd --offline run replay
```

Require a successful exit and readable results. The first line of the tool’s output reports the passing check count. The table shows the default first, then the operator-time scenario. Whole-minute readings omit :00 seconds. The table below retains second-level expectations. For another scenario append `-- --arrival 04:30:01`. To see the same data as JSON, run `npm.cmd --offline --silent run replay -- --json`.

Excerpt from the default explanation

```text
The operator listing shows 04:30 at Kempegowda; the static timetable shows 04:37. They differ by 7 minutes, so planning uses the later time, 04:37.  [scheduled · operator listing, scheduled · static timetable · age unknown]
Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest.  [scheduled · static timetable, estimated · transfer allowance, scheduled · onward timetable reference · age unknown]
```

Compare the output with these expectations.

- One adult leaves the street by Next Galleria Mall, Punjagutta, by **16:00:00 on 16 December 2026**. Allow 17 seconds for the street walk and 15 minutes for entry, with no spare second. Metro 16:15:17 → 16:29:12, then a 74-second walk. The reporting cut-off is unknown.
- Service 8207, MGBS 17:30 → Kempegowda BS next day. Show the dated operator schedule and static timetable separately. Do not claim booking, entitlement or live seats.
- The metro reference, observed bus listing and onward reference add to **4,000 + 97,000 + 3,500 = 104,500 paise (₹1,045 indicative)**. Label each amount and time with its basis, source and age or “unknown”.
- Use the 15-minute Kempegowda allowance once, including the 489-second walk. The destination is CHRIST Central Campus Gate 1 via Muneshwara Devasthana. The final walk adds 172 seconds.

| Arrival on 17 December | Ready | Earliest feasible departure | Recommended service | Estimated gate arrival | Backup departure |
|---|---|---|---|---|---|
| 04:30:00 · operator scenario | 04:45 | 04:45 | KBS-3A at 04:45 | 05:12:00 | KBS-3A at 04:55 |
| 04:37:00 · static and default comparison | 04:52 | 04:55 | KBS-3A at 04:55 | 05:22:00 | 356-M at 05:00 |

The selected bus and first qualifying departure coincide in these two examples. Rank by **final gate arrival** even when they differ. Then prefer fewer changes, lower total cost and later required leave time. Reject the result if it cannot explain the seven-minute source disagreement and the ten-minute difference at the gate.

## Check 2 · Change the terminal arrival on the page (about two minutes)

1. Open a blank browser tab. Press F12, open **Network**, enable **Preserve log** and **Disable cache**, select **Offline** and clear the log. Open the local file with Ctrl+O. Do not start a web server.
2. Confirm that both times appear and the default uses 04:37. Set **Arrival at Kempegowda** to 04:30:00 and press Enter. Check that the first row above appears. Change it to 04:37:00. Check the second row and one plain sentence explaining the change. For example, “Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest.”
3. Try 04:30:01. The 04:45 bus must already be infeasible. Reset to the source comparison. The recorded times must still be intact.
4. Require **zero network requests**, including failed attempts, background analytics, remote fonts and location calls. The local file itself is a disk read. A blocked HTTP request is a failure. No location permission prompt is allowed. The page uses the same core as Check 1. Full search, booking states, saved journeys and the passenger editor stay in Stage 3.

## Check 3 · Restart disconnected (about one minute)

Keep the computer offline. Close the browser completely. Reopen a fresh private window with extensions disabled and the network panel recording. Use Ctrl+O to open the same local HTML file again. Reload with Ctrl+Shift+R. The default must still show 04:37 → 04:55. Enter 04:30:00 and confirm 04:45 returns with its explanation and backup. Require the same zero-request result. Prior edits need not survive a fresh session.

## Coverage boundary

This demonstrates a deterministic replay and explanation. It establishes no real-world feasibility, city-wide or exhaustive route search, live inventory or GPS, verified ticket, measured arrival, operating approval or right to use or redistribute operator data. The full A01–A07 release gate remains separate.

The [matrix](traceability.md) records planned scope, independently of implementation status. “Full” requires every clause of the ID to be tested by the milestone. “Partial” means a narrower behaviour only. “No” means the ID is outside the exit criteria.

| Milestone 1 | IDs | Required extent |
|---|---|---|
| full | R16, A05 | Core tests must verify every leg field, versioning, full dated identity including repeated stops, rejection of incomplete verified identities and service-day rollover. Use a separate incomplete sample reference where necessary. Require 28:37 → 04:37 next day, both transfer outcomes and two competing revisions that cannot replace a booked leg. The Stage 2 replay command must check these tests and fail if they fail. |
| partial | R01, R02, R03, R04, R05, R07, R09, R15, R17, R18, R21, N01, N02, A01, A07 | Fixed endpoints, dated scenario, limited candidates and pricing, basic state separation, lock safety, session retries, bundled alternatives, evidence comparison, scheduled baseline, no location, text explanation and offline restart only. |
| no | R06, R08, R10, R11, R12, R13, R14, R19, R20, N03, A02, A03, A04, A06 | Local mode configuration, ticket and walk-up flows, handoff, lifts, active guidance, tracking, notifications, lookup and performance validation are deferred. |

Total scope is 2 full, 15 partial and 14 outside, covering all 31 IDs. No row constitutes a claim of present implementation.

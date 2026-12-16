# Can DoorFare check a public fare without screenshots?

**Yes, for the departure tested.** A local script drove Chrome through the public [TGSRTC reservation website](https://www.tgsrtcbus.in/). It read the rendered text and the two stop lists. The script used no screenshot, image recognition, AI API, partner account, login, private endpoint or saved browser profile. It stopped before selecting a seat. No payment or purchase occurred.

## What the operator showed

| Field | Observation |
|---|---|
| Read at | 16 December 2026, 02:42:02 IST |
| Route | Hyderabad to Bengaluru, 8207, HNK-BNGL, Super Luxury |
| Boarding | MGBS, 17:30 on 16 December |
| Alighting | Kempegowda BS, 04:30 on 17 December |
| Public listing | ₹970, stored as 97,000 paise. The checkout amount is unknown. |
| Seats displayed | 30 at the time of the read. No seat was held. |
| Elapsed | 11,757 ms through the stop checks in the successful scripted run |

[Recorded output](observed-8207.json) is a point-in-time sample. The script writes a fresh observation to standard output only. Repeating the check later may yield different results. The next-day arrival follows from the overnight service and the [earlier trip record](prior-journey.json). The script itself saves clock times and the departure date.

In earlier interactive checks, the route-wide count went from 503 to 495, while this particular departure still showed 30. That difference cannot tell us who booked, whether any ticket was sold, or whether an individual passenger has a seat. The script collects only service 8207. It does not collect the route-wide count.

## How to repeat the offline checks

From the DoorFare directory with Node.js 24, run the following. The offline suite uses the Node test runner and local examples. It does not launch Chrome or make network calls.

~~~powershell
node --test --test-reporter=spec research/check-8207.test.cjs
~~~

| Checks | What they verify |
|---|---|
| T01–T06 | Extract one row, ignore the duration, reject mismatches and ambiguous prices, parse integer paise, distinguish missing seats from zero. |
| T07 | Calculate the correct Indian service date at the year boundary. |
| T08 | Check the recorded stop pair, service and fare against the earlier observation. |
| T09 | Count exact trip matches, distinct positions and missing arrival estimates in the earlier sample. |
| T10 | Replay a transfer using both scheduled arrivals, and recompute the indicative journey cost. |

[Read the checks](check-8207.test.cjs) or [inspect the browser script](check-8207.cjs). The parser checks use synthetic text. The final three checks use saved observations. These tests cannot establish current seat availability or current site compatibility.

## How to repeat one public lookup

The live command requires Google Chrome and [Playwright](https://playwright.dev/docs/locators). Playwright is the only external library imported by the experiment. It operates visible controls and reads page text directly. No dependency was added to a DoorFare application. Use this command only for an appropriate individual search under the operator's current conditions.

On this Windows machine, the successful run used the following bundled runtime. The PowerShell variables apply to the current shell. The runtime path may change after a Codex update.

~~~powershell
$runtime = 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1214-906-0_26.1214.906.0_x64__3k8sg7r9htsxt\dependencies\node'
$env:NODE_PATH = Join-Path $runtime 'node_modules'
& (Join-Path $runtime 'bin\node.exe') research/check-8207.cjs --live today
~~~

On another machine with Node and Chrome, if Playwright is missing, the following optional setup installs the tested package into a temporary folder outside the project. Use one live command per lookup.

~~~powershell
$tools = Join-Path $env:TEMP 'doorfare-browser'
npm.cmd install --prefix $tools --no-save --no-package-lock --ignore-scripts playwright@1.62.1
$env:NODE_PATH = Join-Path $tools 'node_modules'
node research/check-8207.cjs --live tomorrow
~~~

Only **today** and **tomorrow** in Asia/Kolkata are supported. If today's departure has passed, it may no longer be listed. A successful run prints JSON and exits with code 0. Exit 1 means no verified result. Exit 2 means the command is incomplete. An absent result must never be displayed as sold out.

## What the browser does and where it failed

1. Open the operator site in a clean browser. Pick the day and the Hyderabad–Bengaluru shortcut. Wait for the city controls to populate. A first attempt saw an empty selection while the form was still loading. The script permits one more click only if the form remains blank.
2. Check the city pair and date before searching and again on the results page. Adjacent date labels can run together in the rendered text, so the comparison ignores whitespace. Single-digit dates and other page locales still need live validation.
3. Locate the exact service, route code and class. Separate the duration in hours from the departure and arrival. This mattered because the first parser saw three clock-like values. Require one displayed price and one seat count. This narrow parser is intended only for the observed listing format.
4. Open **View Seats**, choose the displayed MGBS boarding point and inspect the Kempegowda drop option. Check both times against the service row. Close the browser without choosing a seat.
5. If the service, dates or stops cannot be established, leave availability unknown. Stop on a challenge, login or access restriction. The research script relies on assertions and per-action timeouts. A deployed worker would also need explicit challenge detection, network isolation and an overall deadline.

## What matters after booking

The [earlier journey evidence](prior-journey.json) combines different observations. The booking search was for 16 December. The seven [vehicle](https://maps.reclaim.city/tgsrtc/rt/vehicle_positions.json) and [arrival](https://maps.reclaim.city/tgsrtc/rt/trip_updates.json) checks were for the **15 December** run. These were recorded between 22:45 and 22:54 IST. They cannot locate the 16 December bus.

Three checks matched the dated trip, containing two distinct position fixes. Their ages were 193, 53 and 165 seconds. Only one met the [90-second freshness guideline](https://gtfs.org/documentation/realtime/realtime-best-practices/). The same vehicle remained visible in four later samples without the exact trip link. None of the seven provided a matching stop ETA. Treat position, vehicle identity and time to destination as three separate claims.

For the scheduled journey to CHRIST Central Campus, the operator showed 04:30 at Kempegowda. The [community timetable](https://github.com/reclaimchennai/tgsrtc) showed 04:37. With a 15-minute transfer allowance, the first usable departure in the saved [BMTC](https://github.com/Vonter/bmtc-gtfs) subset moves from 04:45 to 04:55. This changes the advice even without a live ETA.

The [Hyderabad Metro](https://github.com/nexleg/hmrl-gtfs) fare of ₹40, the listed intercity fare of ₹970 and the local bus fare of ₹35 give **₹1,045 indicative for one adult**. Outdoor walks use [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via routing.openstreetmap.de. The walking paths, terminal transfer time, boarding and destination arrival have not been field-verified. This is a timetable replay with separate observations, not a completed physical trip.

## Decision for DoorFare

Return scheduled options immediately. Where permitted, offer **Check this departure** and show exactly when the result was seen. Expire the seat count quickly. If the check fails, preserve the journey, offer an operator link and show the known fare basis. Never use a model to fill an inventory gap.

Review the [operator terms](https://www.tgsrtcbus.in/terms-and-conditions.html) and [open-data programme](https://tgsrtc.telangana.gov.in/open-data) separately. I did not verify permission to automate continuous queries or republish commercial inventory. Open timetable availability alone cannot establish those rights. Keep the public lookup disabled in a deployed product until its use is cleared. The script is a local research tool without a scheduler.

[Back to the notebook answers](../README.md) · [Software requirements](../docs/01-Requirements.md) · [Implementation plan](../docs/02-Implementation.md)

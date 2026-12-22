# 0024 · Public timetables and trip planning

**Status** · Downloading public GTFS accepted by the owner on 23 December 2026 ("Yes, download it"); the owner downloaded the HMRL feed. The engineering choices below are autonomous defaults pending review.

## Context

`docs/VALIDATION.md` found that DoorFare plans only one recorded trip. Real use needs public timetables. Sources checked 2026-12-23:

| Feed | Source | Licence | Status |
|---|---|---|---|
| HMRL metro (Hyderabad) | data.telangana.gov.in → hmrl.co.in/open-data form, link sent by email | Open Government Licence – India; attribution "Contains data provided by Hyderabad Metro Rail Ltd." | **Downloaded by the owner** (`Telangana_opendata_gtfs_hmrl_01_December_2026.zip`, 2.9 MB): 3 lines, 57 stations, 2,839 trips, zone-pair fares, valid 2026-11-03 → 2030-01-01. |
| BMTC buses (Bengaluru) | Unofficial `Vonter/bmtc-gtfs` on GitHub, from the Namma BMTC app; valid 2026-12-04 → 2027-12-04 | ODbL-1.0 (attribution; share-alike for the database) | **Downloaded** (89.7 MB). Its README warns some timetables are wrong. |
| TGSRTC buses (Hyderabad, district services) | data.telangana.gov.in → tgsrtc.telangana.gov.in/open-data form, emailed link | Government Open Data Licence – India | **Downloaded by the owner** on 2026-12-23 (`Telangana_opendata_gtfs_TGSRTC_25_September_2026.zip`, 37 MB): 4,133 city routes, 5,177 stops, 51,985 trips, valid 2026-09-01 → 2031-09-01. No fares and no headsigns in the feed; no intercity routes. |
| Intercity buses (TGSRTC/KSRTC/private) | none open | — | Traveller enters the booked bus. |

## Decisions

1. **Raw data is never committed** (compiled, coordinate-free packs are, since decision 0026). `data/` is git-ignored: GTFS `stops.txt` contains coordinates (decision 0009) and the repository is public. Download and compile steps are in `docs/timetables.md`.
2. **Coordinates are used only at compile time** to derive walking links (straight-line distance × 1.3 detour ÷ 1.2 m/s, links up to 400 m, minimum 30 s). The compiled JSON keeps stop names, groups, zones and walking seconds only (tested).
3. **Pure package `packages/timetable`** (no dependencies, no host APIs): CSV reader, GTFS compiler (patterns split on overtaking; stops without times are dropped rather than invented), RAPTOR search with calendars, previous-day trips after midnight, Pareto options by number of vehicles, 120 s same-stop change time (assumed placeholder). Dependency rule: orchestrator → timetable; timetable depends on nothing.
4. **Fares.** Zone-pair `fare_rules` (no route or contains id) compile to integer paise without floating point (`minorUnits`); a pair with conflicting prices is dropped. One fare covers consecutive metro rides joined by a change inside the same-named station (Miyapur → Ameerpet → Raidurg = ₹70, one fare). A vehicle without a published fare makes the total a subtotal; nothing priced shows Unknown, never ₹0. Route-specific fares (BMTC's 144 MB table) are not compiled.
5. **Orchestrator `planTrip`** resolves stop names, runs successive searches for later options, renders times with core `formatElapsed` (departures rounded down, arrivals and post-ride walks rounded up; exact clocks where a sub-minute change would otherwise look impossible) and sums fares with core `addPaise`.
6. **Line names.** Metro short names containing a colour (`C1_RED`) display as "Red line"; buses keep route numbers.
7. **API** `/api/cities`, `/api/trip/stops`, `/api/trip` (`laterMinutes` added on the host). The server loads every `data/compiled/*.json` at start, Hyderabad feeds first; without data the page shows setup instructions.
8. **UI** "Plan a trip": timetable switcher, stop search combobox, date and time, option cards with line colours, changes and fares, "Running late?" chips, attribution and licence under every result.

## Evidence

- Official HMRL feed: Panjagutta 16:15:17 → MGBS 16:29:12, fare ₹40 — exactly the recorded sample's metro leg and fare.
- BMTC feed: KBS-3A 04:55 Kempegowda → Muneshwara Devasthana 05:19, matching the recorded last mile.

## Consequences

- Real trips can be planned on Hyderabad metro, Hyderabad city buses and Bengaluru city buses. Each feed is searched on its own; metro-plus-bus trips in one search are not combined yet.
- A deployment must run the download and compile steps in its build and show the OGL/ODbL attributions.

## Amendment · 23 December 2026 (TGSRTC feed)

- **Direction variants merged.** TGSRTC names each side of a road separately ("Punjagutta Twd Mehdipatnam", "Punjagutta Twd Patancheruvu"). Stop choices drop "Twd …"/"Towards …" suffixes so a traveller picks one place; walking links connect the sides.
- **Dominated options dropped.** An option is not offered when another leaves no earlier and arrives no later (strictly better in one of departure, arrival or vehicles). Successive searches had surfaced a 16:07 → 17:55 route beside a 16:13 → 16:43 one.
- **Consecutive walking links merge** into one walk leg.
- **Evidence:** Mehdipatnam → MGBS at 16:00 gives 65M 16:04 → Afzalgunj, 94R/M → Highcourt Madina, walk 7 min, gate 16:31.

## Amendment · 23 December 2026 (one Hyderabad network)

- **Feeds of one city compile together** (`compileFeeds`, `tools/build-timetable.mts key a.zip,b.zip`). Every feed's stop, station, zone, service and trip identifiers are prefixed with the feed name, so `S1` or `ALL` in two feeds cannot collide. Walking links are derived across all stops, so a metro station and the bus stop outside it connect. Validity is the overlap of the feeds; versions are joined.
- **Stop picker shows the kind of service** at each place (metro, bus, or both) because the feeds spell places differently ("Panjagutta" metro, "Punjagutta" bus).
- **Fares** stay per metro journey; bus legs are unpriced, so a mixed trip shows "₹18 + bus fare". A metro pair missing from the published table (for example a Green-line platform zone) makes that trip's fare Unknown rather than guessed.
- **Evidence (2026-12-23, real feeds):** Mehdipatnam → MGBS at 16:00: 65M to Nampally Railway Station, walk 1 min, Red line to MGBS, 15 min, versus 26 min by buses alone. Koti Womens College → Raidurg mixes 218D, the Red line and the Blue line. Searches take about 0.15–0.3 s.
- **Station entry and exit time.** A walking link from a street bus stop into a metro station adds 240 s (stairs, security, platform) and one out of a station adds 120 s. Assumed placeholders: without them the planner offered a 1-minute walk from a bus stop straight onto a train. With them, Mehdipatnam to MGBS becomes 65M, walk 5 min including entry, Red line, 20 min.

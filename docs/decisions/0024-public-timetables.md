# 0024 · Public timetables and trip planning

**Status** · Downloading public GTFS accepted by the owner on 23 December 2026 ("Yes, download it"); the owner downloaded the HMRL feed. The engineering choices below are autonomous defaults pending review.

## Context

`docs/VALIDATION.md` found that DoorFare plans only one recorded trip. Real use needs public timetables. Sources checked 2026-12-23:

| Feed | Source | Licence | Status |
|---|---|---|---|
| HMRL metro (Hyderabad) | data.telangana.gov.in → hmrl.co.in/open-data form, link sent by email | Open Government Licence – India; attribution "Contains data provided by Hyderabad Metro Rail Ltd." | **Downloaded by the owner** (`Telangana_opendata_gtfs_hmrl_01_December_2026.zip`, 2.9 MB): 3 lines, 57 stations, 2,839 trips, zone-pair fares, valid 2026-11-03 → 2030-01-01. |
| BMTC buses (Bengaluru) | Unofficial `Vonter/bmtc-gtfs` on GitHub, from the Namma BMTC app; valid 2026-12-04 → 2027-12-04 | ODbL-1.0 (attribution; share-alike for the database) | **Downloaded** (89.7 MB). Its README warns some timetables are wrong. |
| TGSRTC buses (Hyderabad, district services) | data.telangana.gov.in → tgsrtc.telangana.gov.in/open-data form, emailed link | Government Open Data Licence – India | Optional; needs the owner's email form. |
| Intercity buses (TGSRTC/KSRTC/private) | none open | — | Traveller enters the booked bus. |

## Decisions

1. **Raw and compiled data are never committed.** `data/` is git-ignored: GTFS `stops.txt` contains coordinates (decision 0009) and the repository is public. Download and compile steps are in `docs/timetables.md`.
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

- Real metro (Hyderabad) and city bus (Bengaluru) trips can be planned. Hyderabad buses need the TGSRTC feed.
- A deployment must run the download and compile steps in its build and show the OGL/ODbL attributions.

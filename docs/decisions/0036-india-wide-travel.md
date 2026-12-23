# 0036 · From one corridor to any trip in India

**Status** · Accepted by Rithwik on 23 December 2026, including the two downloads and the use of feeds with no stated licence for this student project. Point 6 (SQLite) is replaced by the compact packs of decision 0037.

## Context

DoorFare plans one shape of trip: Hyderabad local transport, a bus the traveller already booked, Bengaluru local transport. That followed the project's original scope (AGENTS.md, decision 0002), not a technical limit. The request: any town to any town, starting with all of Telangana and then all states; buses, trains, metro and flights; autos and cabs to the station; and a small booking panel beside each leg. DoorFare sells nothing itself.

## What data exists (checked 23 December 2026)

| Need | Source found | Honest limit |
|---|---|---|
| Telangana buses, statewide | India_GTFS `tgsrtc`: 7,881 routes, 14,811 stops, 56,977 trips | District coverage is the publisher's claim; not yet opened by us. No fares. No licence stated |
| Other states' buses | The same catalogue: 104 feeds, 27 states and union territories, 322 MB in total | Not every village. About 40 feeds are sampled from the Chalo app, MSRTC was read by OCR from timetable boards, and some are years old. 78 of 109 catalogue entries state no licence |
| Trains | India_GTFS `indian-railways`: 10,389 trains, 8,550 stations | Community-made, no licence stated, one trip per train number. No fares, seats or delays |
| Train seats and running status | No official public API found | Unofficial paid or keyed APIs exist; source and terms unverified. Not adopted |
| Metro times and fares | Hyderabad already in DoorFare; other cities in the catalogue, with fares, ODbL | Some lines are headway based, so times are estimates |
| Live buses | GTFS-Realtime for 11 networks, including TGSRTC and APSRTC | One TGSRTC snapshot: 8,146 vehicles, 193 matched to a trip, 138 trip predictions. Most buses would show no live time |
| Auto fares, Telangana | Reported government tariff: ₹30 for the first 1.6 km, then ₹14 per km, 1.5 times from 11 pm to 5 am (G.O.Ms No. 46, 2 October 2026) | Taken from news reports; read the order itself before shipping. A tariff estimate, not a quote |
| Uber prices | API needs Uber's approval, and its terms forbid showing prices beside competitors | Not possible to compare. Links that open Uber with the trip filled in are possible |
| Ola, Rapido prices | No public price API found in this check | Link only |
| Private buses (redBus, AbhiBus) | redBus API is for partners by contract; AbhiBus not established | Link only |
| Flights | Amadeus self-service closed on 17 July 2026. SerpApi reports a free plan of 250 searches a month | Coverage of Indian domestic fares unverified; needs a key |

## Decision

1. **Any town to any town.** A trip becomes first mile, one or more main legs (bus, train, later flight), last mile. The Hyderabad to Bengaluru booked-bus flow stays and becomes the "I already have a ticket" path.
2. **Panel beside the plan.** Each leg opens a small DoorFare-designed panel: timings, fare if we truly have one, other departures, and a button to the official site or app. If the leg is marked booked, the panel shows the ticket details the traveller entered and offers no alternatives unless asked.
3. **Autos and cabs.** The panel takes the group size and shows a calculated range, labelled "Estimate from the government tariff" with its date, where a tariff has been verified. Elsewhere it shows no price. Uber, Ola and Rapido appear as links without prices.
4. **No scraping.** We do not read prices or seats from operator, IRCTC, redBus or ride-hailing sites.
5. **Labels stay.** Scheduled, live, estimated and unknown remain visibly different. A missing fare says "Check on TGSRTC", never zero. Live times show only for a vehicle matched to that trip, with its age.
6. **Storage changes first.** Loading the two present city packs adds about 313 MB of memory in a test, and the free server has 512 MB. Timetables move to indexed SQLite files on disk (`node:sqlite`, already in use), one per region, read per search.
7. **Unlicensed feeds stay out of the public repository.** The image build fetches pinned files by SHA-256 and credits each source. Before any commercial use, each operator's permission is needed.

## Order of work

1. **Telangana and trains.** Open both feeds and test real pairs (Hyderabad with Nizamabad, Warangal, Karimnagar, Suryapet, Siddipet) before building on them; disk storage; any-town search; new trip form.
2. **Side panels.** Bus, train, metro and auto/cab, with group size and booked or not booked.
3. **Neighbours, then every state with a usable feed.** Andhra Pradesh, Karnataka and Maharashtra first. A coverage page states what is missing.
4. **Live positions** where a bus is matched to its trip.
5. **Flights,** once a source with Indian domestic coverage is proven and a key exists.

## Consequences

- Supersedes the single-corridor scope and, for phase 4, the "no live provider calls" line of the first milestone in AGENTS.md. The golden rule, integer money, no bookings by DoorFare and no coordinates in tracked files are unchanged.
- "Every village" and "live prices from every platform" are not promised. No source found provides either.

## Sources

[India_GTFS](https://github.com/reclaimchennai/India_GTFS) · [live-feed terms](https://api.reclaim.city/docs/) · [Uber API price estimates](https://developer.uber.com/docs/riders/references/api/v1.2/estimates-price-get) · [Telangana auto fares](https://hyderabadmail.com/telangana-auto-rickshaw-fare-revised-30-rupees-1-6-km/) · [Amadeus shutdown](https://www.tripgic.com/playbook/amadeus-api-shutdown-migration/) · [flight API free tiers](https://thunderbit.com/blog/best-flight-api-with-free-tiers) · [redBus API access](https://www.parse.bot/marketplace/435b2b4a-23c5-4306-8caf-4dee94e26565/redbus-in-api) · [IRCTC API status](https://railcore.tech/developers/irctc-api)

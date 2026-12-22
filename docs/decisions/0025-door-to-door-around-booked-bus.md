# 0025 · Door to door around a booked bus

**Status** · Proposed — autonomous default, pending user review. Built 23 December 2026 at the owner's request ("Yes, build it").

## Context

Intercity buses on the Hyderabad–Bengaluru corridor have no open timetable (decision 0024). The traveller already holds a booking: operator or service, boarding point, departure, expected arrival, drop-off point and fare. City networks on both ends now have real timetables (Hyderabad metro + city buses, Bengaluru BMTC). DoorFare's core promise is commitment-aware planning: a booked leg is never moved (AGENTS.md invariants; locks in core).

## Decision

1. **The booked bus is a fixed, traveller-entered leg.** DoorFare never searches, re-times or suggests a different intercity bus. It echoes the entered times and fare, labelled "as you entered them", and says it does not check bookings, seats or live position.
2. **First mile backwards.** The deadline is departure minus "be there early" minutes (default 30, the traveller's choice). `latestStart` binary-searches whole minutes over the four hours before the deadline for the latest start whose earliest arrival is on time. This is exact at minute resolution because earliest arrival never decreases as the start moves later.
3. **Station access counts.** When the home stop is a metro station, 240 s to get from the street onto the platform is added before the train; when the boarding point is a metro station, 120 s to get out is added after it, and the deadline applies to the street. Both show as steps ("Enter Panjagutta station (4 min)", "Exit to the street (2 min)"). Values come from the compiled timetable (`access`), the same assumed placeholders as street-to-station walks (0024).
4. **Last mile forwards** from arrival + "get off" minutes (default 10), crossing midnight into the next service day when needed.
5. **A late bus changes only the last mile.** The API's `lateMinutes` shifts the entered arrival on the host; the first mile and the booked bus are identical before and after (tested). The UI strikes through the original arrival.
6. **Fare** is the sum, in integer paise via core `addPaise`, of the known parts: metro fares, the entered ticket (rupees × 100 on the host) and any priced city legs. Any unknown part makes it a subtotal ("₹1010 + unpriced parts"); nothing known shows Unknown.
7. **UI.** "Door to door" is the first tab; "City trips" and "Sample night" (the original recorded replay) remain.

## Evidence (real feeds, 2026-12-23)

Panjagutta → MGBS (8207, 17:30, report by 17:00) → Kempegowda 04:37 next morning → Muneshwara Devasthana: enter the station 16:39, Red line 16:43:53 → MGBS 16:58, out by 17:00; off the bus 04:47; KBS-3A 04:55 → 05:20. Fare ₹40 + ₹970 = ₹1010 plus the unpriced BMTC bus. With the bus 30 min late: 05:07, out by 05:17, 352-B 05:20 → 05:41; the Hyderabad part unchanged. Each plan takes about 2.5 s (several searches for the latest start).

## Consequences

- This is the product's main flow: one plan from home to destination around the traveller's commitment.
- Not yet: reporting-time and platform information for the boarding point, live delays, or a "leave a little earlier" safety option when the spare time is zero.

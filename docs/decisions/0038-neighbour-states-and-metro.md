# 0038 · Hyderabad Metro, three neighbour states and a faster search

**Status** · Accepted for the data (Rithwik's yes to the four downloads, 23 December 2026). The assumed numbers are defaults pending review. Extends decision 0037.

## What the four feeds really are

| Feed | Trips | Limits found |
|---|---|---|
| APSRTC, Andhra Pradesh | 54,812 | 6,219 trips contain an impossible hop or total time, often one misplaced stop. No licence stated |
| KSRTC, KKRTC, NWKRTC, Karnataka | 1,850 | Reserved long-distance services only. Stops are whole towns. No licence stated |
| MSRTC, Maharashtra | 13,497 | Read by OCR from timetable boards. Only the first departure is published; every later time is the source's estimate (14,370 of 27,867 rows). No licence stated |
| Hyderabad Metro | 2,758 | Most intermediate times estimated; part of the Green line is "every 8 or 12 minutes". Has fares. ODbL |

## Decision

1. **Two metro price lists, one meaning each.** All 2,652 station pairs compared differ. The official open-data file has the chart fares (₹12 to ₹75) and this feed the fares charged after the metro's discount (₹11 to ₹69). The two scales match step for step on 2,618 pairs (98.7%). Travel shows the charged fare and says so; City trips keeps the official chart fare. One metro ticket covers changes inside the metro.
2. **Estimated times are marked.** A route carries `approx` when its source marks a time as estimated or gives a headway. The page and the panel say so. The train feed writes that mark on every row, so it means nothing there and is ignored.
3. **Bad stops are left out, not whole trips.** If removing one or two stops makes a trip possible, the trip stays without them: 6,486 trips. 1,189 stay impossible and are dropped. A bus that takes over five hours for a hop at walking pace has the wrong day and is treated the same way. Nothing is moved or re-timed.
4. **Whole-town stops** (Karnataka, Maharashtra) join the town of that name within 15 km. A change to or from them is offered only at a bus or railway station within 1.5 km, and at least 15 minutes is allowed.
5. **The change allowance also applies after a walk.** Decision 0037 said ten minutes for every change, but the search skipped it when a walk came between two vehicles. Now it is ten minutes, two onto a metro, and none extra into a railway station, whose walk already includes ten.
6. **Direct services first.** Direct departures come from a lookup. The search with changes runs only to beat the best of them by 20 minutes, or when there are none. City trips and Plan your night keep their earlier rules.
7. **The auto tariff is Telangana's only.** It is used where TGSRTC or Hyderabad Metro run most of the bus and metro patterns through the place, or the place is within 25 km of Hyderabad's main stations. Elsewhere the panel shows no price and says why. It is a rule of thumb for the state, not a map: of 24 places checked, none outside Telangana got the tariff, and Kodad near the border is wrongly left without it.
8. **Memory.** The region file is 30 MB. The local server peaked at 313 MB with everything loaded. The image caps the JavaScript heap at 320 MB, because the free host has 512 MB in all.
9. **Everyday names** such as Bangalore, Mysore, Vizag and Tirupathi find the listed town.

## Not done

- Ordinary Karnataka buses, private buses, other states, live positions, flights.
- Bus and train fares, which none of these feeds contain.
- Checking the timetables against buses on the road.

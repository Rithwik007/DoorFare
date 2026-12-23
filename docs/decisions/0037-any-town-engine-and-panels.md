# 0037 · Any-town search, compact timetables and booking panels

**Status** · Accepted for the data and the direction (Rithwik's yes, 23 December 2026). The assumed numbers below are defaults pending review. Implements phase 1 of decision 0036 and its panels for buses, trains, autos and cabs.

## What the real data showed

- The statewide TGSRTC feed covers the district towns asked for. Routes naming each: Nizamabad 222, Karimnagar 213, Khammam 202, Mahabubnagar 174, Warangal 136, Suryapet 124, Adilabad 102, Siddipet 87.
- Many villages share a stop name, so merging stops by name, as the city packs do, would join places far apart.
- 1,417 trains run for more than 24 hours. The old search looked at today and yesterday only and could not board a train on day 3 of its run.
- 836 trips had impossible times, such as about 150 km in 30 minutes by bus.
- The train feed's header says it expired on 30 September 2026 while its calendars run into 2027.
- A search result claimed TGSRTC times are summed twice. The feed already in use does not show it: median speed is 20 km/h over 48,202 measured trips.

## Decision

1. **Compact packs replace the SQLite idea in 0036.** `tools/build-region.mts` writes `data/compiled/<key>.dft`: a JSON header, then flat Int32 arrays read in place. With both cities and the region loaded, the server peaked at 253 MB on the development PC; the two cities alone had used about 313 MB as JSON.
2. **The search engine reads those arrays directly.** Results are unchanged for the city packs: 65 random queries on the Hyderabad and Bengaluru packs gave identical journeys, leg for leg, from the previous engine and this one. A regional search takes about 30 to 60 ms on an idle development PC.
3. **Places.** Stops share a place only when their names match and they are within 1.5 km. A town joins its bus stations and a railway station of the same name within 15 km. Ten large cities and hubs have a hand-written list of main stations. Every other stop says which town it is near.
4. **Impossible trips are left out** when a bus would exceed 85 km/h or a train 165 km/h, with one minute's grace, and the build reports the count. Slower errors can remain.
5. **Ranking.** Ten minutes for each change, 10 minutes to reach a platform, up to 1.5 km on foot between a railway station and a bus stop. Each extra change must save 20 minutes. The best bus and best train are both shown where they exist within 12 hours of the first arrival. Changes with under 30 minutes to spare carry a warning. All assumed.
6. **Panels.** A bus or train panel lists the day's direct services between the two towns and links to TGSRTC, redBus, IRCTC or NTES. The feeds hold no fares, so it says so. "Already booked" hides the alternatives; DoorFare does not check the ticket and does not store it. The link list is fixed in code. Nothing is sent to those sites.
7. **Auto estimate.** The traveller gives the distance and the group size. ₹30 to 1.6 km, ₹1.40 for each further 100 m, one and a half times from 23:00 to 05:00, in integer paise. The tariff was read in press reports of G.O.Ms No. 46 of 2 October 2026, not in the order itself, and the panel says it is an estimate. Cabs and bike taxis show no price.
8. **Feeds stay out of the repository.** They state no licence. The image build downloads the two files, checks their pinned SHA-256 and deletes them after compiling. If a source file changes, the build stops and the running version stays up.

## Verification

- New tests in `packages/agent-orchestrator/test/go.test.ts`, on a synthetic region, cover places, impossible trips, multi-day trains, the binary round trip, panels, tariff boundaries and closed failures.
- Real trips checked by hand through the local API: Hyderabad to Nizamabad, Warangal, Siddipet, Suryapet and Chennai; Siddipet to Khammam; Nizamabad to Bengaluru; Karimnagar to New Delhi. Bus 8207 reaches Kempegowda at 04:37, which matches the recorded research trip.

## Not done

- Hyderabad Metro inside this search. It needs one more small feed (0.5 MB, ODbL) from the same catalogue.
- Buses of other states, live positions and flights (phases 3 to 5 of 0036).
- Timetable accuracy against buses on the road has not been checked.

# 0041 · What twenty everyday trips showed

**Status** · Accepted fixes; the numbers are defaults pending review. Rithwik asked on 24 December 2026 for all test scripts and 20 common trips to be run and anything wrong fixed.

## Method

Twenty common trips over Telangana, Andhra Pradesh, Karnataka, Maharashtra and long-distance trains were run on the live site for Monday 28 December 2026, and read as a traveller would. All 111 legs matched the original feed files. The faults were in which trips were offered, which the automated checks could not see.

## Faults and fixes

1. **The metro was missing from Miyapur to Raidurg.** Every change had to save 20 minutes, also between metro lines. A metro line change now counts as 3 minutes, a metro-only trip is shown where both places have a station, and a metro change is never called tight.
2. **Mumbai and Pune lacked their other bus stands.** Borivali, Kurla and Parel now belong to Mumbai, Swargate and Shivajinagar to Pune, Perambur to Chennai. Two spellings of a town (Anantapur, Ananthapur) join when they are within 15 km.
3. **Leaving far too early.** The search takes the first vehicle that makes a connection. The plan now uses the latest first vehicle that leaves at least 30 minutes for the change.
4. **Safe connections first.** A connection with under 30 minutes to spare no longer hides a safer one, and follows it when both arrive together.
5. **"No bus" was implied where our data has a gap.** The Maharashtra timetable has no bus starting from Mumbai, Thane, Nagpur, Chhatrapati Sambhajinagar, Nanded, Satara or Dhule. A result with trains only now says that buses may still run, and the coverage text names the gap.
6. **Midnight tooltip.** An arrival rounded up past midnight showed its exact time with the wrong date.

The services running on a date are now remembered, which keeps searches as fast as before with the extra checks (middle time 146 ms against 136 ms on the same machine).

## Still open

- Maharashtra departures from the cities above need a better source.

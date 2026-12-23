# 0032 · On-device GPS matching (P1, P4, P5)

**Status** · Accepted boundary ([0015](0015-on-device-tracking-boundary.md), approved by Rithwik on 23 December 2026). The implementation details below are an autonomous default, pending review.

## Decision

1. **Stop file.** `tools/build-stopfile.mts <city> <zip>[,<zip>...]` reads `stops.txt` from the locally downloaded feeds and writes `data/stops/<city>.json`, which is git-ignored.
   - **Keys.** Stops are keyed by the same normalised display names the timetable search groups stops by, so a plan's stop names find their points.
   - **Precision.** Points keep six decimals, as in the feed.
   - **Never committed.** A test fails if anything under `data/` is tracked. A deployment without the file has GPS off.
2. **Serving.** `POST /api/stopfile {city, names}` returns only the requested stops (at most 40): the plan's own stops, never the whole file. Without a file the route answers `no_stop_file`.
3. **Matching on the device.** `apps/web/src/gps.ts` is the only browser file allowed to read location; a web test enforces that. That file may not call the API or store anything.
   - **Starting and stopping.**
     - It starts only from the traveller's "Use my location while this page is open" tap.
     - It pauses while the page is hidden and resumes when it is visible again.
     - It stops on denial or "Stop using location".
   - **Which fixes count.** Fixes less precise than 150 m are ignored.
     - A stop matches within 80 m, or within the fix's accuracy if larger.
     - When two different stops are both in range, the fix is ignored as ambiguous.
     - A stop is reported only after 2 consecutive matching fixes.
     - All three thresholds are assumed values.
   - **Discarding fixes.** Each fix is discarded after matching. Only the stop name leaves the file.
4. **Progress.** `POST /api/door/progress {door request, atStop}` takes a stop name, never a position.
   - **Comparing.** It compares the stop's planned time in the door-to-door plan with the server clock (India time), on a 24-hour clock within twelve hours either way. It returns the minutes behind or ahead and a fixed sentence.
   - **Re-plan offer (P5).** At the drop-off or later in Bengaluru, a late arrival offers a re-plan of the Bengaluru part for that many minutes. The traveller taps to apply it, and the booked bus is never moved.

## Limits

- **Sample night.** GPS works for the door-to-door planner, whose stops come from public feeds. The recorded sample night keeps manual "I'm here" reports, because its places come from private research evidence that must not be reused for matching.
- **Accuracy.** Indoor and underground fixes are often missing or imprecise, so they are ignored rather than guessed. Manual reporting stays available.
- **Testing.** The matcher is tested with generated positions. Real-phone behaviour has not been checked yet.

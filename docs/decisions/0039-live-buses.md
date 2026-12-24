# 0039 · Live buses for APSRTC and TGSRTC

**Status** · Accepted for the feature (Rithwik, 23 December 2026). Limits and wording below are defaults pending review. Implements phase 4 of decision 0036 for the states already built.

## What the live feeds contain (measured on the night of 23 December 2026, 23:33 to 23:55)

| | APSRTC | TGSRTC |
|---|---|---|
| Buses reporting | 1,537 | 6,056 |
| Tied to a scheduled trip | 1,411 | 58 |
| Joined to our timetable by trip id | about 99% | about 95% |
| How the source ties them | The vehicle carries the operator's own trip code | Mostly a number plate only; the few matches have a median delay near two hours |

- Karnataka and Maharashtra have no live feed. Bengaluru city buses have one, but none of its 248 trip ids appear in our Bengaluru timetable.
- The median APSRTC signal was about five minutes old.
- For more than half of the APSRTC trips the source's next stop is only "due now", with no forecast behind it.

## How good are the forecasts?

Forecasts were recorded every 30 seconds for 21 minutes and compared with when each bus's next stop moved on. Only forecasts followed for at least seven minutes past their time count, so early buses are not over-represented.

| APSRTC forecast | Followed | Bus seen past the stop | Error of those, 10th / middle / 90th percentile | Over 5 min early, of all followed |
|---|---|---|---|---|
| 0 to 4 min ahead | 1,019 | 53% | -4.6 / -0.3 / +6.2 min | 5% |
| 4 to 8 min ahead | 367 | 54% | -8.2 / -0.5 / +7.3 min | 12% |
| 8 to 12 min ahead | 328 | 50% | -11.8 / -1.6 / +4.7 min | 16% |

About half had not been seen passing in that time: they were later than forecast or stopped reporting. The forecasts answer "is my bus late?" well and "exactly when?" badly. TGSRTC had too few buses to judge (218 forecasts, 41 seen passing).

One late evening only. The daytime check follows.

## Daytime check (Thursday 24 December 2026, 10:07 to 10:29)

Same method and length, 44 readings of each network.

| | APSRTC evening | APSRTC daytime | TGSRTC evening | TGSRTC daytime |
|---|---|---|---|---|
| Buses tied to a scheduled trip | 1,411 | 3,284 | 58 | 892 (740 with stop times) |
| Joined to our timetable by trip id | about 99% | 98% | about 95% | 95% |
| Share of trips scheduled to be running that are live | not measured | 40% (2,416 of 6,083) | not measured | 12% (549 of 4,704) |
| Median signal age | about 5 min | 4.8 min | not measured | 2.5 min |
| Next stop only "due now" | over half | 57% | not measured | 35% |

| Daytime forecast | Followed | Bus seen past the stop | Error of those, 10th / middle / 90th percentile | Over 5 min early, of all followed |
|---|---|---|---|---|
| APSRTC, 0 to 4 min ahead | 1,502 | 72% | -6.8 / -2.0 / +4.7 min | 18% |
| APSRTC, 4 to 8 min ahead | 1,714 | 77% | -9.3 / -2.4 / +4.5 min | 25% |
| APSRTC, 8 to 12 min ahead | 1,639 | 71% | -10.9 / -3.5 / +3.1 min | 29% |
| TGSRTC, 0 to 4 min ahead | 1,359 | 68% | -2.9 / +1.8 / +6.1 min | 4% |
| TGSRTC, 4 to 8 min ahead | 1,113 | 57% | -2.3 / +1.8 / +6.5 min | 3% |
| TGSRTC, 8 to 12 min ahead | 726 | 48% | -2.9 / +1.9 / +5.9 min | 3% |

- More daytime buses are seen passing, so fewer forecasts are left open than in the evening. The size of the error is similar, but APSRTC buses now lean early.
- **APSRTC never reports a bus as early.** No next stop was ahead of its published time, so "on time" can hide an early bus. Of 1,717 stops forecast less than 3 minutes late, the bus was certainly past more than 5 minutes before the published time at 13%, and more than 10 minutes before at 1.6%. "Certainly" means a signal already showed it past.
- **TGSRTC trackers can be far ahead.** Past the first stop, 16% showed the next stop more than 10 minutes before its published time, and 26% more than 30 minutes after it. In the same early-passing test, 25% of its stops were passed more than 5 minutes early and 18% more than 10. Leaving out trackers more than 10 minutes ahead cuts these to 10% and 2.5%.
- TGSRTC progress is also shaky: 9% of its moves past a stop were withdrawn within 10 minutes, usually by 2 stops, against 1% for APSRTC.
- Forecast errors show whether a tracker agrees with itself. They cannot show that the source tied a TGSRTC bus to the right run, so the 30-minute limit for believing a TGSRTC delay stays.
- Stuck trackers are rarer by day: about 8% of 1,207 APSRTC buses at least ten minutes overdue kept the same next stop for 20 minutes.

What changed because of this:

1. A tracker more than 10 minutes ahead at its next stop, other than the first stop, now reads "Tracker does not fit the timetable" with scheduled times. This limit touched no APSRTC bus in the recording.
2. The advice beside live times now says to be at the stop at least 10 minutes before the published time.
3. "Already left" for a TGSRTC bus now says its trackers sometimes jump ahead and back.
4. The Data page said most running APSRTC buses can be tracked. That was wrong. It now says about 4 scheduled buses in 10, and about 1 in 8 for TGSRTC by day.

One evening and one weekday morning in the same week. Other hours, weekends and festival days are not measured.

## Decision

1. **Match by trip id only.** A leg is live only when the operator's own id for that trip, on that service day, is in the feed. Ids are kept in the timetable file as two 32-bit hashes. DoorFare never guesses from place, time or route.
2. **No positions.** (Replaced by decision 0040 for a trip whose map is open.) The server reads the trip-updates feed: next stops, forecast times and the time of the last signal. It never requests vehicle positions, stores nothing and logs nothing. This keeps decision 0009 and the publisher's request not to redistribute raw positions.
3. **Asked only while someone is looking.** One shared request per network, at most every 20 seconds (the publisher asks for 15 to 30). The page asks every 30 seconds while a plan is open, the tab is visible and the trip is near. `DOORFARE_LIVE=off` turns it off.
4. **What is called live.** The feed must be under 5 minutes old and the bus heard within 15 minutes. Otherwise the page says there is no recent signal and shows scheduled times.
5. **Words instead of false precision.** "Due now" is never shown as a time. A bus not yet past your stop after its time is "at least N min late". Forecast times say "about", with advice to be there early. No departure is shown before the published time.
6. **Stuck trackers.** Of 708 APSRTC buses at least ten minutes overdue at their next stop, 16 to 20% still showed the same next stop 20 minutes later, nearly all of them still sending. The rest moved on or left the feed. When a bus is 20 minutes or more overdue at its next stop, the page says it may be closer than shown or have left already.
7. **Doubts are shown as doubts.** A bus reported past your stop over ten minutes before it is due, or a TGSRTC bus matched more than 30 minutes late, reads "Tracker does not fit the timetable". So does a tracker more than ten minutes ahead at its next stop (added after the daytime check).
8. **Connections.** When a live time is involved, the page says if the next connection would be missed or is under ten minutes. Nothing is re-planned by itself.
9. **Panel fix.** The planned service is always listed and highlighted at the stops in the plan, also when a train calls at two stations of one town.
10. **Typed names.** A place typed but not picked takes the first match, and the list says whether an entry is a whole town, a railway station or one stop.

## End-to-end check of the states built so far

- 1,439 random trips across Telangana, Andhra Pradesh, Karnataka, Maharashtra, the metro and railway stations. No wrong start, end, order, date, mode or change allowance. The first 667 exposed the panel defect; the next 772 had none.
- 2,700 legs from those trips checked by separate code against the original feed files: 2,673 match stop for stop and second for second on a day the service runs. The other 27 are metro trains the source gives only as a headway.
- 118 of 118 random journeys between the 120 busiest towns had an answer. Between random villages and halts, 503 of 1,439 had none, and the page says so.
- Whether the operators run what their timetables say has not been checked.

## Consequences

- The "no live provider calls" line of the first milestone in AGENTS.md no longer applies to this one read-only source. Tests still make no network calls.
- Adding a network means its live feed and its timetable must share trip ids. That is checked before it is listed.

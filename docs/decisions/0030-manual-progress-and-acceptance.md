# 0030 · Manual progress reports, acceptance replay and offline delivery

**Status** · Proposed — autonomous default, pending user review. 23 December 2026. Covers Tasks 22 and 25 and Milestone 5 items P2, P3 and P5. P1 and P4 are not done: they depend on decision [0015](0015-on-device-tracking-boundary.md), which waits for Rithwik's approval.

## Progress without location (P2, P3, P5)

[0015](0015-on-device-tracking-boundary.md) is still Proposed and gates device location. It also says manual "I am here" must work without consent, a stop file or a signal. So progress is built on manual reports only, and no location is read anywhere.

- **Report.** A report is a leg, "started" or "finished", and a time. The page sends a leg letter and a wall clock ("05:10"). The host turns the clock into a service instant: the journey's start day, moved one day on when the clock lands more than 12 hours before the leg's planned time. The browser does no time arithmetic.
- **Engine.** `progressStatus` lives in the reality checker and is pure. Reports must follow the journey: legs in order, "started" before "finished", and time never going back. It returns:
  - the current leg and the last event;
  - the signed seconds behind plan;
  - the age of the last report;
  - the overnight bus's arrival delay once that bus is reported finished;
  - a walking-pace multiplier.

  These are exactly the outputs 0015 allows out of a tracking component.
- **Pace.** Actual over planned time, summed over completed walks. It is reported only after at least 2 walks, and bounded between 1/2 and 2/1. These bounds are assumed placeholders. Otherwise the pace is "unknown".
- **"On plan".** Within 60 s either way counts as on plan (assumed).
- **Simulated traces (P3).** Tested traces:
  - a slow walker;
  - a 20-minute wait at the metro;
  - the overnight bus 10 minutes late;
  - a reporting dropout with its age;
  - an underground gap where a "started" report is missing;
  - malformed and out-of-order reports.
- **Automatic preview (P5).** When reports show the overnight bus arrived late, the host prepares the same recovery preview as "Re-plan around a delay". It is a preview only, and only the traveller can pick an option. When reports before the overnight bus show the traveller behind by more than the planned spare time, the result is "booked bus at risk": DoorFare says so and never moves the booked bus.

## Acceptance replay (Task 22)

One test drives one session through every write (save, lock, re-plan, start trip), then restarts twice:
1. **Restart with the model and memory gone.** A new process with the model refused and memory off restores the exact view and the exact stored history. A question still gets the checked local answer, and a repeated "Start trip" replays.
2. **Restart with the store gone.** A new process with the store deleted cannot reopen the session. A fresh session shows exactly the original supplied-input facts.

`fetch` is replaced for the whole test and counts zero calls.

## Offline delivery (Task 25)

The roadmap goal is that the product works cold with the API, model and store absent.
- **Sample replay.** The committed single-file `demo/doorfare.html` covers this. It is built from core only, and its tests check it for external resources, modules and dynamic imports, and check edit, reset and reopen.
- **Door-to-door plan.** The website keeps the last plan on the device and shows it with "Offline" when the server cannot be reached. A service worker caches the page shell (0026).

Opening the deployed site with no network on a phone is still unverified: the embedded browser here refuses the service worker.

## Not done

- **P1** is approving or rejecting 0015.
- **P4** is the browser location adapter. It needs that approval, plus a local stop file with coordinates, which 0009 keeps out of the repository.

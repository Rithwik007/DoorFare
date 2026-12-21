# 0019 · Independent transfer delays and fragility

**Status** · Accepted by Rithwik. The 300-second fragility threshold remains an assumed placeholder.

## Which connections need attention?

| Parameter | Value | Basis | Effect |
| --- | ---: | --- | --- |
| Fragility threshold | 300 s | **Assumed**, uncalibrated | Flag a feasible transfer with 0 through 300 seconds of slack when the caller chooses this value. |
| Default delays | 1, 300, 900, 1800 s | [R25](../01-Requirements.md) | Apply each independently to the inbound arrival. |

Five minutes matches the first minute-scale R25 case. A transfer at the threshold survives that delay with no spare time. Revisit the warning threshold when traveller feedback or measured transfer durations are available. Changing it affects only the flag. The caller must supply a nonnegative whole number of seconds. [The simulator](../../packages/reality-checker/src/delays.ts) exports the assumed value for callers to choose explicitly.

## What counts as the first break?

Hold the planned departure fixed and apply the allowance once. Equal ready and departure times still connect. For feasible baseline slack S, the exact first break is S + 1 second. Separately report the smallest supplied offset that fails, or null if all hold. A connection can be fragile even if no supplied delay breaks it.

Negative slack means already broken. A missing baseline departure means there is no connection in the sample to test. Both start at a first break of zero and neither is flagged fragile. Missing slack stays null. This distinguishes an absent option from a feasible connection with zero slack.

## What changes downstream?

Each transfer starts from the same selected plan. A held connection adds no gate delay. Missing the intercity departure leaves no replacement in this sample. After an onward miss, check all retained local departures against the service calendar and delayed readiness. Pick the earliest feasible departure. The public option number is the one-based input row in this sample. It cannot establish a verified service identity or boarding right.

Use core’s final walk to estimate gate arrival. Compare all gate changes with the selected plan before any delay or adjustment. With [0017](0017-transfer-conditions.md) conditions, run a second series against the same departure with the adjusted allowance. Other connections stay fixed. For example, a metro hold says nothing about whether the adjusted onward connection works. No series changes the journey, clears a lock, resolves the terminal cutoff or alters [the screening score](0018-feasibility-score.md).

The [delay tests](../../packages/reality-checker/test/delays.test.ts) compare the retained departures with core’s planner on the recorded corridor. The earliest feasible departure and best gate arrival agree here. Recheck that assumption before using a timetable with overtaking services. A missing continuation describes only the retained sample.

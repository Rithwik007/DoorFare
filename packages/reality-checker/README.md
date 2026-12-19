# Reality checker · ordered transfers

Use `transferRecords(journey, sample, edit?)` from `@doorfare/reality-checker`. It returns a core `Result` containing a frozen list of `TransferRecord` values in journey order. Supply the journey from `assembleSample` and its parsed sample. The legs preserve the recorded times. Only the sample carries the transfer allowance. Omit the edit for the recorded plan or pass a local arrival such as `04:30:01`. An edit calls the core planner and leaves the journey untouched.

## Reading a record

- The ordered pair of leg IDs identifies the change within a journey. D52 counts metro → intercity at MGBS and intercity → local bus at Kempegowda. The first-mile leave-by has no preceding boarded service. A contiguous part of this journey can be checked on its own. Fewer than two rides, including the empty input `{ legs: [] }`, gives an empty list.
- Arrival and departure retain their service day and exact decimal seconds. Dates stay on their original axes. The recorded arrival has 103020 seconds on 16 December, equivalent to 04:37 on 17 December. Time and duration labels come from core evidence and `sourceName`. Age is unknown (`null`). Private lookup keys stay internal.
- Each allowance already includes its walk. MGBS uses only the 74-second terminal walk because the reporting cutoff is unknown. The onward allowance includes the 489-second walk in its 900 seconds. Feasibility describes timing only. It cannot establish boarding rights.
- `slackSeconds` is a signed decimal integer string. Zero qualifies. The latest rejected departure has its own `lastMissed` entry with a negative margin when available. At 04:30:01 the 04:45 bus misses by one second and the selected 04:55 bus has 599 seconds left. Without a selection, departure and slack are null and feasible is false. This says nothing about services outside the sample.
- Core supplies the plan, aligned time arithmetic, transfer feasibility and explanation facts. Core errors propagate. A different boarded pattern, mismatched core service identity or inconsistent recorded timing returns `journey_mismatch`. General route discovery and checks on other journeys remain out of scope.

## Boundaries and verification

Production source uses its own modules and the public `@doorfare/core` entry only. Core stays self-contained. No package may import an app. The [test scanner](../../tools/boundaries.mts) resolves TypeScript imports against each workspace configuration and checks real owners against the [layout](../../docs/blueprint/02-layout.md). Node, the root TypeScript compiler and repository test helpers are available to tests only.

From the repository root in PowerShell with the locked development tools installed, run the following commands.

```powershell
npm.cmd --offline test
npm.cmd --offline run coverage
```

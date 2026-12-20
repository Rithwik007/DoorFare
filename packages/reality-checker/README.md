# Reality checker · ordered transfers and evidence

Use `transferRecords(journey, sample, edit?)` from `@doorfare/reality-checker`. It returns a core `Result` containing a frozen list of `TransferRecord` values in journey order. Supply the journey from `assembleSample` and its parsed sample. The legs preserve the recorded times. Only the sample carries the transfer allowance. Omit the edit for the recorded plan or pass a local arrival such as `04:30:01`. An edit calls the core planner and leaves the journey untouched.

## Reading a record

- The ordered pair of leg IDs identifies the change within a journey. D52 counts metro → intercity at MGBS and intercity → local bus at Kempegowda. The first-mile leave-by has no preceding boarded service. A contiguous part of this journey can be checked on its own. Fewer than two rides, including the empty input `{ legs: [] }`, gives an empty list.
- Arrival and departure retain their service day and exact decimal seconds. Dates stay on their original axes. The recorded arrival has 103020 seconds on 16 December, equivalent to 04:37 on 17 December. Time and duration labels come from core evidence and `sourceName`. Age is unknown (`null`). Private lookup keys stay internal.
- Each allowance already includes its walk. MGBS uses only the 74-second terminal walk because the reporting cutoff is unknown. The onward allowance includes the 489-second walk in its 900 seconds. Feasibility describes timing only. It cannot establish boarding rights.
- `slackSeconds` is a signed decimal integer string. Zero qualifies. The latest rejected departure has its own `lastMissed` entry with a negative margin when available. At 04:30:01 the 04:45 bus misses by one second and the selected 04:55 bus has 599 seconds left. Without a selection, departure and slack are null and feasible is false. This says nothing about services outside the sample.
- Core supplies the plan, aligned time arithmetic, transfer feasibility and explanation facts. Core errors propagate. A different boarded pattern, mismatched core service identity or inconsistent recorded timing returns `journey_mismatch`. General route discovery and checks on other journeys remain out of scope.

## Evidence resolution

Use the public entry of `@doorfare/reality-checker`. The functions below produce frozen `Result` records. See [0016](../../docs/decisions/0016-evidence-policy.md) for policy and `evidenceReasons.time`, `.ledger` and `.errors` for the closed codes.

- `resolveTime(event, readings, maximumAge?)` accepts `arrival` or `departure`. Supply comparable readings for one event. Each is a core labelled service instant plus `age` as core Seconds or null. A supplied limit is also core Seconds. Older readings remain visible with `used: false`. Unknown ages remain unknown and participate. An edit is a scenario and is rejected here.
- `resolveRecordedArrival(sample, evaluation?, maximumAge?)` gets both scheduled readings from core and derives their ages at the supplied observation instant. Without an evaluation their ages are unknown. The replay resolves 04:30 and 04:37 to 04:37 on the next day, with a spread of 420 seconds. The reverse conservative rule applies to departures. An empty list represents an absent cutoff and yields no bound.
- `fareLedger(journey, fares?, evaluation?)` takes a validated core journey. Pass `assembleSample`’s separate `fares` array to retain D42 observations. No clock is read. Public source labels come from core. A source with no reviewed display label appears as null. Private reference keys never leave the checker.

Always show `evidenceQuality` beside `status` and keep `basis` with `knownAmount` in paise. `complete` describes coverage only. `indicative_only` means no component has approved proof, including when all prices are missing. `nothing_priced` still means the amount is unknown. The internal arithmetic also distinguishes `verified_only` from `mixed` when preclassified amounts are supplied. The known amount includes each priced component once. `verifiedTotalPaise`, `indicativeTotalPaise` and `estimatedRangePaise` are separate groups. The range contains only the estimates. Do not add the groups to the known amount. Empty groups are null. A costless walk is outside fare accounting. Represent a missing non-walk fare with a missing component. A missing component value contributes a leg ID to `unpricedLegIds`. A missing required component object is an invalid journey.

The recorded prices have no approved checkout proof. The complete indicative sum is 104,500 paise. With the onward price missing the status is `subtotal_with_unpriced` and 101,000 paise remain known. With no priced components the status is `nothing_priced` and the amount is missing. All outputs are local and do not grant permission to send data to a provider.

## Boundaries and verification

Production source uses its own modules and the public `@doorfare/core` entry only. Core stays self-contained. No package may import an app. The [test scanner](../../tools/boundaries.mts) resolves TypeScript imports against each workspace configuration and checks real owners against the [layout](../../docs/blueprint/02-layout.md). Node, the root TypeScript compiler and repository test helpers are available to tests only.

From the repository root in PowerShell with the locked development tools installed, run the following commands.

```powershell
npm.cmd --offline test
npm.cmd --offline run coverage
```

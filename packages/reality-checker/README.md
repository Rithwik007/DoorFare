# Reality checker · ordered transfers and evidence

Use `transferRecords(journey, sample, edit?)` from `@doorfare/reality-checker`. It returns a core `Result` containing a frozen list of `TransferRecord` values in journey order. Supply the journey from `assembleSample` and its parsed sample. The legs preserve the recorded times. Only the sample carries the transfer allowance. Omit the edit for the recorded plan or pass a local arrival such as `04:30:01`. An edit calls the core planner and leaves the journey untouched.

## Reading a record

- The ordered pair of leg IDs identifies the change within a journey. D52 counts metro → intercity at MGBS and intercity → local bus at Kempegowda. The first-mile leave-by has no preceding boarded service. A contiguous part of this journey can be checked on its own. Fewer than two rides, including the empty input `{ legs: [] }`, gives an empty list.
- Arrival and departure retain their service day and exact decimal seconds. Dates stay on their original axes. The recorded arrival has 103020 seconds on 16 December, equivalent to 04:37 on 17 December. Time and duration labels come from core evidence and `sourceName`. Age is unknown (`null`). Private lookup keys stay internal.
- Each allowance already includes its walk. MGBS uses only the 74-second terminal walk because the reporting cutoff is unknown. The onward allowance includes the 489-second walk in its 900 seconds. Feasibility describes timing only. It cannot establish boarding rights.
- `slackSeconds` is a signed decimal integer string. Zero qualifies. The latest rejected departure has its own `lastMissed` entry with a negative margin when available. At 04:30:01 the 04:45 bus misses by one second and the selected 04:55 bus has 599 seconds left. Without a selection, departure and slack are null and feasible is false. This says nothing about services outside the sample.
- Core supplies the plan, aligned time arithmetic, transfer feasibility and explanation facts. Core errors propagate. A different boarded pattern, mismatched core service identity or inconsistent recorded timing returns `journey_mismatch`. General route discovery and checks on other journeys remain out of scope.

## Supplied transfer conditions

Call `adjustTransfers(records, conditions, rules)` with the frozen list returned by `transferRecords`. Pass `[]` for absent conditions. The caller chooses the table explicitly. [Decision 0017](../../docs/decisions/0017-transfer-conditions.md) lists the accepted, assumed defaults and bounds in [assumedTransferRules](src/rules.ts).

```ts
const checked = adjustTransfers(records, [
  { kind: 'luggage', label: 'carried' },
  { kind: 'weather', label: 'rain' },
  { kind: 'late_night', enabled: true },
  { kind: 'pace', multiplier: [11, 10] }
], assumedTransferRules);
```

Supply each kind at most once. Luggage accepts `none` or `carried`, weather accepts `dry`, `rain` or `heat`, and late-night needs a boolean. Pace is a walking duration ratio of two safe integers with a positive denominator. The assumed baseline is 1/1 and the upper bound is 3/2. Missing conditions stay unknown. Explicit neutral values remain visible. No clock or inference supplies them.

For allowance A and walk W, the base buffer is B = A − W. With the assumed caps, W′ = ceil(W × min(product of factors, 3/2)) and A′ = W′ + B + min(sum of added seconds, 120). Round the scaled walk upward once. The onward walk is 489 seconds inside 900, leaving 411 seconds. The example gives W′ = ceil(489 × 726/500) = 711, so A′ = 711 + 411 + 120 = 1,242 seconds. The change is +342. Core checks the original departure against the later ready time. At 04:37, slack changes from +180 to −162 seconds. Zero still qualifies.

Read the frozen result in journey order. Each row keeps the entire `original`, the adjusted walk, allowance, signed slack and delta as decimal seconds, and timing feasibility. A missing departure leaves slack null and feasible false. `reportingCutoff` stays unknown. Never infer boarding safety. Applied values share `evidence` with basis `estimated`, public source `assumed`, table version and unknown age. Unchanged results retain the original labels. No adjustment changes a selection or the journey.

- `no_conditions` returns the original values. `applied` gives each rule’s factor, requested extra buffer and actual delta in `changes`. The fixed order is luggage, weather, late-night and pace. Each prefix uses the original walk.
- `unsupported_condition`, `duplicate_condition`, `out_of_range` and `lowers_allowance` reject the whole set. Check the row reason and each entry’s `issue`. Unrecognised rules have null IDs. No supplied free text is copied.
- `invalid_transfer` is a separate input error if core cannot calculate a valid transfer, for example when W exceeds A. It is outside the six condition outcomes.

## Evidence resolution

Use the public entry of `@doorfare/reality-checker`. The functions below produce frozen `Result` records. See [0016](../../docs/decisions/0016-evidence-policy.md) for policy and `evidenceReasons.time`, `.ledger` and `.errors` for the closed codes.

- `resolveTime(event, readings, maximumAge?)` accepts `arrival` or `departure`. Supply comparable readings for one event. Each is a core labelled service instant plus `age` as core Seconds or null. A supplied limit is also core Seconds. Older readings remain visible with `used: false`. Unknown ages remain unknown and participate. An edit is a scenario and is rejected here.
- `resolveRecordedArrival(sample, evaluation?, maximumAge?)` gets both scheduled readings from core and derives their ages at the supplied observation instant. Without an evaluation their ages are unknown. The replay resolves 04:30 and 04:37 to 04:37 on the next day, with a spread of 420 seconds. The reverse conservative rule applies to departures. An empty list represents an absent cutoff and yields no bound.
- `fareLedger(journey, fares?, evaluation?)` takes a validated core journey. Pass `assembleSample`’s separate `fares` array to retain D42 observations. No clock is read. Public source labels come from core. A source with no reviewed display label appears as null. Private reference keys never leave the checker.

Always show `evidenceQuality` beside `status` and keep `basis` with `knownAmount` in paise. `complete` describes coverage only. `indicative_only` means no component has approved proof, including when all prices are missing. `nothing_priced` still means the amount is unknown. The internal arithmetic also distinguishes `verified_only` from `mixed` when preclassified amounts are supplied. The known amount includes each priced component once. `verifiedTotalPaise`, `indicativeTotalPaise` and `estimatedRangePaise` are separate groups. The range contains only the estimates. Do not add the groups to the known amount. Empty groups are null. A costless walk is outside fare accounting. Represent a missing non-walk fare with a missing component. A missing component value contributes a leg ID to `unpricedLegIds`. A missing required component object is an invalid journey.

The recorded prices have no approved checkout proof. The complete indicative sum is 104,500 paise. With the onward price missing the status is `subtotal_with_unpriced` and 101,000 paise remain known. With no priced components the status is `nothing_priced` and the amount is missing. All outputs are local and do not grant permission to send data to a provider.

## Screen fixed candidates

Use `screenCandidates(candidates, policy?)` on local, already calculated options. It returns a frozen core `Result` in the supplied candidate order. No search or command runs here. [Decision 0018](../../docs/decisions/0018-feasibility-score.md) documents the accepted scoring policy.

- Each candidate supplies a distinct public `id` (lowercase ASCII slug, at most 64 characters), a core `journey` and its ordered Task 9 `transfers`. Use `journey: null` with an empty transfer list for an empty subject. A trusted baseline still exposes omitted locks. An empty candidate list returns an empty list.
- Pass the matching core plan result as `view` for the recorded two-source comparison and for every what-if. A scenario’s selected service and gate come from that result. Keep its arrival edit separate from evidence. Without a view the checker uses the journey’s individual readings. Optional `readings` groups keyed by transfer ID replace comparable arrival or departure readings. An explicit empty array means no evidence. Optional `fares` carry the matching D42 records.
- Supply the trusted committed journey as `lockBaseline` whenever commitments exist. The caller owns that choice. `conditions` and `rules` use the preceding API. Screening defaults to the accepted assumed table with no conditions. Supply service instants for `terminalCutoff` and `deadline`, integer paise for `budgetCapPaise`, and nonnegative whole counts for `maxChanges` and `maxSingleWalkSeconds`.
- These inputs are local core and checker values. Do not pass untrusted wire objects. Invalid pairings, IDs or limits can return `invalid_screening_input`. Closed vocabularies are exported as `constraintNames`, `feasibilityReasons` and `feasibilityVerdicts`.

The default `required` set is `transfers_feasible`, `locks_preserved`, `time_evidence` and `terminal_cutoff`. Explicitly omitting a required evidence check makes it advisory. Hard rules remain mandatory. Each result has a stable ID made from the constraint name and the indicated suffix.

| Constraint | ID suffix | Severity | When run |
| --- | --- | --- | --- |
| transfers_feasible | /from>to | hard | Every boarded change |
| locks_preserved | /leg, empty for no locks | hard | Each prior or current lock, otherwise one trivial pass per journey |
| time_evidence | /from>to | required | Each transfer’s arrival and departure together |
| terminal_cutoff | /leg | required | Each intercity boarding, including a missing cutoff |
| deadline | /leg | hard | Supplied deadline |
| budget_cap | none | hard | Supplied cap |
| max_changes | none | hard | Supplied change limit |
| max_single_walk | none | hard | Supplied walk limit |

Results include counts, checks in ID order, failed mandatory IDs in `blocking` and unresolved unknown mandatory IDs in `missingEvidence`. Read the status, reason, affected leg IDs and facts together. `no_checks` scores zero. Otherwise take the integer floor of 100 × passed / run and apply the first matching assumed ceiling. A hard failure caps at 25, required issues at 60 and advisories at 90. High starts at 80, assumed. Only an advisory-free pass can reach 100. Check the verdict before displaying any score. The score never ranks journeys.

### Acknowledge a required unknown

Only after a traveller explicitly accepts a gap, attach `acknowledgements: [{ journeyId: journey.id, checkId: 'terminal_cutoff/leg:intercity' }]` to that candidate for this call. The check remains unknown with its facts and reason `acknowledged_unknown`. Its ID moves from `missingEvidence` to `acknowledgedUnknowns`. The recorded result becomes `admissible_with_advisories` at 83 instead of `needs_evidence` at 60. Always display the unknown. No other check or journey inherits acceptance.

An invalid request rejects the batch. Errors use the `acknowledgement_` prefix with `wrong_journey`, `check_not_run`, `duplicate`, `not_unknown` or `not_required`. Hard constraints, including an unknown budget, cannot be waived.

## Independent delay simulation

Call `simulateDelays(journey, sample, { fragilityThresholdSeconds: defaultFragility.seconds })` with the recorded journey and parsed sample. The threshold is required. The exported value is [assumed under proposed decision 0019](../../docs/decisions/0019-independent-delays.md). Optional inputs are `edit`, `offsets`, `conditions` and `rules`. Each delay starts at the original inbound arrival. Supplied conditions use `assumedTransferRules` unless a table is passed explicitly. The default offsets are 1, 300, 900 and 1800 seconds. Custom offsets retain caller order and must be distinct, positive safe integers.

Read the frozen rows in journey order. Each transfer has an `original` series and an `adjusted` series when conditions are supplied. The second uses the Task 11 allowance once against the same planned departure. Slack and exact break seconds are decimal strings. The smallest tested breaking offset is a number or null. Feasible slack at or below the threshold is fragile. Negative slack is already broken. Missing departure keeps null slack. Both latter cases start broken at zero seconds.

- `delayKinds` distinguishes `holds` and `breaks`. Remaining slack refers to the planned departure even when a replacement exists.
- `continuationCodes` distinguishes `not_needed`, `found` and `missing_continuation`. A held transfer leaves the baseline gate unchanged when known. A missed metro connection has no alternative intercity bus in this sample.
- On an onward miss, the first calendar-eligible departure after or at readiness supplies the replacement route, one-based sample row and scheduled departure. Estimated gate time includes the final walk. Gate delay compares with the original selected plan. If no retained departure qualifies, both gate fields stay null. Service beyond the sample is unknown.

For 04:37 the original slack is 180 seconds. A 181-second delay misses the bus. The first default offset that misses it is 300 seconds. With carried luggage, rain, late night and pace 11/10, adjusted slack is −162 seconds before any delay. The two series keep these outcomes separate.

Invalid inputs return `invalid_threshold`, `offset_not_integer`, `offset_not_positive`, `duplicate_offset` or the underlying condition, transfer or plan error.

## Boundaries and verification

Production source uses its own modules and the public `@doorfare/core` entry only. Core stays self-contained. No package may import an app. The [test scanner](../../tools/boundaries.mts) resolves TypeScript imports against each workspace configuration and checks real owners against the [layout](../../docs/blueprint/02-layout.md). Node, the root TypeScript compiler and repository test helpers are available to tests only.

From the repository root in PowerShell with the locked development tools installed, run the following commands.

```powershell
npm.cmd --offline test
npm.cmd --offline run coverage
```

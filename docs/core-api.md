# DoorFare core API

Import from [index.ts](../packages/core/src/index.ts). Validate untrusted inputs first. A `Result<T,E>` is either `{ok:true,value:T}` or `{ok:false,error:E}`. Preserve the previous valid value on failure. Parsed objects and arrays are frozen. The JSON forms below require exactly the named fields. Serialize source values and recompute readings, alignments, comparisons and ages. [0003](decisions/0003-core-value-types.md) explains the choices.

## Time

- `parseDay` accepts Gregorian `YYYY-MM-DD` from year 0001 through 9999. `daysBetween(from,to)` returns signed days. `shiftDay` validates an integer displacement and returns a `Day` result.
- `seconds` takes a non-negative safe integer. `parseSeconds` reads the canonical decimal JSON string for opaque `Seconds`, such as `"103020"`. `parseElapsed` accepts H:MM:SS or HH:MM with unlimited additional hour digits. `formatElapsed` includes seconds. `roundWalk` ceilings once within (0, `MAX_WALK_SECONDS`] where the limit is 86,400.
- `parseService` reads a `ServiceInstant` like `{"day":"2026-12-16","seconds":"103020"}`. `parseEdit(day,text)` validates the day and HH:MM or HH:MM:SS before 24:00. `align` returns the earlier day and exact left and right counts. `compareInstants` returns −1, 0 or 1. `addSeconds` retains the native day. `subtractSeconds` rejects underflow. `canTransfer(arrival,allowance,departure)` includes equality and takes the whole allowance once.
- `renderService` gives local day, hour, minute, second, dayOffset and label. `parseObservation` reads a separate UTC `Observation` like `{"epochSeconds":0}`. `renderObservation` applies +05:30 once and returns the four local fields. Rendering can fail independently of ordering.

**TimeError** — `day_format day_range invalid_day day_shift service_shape edit_format hour_range observation_shape epoch_integer seconds_type seconds_finite seconds_negative seconds_fraction seconds_unsafe seconds_format underflow elapsed_format minute_range second_range walk_type walk_finite walk_positive walk_limit`.

## Money

- `parsePaise` and `addPaise` validate whole non-negative safe integer `Paise` and check overflow. `parseAmount` reads `{"kind":"exact","paise":0}`, `{"kind":"estimated","low":1,"high":2}` or `{"kind":"missing"}`. Bounds are inclusive. `formatAmount` is display-only and shows unknown for missing.
- `parseComponent` takes `{name,basis,source,amount}`. Names use 1–48 ASCII letters, digits, internal spaces, hyphens or underscores, starting with a letter. `sumComponents` validates the array. `parseTotal` reads the `Total` wire form `{components:[…]}`. Derived fields include kind (missing, subtotal or complete), amount, basis, missing names and contributors. Estimated outranks indicative-mixed, then the sole observed or published group. All totals are indicative.
- `strictlyCheaper(a,b)` succeeds with true only for complete fares with upper A below lower B. Incomplete inputs give errors. Overlap or equality gives a successful false.

**MoneyError** — shared source codes plus `paise_type paise_finite paise_negative paise_fraction paise_unsafe paise_overflow amount_shape amount_kind inverted_range amount_basis component_shape component_name components_type total_shape missing_total subtotal`.

## Evidence

- `describeBasis` explains each `Basis` (scheduled, published, observed, estimated, missing). `parseEvidence` accepts `{basis,source,observedAt}` with an Observation or null. Use reviewed `sample:` or `policy:` keys with a 1–64 character lowercase ASCII slug starting with a letter, allowing digits, underscore and hyphen. `scenario:edit` requires estimated and null.
- `ageAt(record,evaluation)` returns Seconds or null for absent or future observations or a null evaluation. `combineAges(records,evaluation)` keeps each source and age. Oldest is known only for a nonempty, fully dated group without future observations.
- `parseLabelled(input,decode)` reads `{value,evidence}` into `Labelled<T>` using `parseService`, `parseSeconds` or `parseAmount`. `describeLabel(labelled,evaluation)` returns basis, source, age and description.

**EvidenceError** — shared source codes `basis source_ref scenario_basis` plus `evidence_shape observation_shape epoch_integer scenario_time label_shape label_basis`. Label decoding also passes through the value parser’s error.

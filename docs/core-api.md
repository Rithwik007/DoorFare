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

## Keys and services

- `parseJourneyId`, `parseLegId`, `parseRequestId` and `parsePlaceKey` produce distinct opaque `JourneyId`, `LegId`, `RequestId` and `PlaceKey` values. Use `journey:`, `leg:`, `request:`, `place:` and the D17 slug grammar. Pinned places also accept `sample:`. Identity fields and sellers take their field name as prefix. Non-transit providers use `label:`. Use only reviewed aliases.
- `parseVerified` reads `{kind:"verified",operator,day,route,direction,trip,stops,board,alight}` into `Verified`. Select zero-based ordered indices in the complete stop array. `parseIncomplete` reads `{kind:"incomplete",reference,absent}` into `Incomplete`. Use a pinned sample key and nonempty distinct absent field names. `identityKey` validates either `Identity` variant. `verifiedKey` accepts verified identities only. Both return a canonical string result.

**IdError** — `id_type id_empty id_namespace id_length id_characters`. **IdentityError** also includes calendar errors, `missing_operator missing_day missing_route missing_direction missing_trip missing_stops missing_board missing_alight verified_shape incomplete_identity incomplete_shape absent_fields stop_sequence board_position alight_position stop_order`.

## Legs, locks and journeys

- `parseReservation` reads `{state,source,observedAt}` with a policy or sample alias and an Observation or null. `defaults` contains independent Plan, Progress, Tracking and Reservation defaults. A `ReservationState` can name a deferred operation, but a leg cannot store provider verification.
- `parseLeg` takes `{id,mode,provider,seller?,from,to,departure,arrival,identity,cost,lock,reservation,progress,tracking}`. Seller may be null. Each known time is a labelled ServiceInstant. Use null for unknown. Metro, local bus and intercity bus require an identity. Walk and personal lift require null identity. Only a walk permits null cost. Other costs are Components. Use `journeyTotal` on a checked Journey for a fresh D08 result.
- A declared or imported booking requires a matching `Lock` with `{identity,departure,provider,from,to}`. Use the full verified identity or just the pinned reference string and an unlabelled native ServiceInstant for departure. Other records require null lock. `parseJourney` reads `{id,revision,plan,legs}`. Revisions start at 1. Validate continuity and known times. No derived total is accepted. Parsed records are detached from the session.

**ReservationError, LockError, LegError and JourneyError** propagate relevant nested errors and add `reservation_shape reservation_state provider_verification_deferred lock_required lock_shape lock_mismatch lock_state lock_source lock_transit lock_departure already_locked leg_shape mode progress_state tracking_state cost_required leg_order identity_required identity_forbidden identity_operator identity_day identity_endpoints scenario_time_forbidden scenario_cost_forbidden journey_shape journey_revision journey_legs plan_state duplicate_leg disconnected journey_order`.

## Serial commands

Start with `newSession()`. `applyCommand(session,input)` returns a Result containing `{session,response}` for every command on a genuine Session. **Keep the returned session even on rejection.** Commands use JSON wire values. Include `journeyId, requestId, expectedRevision, op` and exactly the operation fields below.

| op | Additional fields | Effect |
|---|---|---|
| create | legs | Absent journey, expected revision 0, fresh legs only. |
| replaceLeg | legId, replacement | Keep target ID and reservation. Reject a locked target. |
| lockLeg | legId, reservation | Explicit user_says_booked or ticket_imported with a source and nullable observation. |

`Response` contains outcome, reason, replay, resultRevision, currentRevision and currentJourney. Success uses `applied` for both outcome and reason. Rejected outcomes carry a typed reason. Unidentifiable revisions and absent journeys use null. A known absent journey has revision 0. A retry returns the original result revision separately from the current one.

`preview(session,{journeyId,legId,replacement})` returns baseRevision, proposed and difference (legId, lockedAffected, before/after totals and both labelled time pairs). A locked target fails with its ID and `lockedAffected: true`. Accept with a fresh replaceLeg request at the base revision. See [0005](decisions/0005-journey-contracts.md).

**CommandError** propagates nested validation codes and adds `command_shape operation expected_revision request_id_conflict revision_conflict fresh_leg_required leg_not_found replacement_id locked_leg invalid_session preview_shape`. A forged session fails at the outer Result boundary.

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

## Private schedule calculation

[Decision 0006](decisions/0006-first-journey-calculation.md) defines the evidence boundary. Use the parsed contents of [sample v1](../sample/doorfare-sample.json). These functions return frozen Results. Only the Node derivation tool reads the two research files. The core reads no files.

- `parseSample(input)` accepts the v1 wire object and returns a branded `Sample` with 42 `Onward` rows. Original-day intercity seconds are decimal strings on the wire. Metro and onward strings use HH:MM:SS. Walk durations retain fractions until scheduling. The decoded sample is distinct from its wire form. The byte and SHA-256 checks run offline in the tool and tests.
- `weekday(day)` returns a Monday-through-Sunday `Weekday` after Gregorian validation. `checkCalendar(day, mask)` returns true only for the retained Thursday when both interpretations authorise that weekday.
- `firstMile(sample, start?)` accepts a local start time on 16 December, default 16:00. It reports feeder leave-by, walks, entry, scheduled metro times, the estimated MGBS moment, spare seconds or null, zero-slack and missed-feeder flags. The terminal time describes that feeder even if a supplied start misses it.
- `resolveArrival(sample, scenario?, sources?)` takes null or a 17 December edit and a record selector (`both` by default, `listing`, `timetable` or `none`). The original records, source difference, planning time and mode stay separate. A new null edit resets the comparison. An error leaves the caller’s prior result intact.
- `assessConnection(sample, arrival, mask, departure, stop)` accepts three **wire** ServiceInstants. An `Assessment` gives `eligible`, `invalid`, `calendar_unverified` or `too_early` with a labelled deficit. A structurally invalid sample fails before search.
- `rankPaths(input)` accepts an array of feasible path projections. Each has a unique sample alias, connected `legs` of `{day,reference,from,to}`, zero-based onward `tripIndex`, non-negative `changes`, wire `departure`, nullable wire `gate` and `leaveBy`, and fare `components`. It returns aliases for earliest departure, primary, backup, substantive ties and evidence conflicts. The planner supplies changes and leg references. The ranker recomputes totals.
- `plan(sample, scenario?, sources?)` returns `recommended`, `no_feasible` or `unresolved_arrival`. Read `arrival`, `first`, `ready`, `earliest`, `primary`, `backup`, `ranking`, `blocking`, `rejections`, `outcome`, `backupOutcome`, `label` and `unverified`. A `Candidate` includes the incomplete identity, times, one change, fare and complete-route total. Missing choices are null. Each `Reading` includes value, evidence and null age. Supply an explicit evaluation to `ageAt` when appropriate.
- `assembleSample(sample, journeyId, requestId)` recomputes the recorded default and submits seven legs through create in a fresh session. It returns the session, journey, recomputed total and ordered fare records with observations and ages, plus the scope label and gaps. A hypothetical selection cannot be submitted. Existing command validation errors propagate.

**SampleError** includes `sample_shape sample_version sample_provenance sample_alias sample_places sample_day sample_walk sample_metro sample_intercity sample_observation sample_row sample_time sample_fare sample_identity`. Calculation failures include `invalid_sample invalid_arrival arrival_sources calendar_unverified invalid_path missed_feeder missed_intercity transfer_walk_exceeds_allowance no_recorded_path` and relevant time, money and command codes. A time after the last retained option is a valid comparison with no recommendation.

## Shared replay explanations

[Decision 0007](decisions/0007-replay-and-explanations.md) covers wording and command behaviour. Use these pure functions from both the replay and the future page.

- `replayView(sample, edit = null)` returns a Result containing a frozen `ReplayView` or the planner’s error. Read the two structured rows, selected case, status, comparison, label, unknowns, journey lines, fare lines and indicative paise or null. The first row is the default. The second uses the listing time unless the caller supplies an edit.
- `renderReplay(view)` renders the table and the selected journey with LF line endings. The command separately reports the required test count. The public JSON adds `checksPassed` to the same view.
- `PlanResult` is the successful value of `plan`. `explainSources(result)`, `explainConnection(sample,result)`, `explainBackup(result)` and `comparePlans(base,next)` expose the sentences individually. Use the same sample for all inputs. A missing comparison or inapplicable backup gives null.
- `durationText(seconds)` speaks whole minutes and seconds. `sourceName(key)` returns a human label or null. `fareEquation(total)` uses the Money display and subtotal rules. `arrivalError(code)` explains a rejected arrival edit. Keep the prior successful value when an edit fails.

### Structured explanations

`explainPlan(sample, result, baseline?)` takes successful planner values for the same sample. It returns `sources`, `connection`, `backup`, `comparison` and `fare`. A missing baseline or either missing recommendation gives a null comparison. Without a primary, backup and fare are null. With a primary and no alternative, the backup carries `no_backup`. Use `explainArrivalError(code)` for a rejected edit.

Each non-null `Explanation` has `code` (a closed `ReasonCode`), `facts` and `text`. Use `renderExplanation({code, facts})` with typed core values to reproduce the sentence. A connection includes the arrival, allowance, readiness, earliest and selected trips, and latest missed trip where present. Read `primary.slack` and `missed.shortBy.value` as separate `Seconds`. Zero slack qualifies. The comparison gives the absolute gate difference in seconds and which arrival is earlier at the gate.

| Subject | Reason codes |
|---|---|
| Arrival evidence | `source_disagreement_later_wins`, `scenario_arrival`, `single_source`, `arrival_unavailable` |
| Connection | `earliest_feasible_chosen`, `bus_too_early`, `later_departure_chosen`, `no_feasible_option`, `connection_unknown` |
| Other | `gate_comparison`, `backup_available`, `no_backup`, `fare_summary`, `invalid_arrival` |

These private records serialize to JSON with decimal seconds and pinned trip references. JSON decoding alone does not restore typed time values. Only `replayView` supplies the public command output.

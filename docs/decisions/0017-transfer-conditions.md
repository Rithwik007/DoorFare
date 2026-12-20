# 0017 · Supplied transfer conditions and walking pace

**Status** · Proposed for Rithwik’s review. The checker can exercise this table offline when a caller selects it. No numbers have been approved for traveller recommendations.

## What should a supplied condition change?

[R27 and R36](../01-Requirements.md) require the traveller to supply the conditions. The [version 1 table](../../packages/reality-checker/src/rules.ts) contains placeholders for testing. Every number below is **assumed**. We have no measurements for these effects. The modest increments let us exercise lost connections while bounding the effect of several simultaneous inputs. Revisit them with evidence and bounded traveller preferences. This checker reads neither preferences nor the clock.

| Rule ID | Supplied value | Walk duration factor | Extra buffer in seconds | Basis of rule |
| --- | --- | ---: | ---: | --- |
| luggage_none | none | 1/1 | 0 | assumed |
| luggage_carried | carried | 11/10 | 30 | assumed |
| weather_dry | dry | 1/1 | 0 | assumed |
| weather_rain | rain | 6/5 | 30 | assumed |
| weather_heat | heat | 11/10 | 15 | assumed |
| late_night_off | false | 1/1 | 0 | assumed |
| late_night_on | true | 1/1 | 60 | assumed |
| pace | caller’s duration ratio | 1/1 default, 1/1 to 3/2 inclusive | 0 | assumed |

- **Assumed walk bounds** · Each factor and the combined product have range 1/1 to 3/2. A larger ratio takes longer. An absent pace has no observation and adds no entry. A supplied 1/1 appears as a neutral change.
- **Assumed buffer bounds** · Each addition and the sum have range 0 to 120 whole seconds. This cap applies only to extra time. The original buffer survives in full.
- **Policy** · Reject an invalid individual input. Only the combined effects saturate. A faster pace, discount or negative increment requires a separate decision. A supplied table may change the bounds and entries. Use a distinct version for a changed table.

## How should several conditions combine?

Keep the Task 9 record. Subtract the original walk once from the original allowance to isolate the buffer. Multiply the original walk by the capped product of exact ratios, round upward to a whole second and add back the original buffer plus the capped extra seconds. The original walk is already in whole seconds. Core rounds 16.5 to 17 and 171.5 to 172. The checker takes the exact integer ceiling before passing the result through core’s walk limit, so even a fraction too small for floating-point representation rounds up.

Attribute each change by recomputing the allowance on successive prefixes in luggage, weather, late-night, pace order. Each delta is the difference from the preceding prefix. No rounded intermediate walk feeds another factor. This makes the attribution reproducible under caps and rounding. The changes sum exactly to the final delta.

For the recorded onward change, 900 − 489 = 411 seconds of base buffer. With luggage carried, rain, late-night enabled and pace 11/10, the product is 726/500. The adjusted walk is 711 seconds and the extras total 120. The allowance becomes 1,242 seconds. The four changes add 79, 138, 60 and 65 seconds respectively. The 04:37 connection goes from 180 seconds spare to 162 seconds short. The output is an estimate based on the assumed table. No bus is reselected.

## How should missing and rejected inputs appear?

Keep the original values for the whole transfer on any issue. Identify each known rule, mark the offending entries and give every entry zero applied delta. Report the first issue in the fixed order above, with unknown kinds last and ties ordered by the normalised record. An unknown rule has no identifier or assumption to cite. Drop raw unrecognised text. A missing selected departure keeps null slack. A positive timing margin cannot establish the unknown terminal reporting cutoff.

Only core supplies aligned service-time arithmetic and feasibility. Equality qualifies. The [checker tests](../../packages/reality-checker/test/conditions.test.ts) exercise the five recorded scenarios, exact boundaries, caps, order and the six reasons. Tool integration, delay simulations, scoring and memory remain separate work.

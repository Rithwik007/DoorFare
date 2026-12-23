# 0015 · On-device tracking boundary

**Status** — Accepted by Rithwik on 23 December 2026 ("Yes, build it"), as recommended below; implemented by [0032](0032-on-device-gps.md). Proposed on 20 December 2026. P1 records that decision. Only the Milestone 5 tracking work is gated. Task 9 and all of Milestone 2 can proceed with supplied inputs. Decision 0014 remains reserved for Task 19.

## Context

R37 needs stop positions to relate a device fix to a journey. [0009](0009-coordinate-boundary.md) excludes coordinates from new tracked content and tool output. It leaves one existing private evidence gap pending an approved migration. This proposal neither changes that evidence nor authorises its use for matching. R35 and R36 must work without location.

## Options

| Approach | Consequence |
|---|---|
| Manual progress only | No sensor or stop file required. The traveller reports each change. Keep this option available in every mode. |
| Match on the device using an ignored local file | Supports optional automatic progress while limiting exposure. Requires local stop data, quality checks and a clear fallback. Recommended. |
| Match on a server | Requires transmitting positions and depends on connectivity. Reject under R37. |

## Recommended boundary

1. Keep an authorised stop file outside version control, ignored and local to the device. Its header would identify the source, version and applicable service data. Each row would associate a stop key and sequence position with its location and accuracy metadata. Reject mismatched versions and ambiguous rows. No file or values are supplied by this decision.
2. Start only after explicit consent during an active journey in a visible page. Show the active state and a stop control. Limit sampling to what the current leg needs to conserve battery. Pause when hidden and stop on denial, revocation or trip end. Discard raw fixes from memory. No tracking promise while closed or locked. Background use would require native support and separate review.
3. Match inside the device component only. Emit at most the leg identifier, seconds behind plan, bounded walk duration multiplier and age. Never send raw fixes or stop positions to tools, logs, storage, telemetry or models. Manual “I am here” works without consent, a file or a signal. A match cannot establish boarding.
4. Indoor and underground fixes may be absent or inaccurate. Reject stale, ambiguous and low-quality matches. Smooth noisy pace estimates over a minimum number of consistent walking samples before changing a calculation. P1 must set and test freshness, accuracy, smoothing and sample requirements. Task 11 owns multiplier bounds and default. With insufficient evidence leave observed pace unknown and offer manual input.
5. Test simulated traces before connecting a sensor. Replay dropout, repeated stops and parallel routes. Test denial and revocation, visibility changes and manual operation. Automatic threshold crossings may request a preview. Only the traveller can approve a change. Respect every lock.

## Verification required at P1

Require a test that fails on coordinate keys or values in tracked files or nested tool output, including encoded and quoted forms. Report only file and field locations. Exercise rejection using ephemeral inputs. The existing 0009 evidence gap prevents a clean repository-wide result until its separately approved migration. Keep that failure explicit and the private repository unpublished. Never hide the gap with an exception or copy coordinates into a fixture. Verify that the approved local file stays ignored and that no raw fix reaches any downstream consumer.

# 0009 · Coordinate boundary

**Status** — Accepted by Rithwik on 20 December 2026.

**Context.** The [private retention rule in 0001](0001-technology-stack.md) and [D02](0002-domain-rules.md) permit the tracked research record to contain coordinates. `research/prior-journey.json` is still tracked. [D32](0006-first-journey-calculation.md) ties sample regeneration to its original bytes. The derived sample omits the coordinates.

**Options.** Keep that exception indefinitely, change the pinned evidence immediately, or adopt a coordinate-free target with a controlled migration. Editing the pinned file alone would invalidate provenance.

**Decision.** Choose the migration. This supersedes the retention target in 0001 and D02. Require no coordinates in new tracked content or any tool output. The existing private evidence remains an explicit compliance gap. Keep it untouched until a separate task approves private archival, a sanitised input, new provenance and regeneration checks. Review history and distribution separately before claiming the repository is clear. Keep publication blocked.

**Consequences.** Milestone 2 uses only time, transfer, lock, fare and evidence checks, including core walk durations. Defer distance and venue hours. A future authorised local interface could read an optional ignored private coordinate file and return only permitted derived results. Hours still need independent evidence. Missing data stays unknown.

**Tracked compliance gap.** Keep the repository private and the existing evidence untouched. A separate approved migration is required before claiming repository-wide compliance. Time-only work may proceed.

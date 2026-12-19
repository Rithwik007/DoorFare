# 0011 · Experiential memory

**Status** — Proposed. Takes effect only after Rithwik approves.

**Context.** A traveller may prefer a longer buffer. A remembered preference must never change the service, allowance, committed fare or lock. [R32](../01-Requirements.md) gives exact records priority.

**Options.** Skip recall, use three small local operations, or introduce an external memory system. Start with the local operations in separate records in the [hard-state store](../blueprint/04-storage.md).

**Recommendation.** Retain a permitted key, bounded value and unit with source, time and confidence. Recall only permitted current entries for that owner and purpose. Reflect by proposing a preference for review, without writing a trip. Begin with ordered choices of standard or extra buffer and standard or slower walking preference. These categories bound preference ordering only. Reject unrecognised values. Numeric ranges and real walking adjustments need separate evidence. Use preferences only among feasible choices tied under D10, preserving the original ranking and substantive tie. Explicit user choices take precedence. Revocation or deletion removes the influence.

**External option checked 2026-12-19.** [Hindsight](https://hindsight.ai/oss/) is an agent memory system that ingests experience into memory banks, retrieves relevant information and reasons over stored memories. Its documented retain, recall and reflect operations are accessible over HTTP or through clients. The [open-source repository licence](https://raw.githubusercontent.com/hindsightai/hindsight/main/LICENSE) is MIT. That licence does not grant permission to transmit trip data.

**Consequences and blockers.** A future adapter could translate the three operations, validate every result against our bounded keys and discard unsupported suggestions. It must pass disclosure, deletion and offline-failure checks first. Behavioural equivalence and a suitable deployment are unverified. No Hindsight version, service or installation is proposed. Separate approval is required. This decision gates preference learning only. Exact restoration can proceed independently.

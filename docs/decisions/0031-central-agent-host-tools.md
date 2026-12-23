# 0031 · The central agent gets the re-plan and memory tools

**Status** · Proposed — autonomous default, pending user review. 23 December 2026.

## Context

The tool catalogue in [the blueprint](../blueprint/03-tools-and-orchestrator.md) lists twelve tools for the orchestrating agent. Eight were reachable from the conversation loop. Four were declared but answered `not_available_yet`: `replanUnlocked`, `acceptReplan`, `readPreferences` and `writePreference`.

Their logic was built in decisions [0014](0014-atomic-replacement-and-activation.md) and [0028](0028-memory-port-and-preferences.md), but only behind page buttons. A traveller typing "my bus is 20 minutes late" or "remember I walk slowly" was not served by the agent.

## Decision

The four run as **host tools**. The conversation host executes them, not `callTool`, because they need host state: the saved trip's recovery options and the traveller's memory. `callTool` now answers `host_only` for them.

| Tool | What the host does | Guard |
|---|---|---|
| `replanUnlocked {delayMinutes}` | Runs the 0014 recovery preview. The turn returns the ranked options, each with its own one-use approval. It writes nothing. | The minutes must appear in the traveller's message. A model's own number stops the turn with `delay_not_in_message`. |
| `acceptReplan {option}` | Presents one offered option for confirmation. It never applies it: only the traveller's "Switch to this bus" tap does, through the same recheck as the panel. | With nothing on offer the turn stops with `tool_error:no_recovery_on_offer`. |
| `readPreferences` | Answers from the memory labels the host read before the turn, or says "No memory used". | Labels only, no numbers. |
| `writePreference {key, value}` | Proposes one closed label. The page asks "Remember this preference?". Storing it needs the traveller's tap and memory consent. | The label must match words in the message: a proposal of "extra buffers" for "I walk slowly" stops with `preference_not_stated`. |

**How the four are used.**
- **Rule interpreter.** It picks these tools from keywords: "N min late" plus "late", "delay" or "running"; "option 2" or "second option"; "remember", "prefer" or "always"; "what do you remember".
- **Model instructions.** The instructions list the four proposal shapes.
- **Replies.** Every reply from a host tool is a fixed sentence filled with core and checker strings. The golden rule holds: no model text carries a number.
- **Outbound snapshot.** The recorded outbound payload (`test/recorded-payload.json`) gains the four tool names and descriptions. That is the only change to what a provider can see.

## Coverage of the planned modules (decision 0008)

| Module | Where it lives | State |
|---|---|---|
| Multimodal routing core | core planner for the recorded night; `packages/timetable` route search over the metro, TGSRTC and BMTC feeds | Built |
| Commitment lock and replanner | core locks, `replaceLegs`, `activate`; checker `proposeRecovery` | Built |
| Multi-source truth arbiter | core `resolveArrival`; checker time evidence (conservative later time) | Built for the corridor |
| Honest fare ledger | core paise arithmetic; checker `fareLedger`; door-to-door subtotal | Built; fares indicative only |
| Transfer-cliff simulator | checker `simulateDelays` | Built |
| Friction modeller | checker conditions (luggage, rain, night, pace) | Built on assumed numbers |
| Reality checker | checker screening and score | Built |
| Orchestrator (central agent) | conversation loop with 8 tools and 4 host tools; local rules or an optional model; intent-only door copilot | Built; no real-model trial run yet |
| Two-tier memory | hard state: SQLite command log (0029); soft state: MemoryPort with local store or Hindsight (0028) | Built; Hindsight not yet run against a real server |
| Disruption sentinel | manual progress, automatic re-plan preview (0030) | Built on manual reports; GPS waits for 0015 |

## Not done, and why

- **Hindsight against a real server.** It needs Python 3.11+, the pinned `hindsight-api` 1.3.3 (several GB including PyTorch) and an LLM for its own fact extraction: local Ollama or a cloud key. None is installed. The adapter is tested against a fake.
- **Real-model trial (16b).** It needs Ollama and a model download, or a cloud key.
- **GPS (P1/P4).** It needs Rithwik's decision on 0015.

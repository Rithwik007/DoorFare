# 0028 · Memory port, closed preferences and walking pace

**Status** · Proposed — autonomous default, pending user review. 23 December 2026. Implements Task 21 under [0011](0011-experiential-memory.md); 0011 stays in force.

## Context

0011 chose Hindsight behind a `MemoryPort` and limited memory to two preference categories, `transfer_buffer` (standard or extra) and `walking_speed` (standard or slower). The planner had no walking pace option, and the pinned Hindsight 1.3.3 package needs Python ≥ 3.11, PyTorch, transformers, sentence-transformers and an LLM for its own retain extraction. This machine has no Ollama, and a free Render instance (512 MB) cannot host that stack. The deployed site therefore runs without Hindsight in any case.

## Options

1. Wait for a local Hindsight trial before building memory. This blocks the feature on a multi-GB install and a model choice.
2. Build the port with a local store first and a Hindsight adapter that turns on by configuration. This is the order the roadmap and 0011 give: fallback first, then the primary adapter.

## Decision

Option 2.

1. **Port.** `packages/agent-orchestrator/src/memory.ts` defines `MemoryPort` (`retain`, `recall`, `deleteBank`) and `createMemory` over it plus a local owner registry. `reflect` is not used: no generated text is shown or used, so it would add only risk.
2. **What is sent.** Only fixed sentences chosen by code, such as "The traveller prefers an extra transfer buffer.", together with three metadata fields (`doorfare_bank`, `doorfare_key`, `doorfare_value`). No journey, stop, time, fare, ticket or typed text is ever sent. Because the input is a closed set of sentences, any model inside Hindsight only ever sees those sentences. This is the allowlist 0010/0011 require, enforced at the source.
3. **What is accepted.** A recall result counts only if its metadata has exactly those three keys, the bank matches this owner's alias, and the key/value pair is in the closed list. Two different values for one key cancel each other. Prose, times, numbers, foreign banks, extra fields and malformed payloads are ignored. Outage, refusal or no consent give **"No memory used"**.
4. **How a preference is used.** A recalled label only preselects an option the traveller sees and can change: the buffer preset or the walking pace. The planner then runs on that option exactly as if the traveller had picked it. Memory never edits a plan, a duration, a fare or a booked leg.
5. **Buffer presets** (assumed placeholders, owned by code in the form):
   - Standard is 30 min early at boarding and 10 min to get off.
   - Extra time is 45 min and 20 min.
6. **Walking pace.** "Slower" multiplies every timetable walking link by the exact ratio 4/3, rounded up to whole seconds. That is the same as a walking speed 25% below the 1.2 m/s assumed by 0024, and it is an assumed placeholder. Station entry and exit times are not scaled. `search` accepts `walkScale` as an integer ratio between 1 and 3 with a denominator of at most 12, and refuses anything else with `invalid_walk`.
7. **Owners and banks.** The server issues an opaque random owner id, which the browser keeps only after the traveller switches memory on. The server maps that id to a separate random bank alias. The registry holds the alias, the consent flag and the pending-deletion marker, and stays on the host, in `data/state/` (git-ignored, JSON files written atomically).
8. **Deletion.** "Forget me" works in four steps:
   1. Set the pending-deletion marker.
   2. Delete the bank.
   3. Recall to check that the bank is empty.
   4. Remove the mapping.

   While the marker is set, nothing is read or written.
9. **Configuration.** The adapter is chosen by environment variable:

   | Setting | Result |
   |---|---|
   | `HINDSIGHT_URL` set | Hindsight adapter. Loopback over HTTP, otherwise HTTPS only. Redirects are refused, and every call has an 8-second timeout. |
   | `HINDSIGHT_API_KEY` set | Sent as a bearer token. |
   | `HINDSIGHT_URL` unset | Local file store. |
   | `DOORFARE_MEMORY=off` | Memory switched off. |

   Nothing is logged.
10. **Unverified.** The Hindsight docs give request and response fields but not every HTTP path. The adapter uses:
    - `POST /v1/default/banks/{bank}/memories`
    - `POST /v1/default/banks/{bank}/memories/recall`
    - `DELETE /v1/default/banks/{bank}`

    These follow its documented bank scheme. Whether Hindsight's fact extraction keeps item metadata on every recalled fact is also documented but unverified. Both are checked in the manual trial in [docs/memory.md](../memory.md).

## Consequences

- Memory works locally and on a deployment through the local store, and tests cover the Hindsight adapter with a fake service. Tests never contact a memory service.
- No new dependency: the adapter is plain `fetch`.
- On the recorded Panjagutta → Muneshwara night, walking pace changes nothing, because that trip's walks are station entry and exit only. Pace matters on trips with walking links between stops.

## Blocks

Nothing. A real Hindsight trial needs Python 3.11+, the pinned package and a local model. That is a download for the owner to choose.

## Amendment, 23 December 2026

The manual trial ran against a real Hindsight 1.3.3 server on loopback, with Gemini as its model. The three HTTP paths were correct and metadata survived recall. A derived item without DoorFare metadata was ignored, and verified deletion worked. See [docs/memory.md](../memory.md).

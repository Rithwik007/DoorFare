# 0011 · Hindsight behind MemoryPort

**Status** — Accepted by Rithwik on 20 December 2026, with the Task 8B amendment. Task 21 owns implementation. No service is required by the replay.

## Decision and evidence

Use Hindsight as the primary experiential memory for permitted preferences and post-trip learning. Keep exact journeys, locks, commands and receipts outside it. The [current published release](https://github.com/hindsightai/hindsight/releases/tag/v1.3.3) returned by the [release index](https://github.com/hindsightai/hindsight/releases/latest) was **v1.3.3**. Pin that version. The [tagged licence](https://github.com/hindsightai/hindsight/blob/v1.3.3/LICENSE) is MIT. The [project overview](https://hindsight.ai/oss/) describes agent memory organised into banks. All sources in this decision were checked 2026-12-20. This is documentation evidence. The pinned Python distribution, setup and behaviour on our machine are unverified.

| Operation | What the documented API returns |
|---|---|
| [Retain](https://hindsight.ai/oss/developer/api/retain) | Synchronous success, bank ID and processed item count. An acknowledgement cannot establish a traveller fact. |
| [Recall](https://hindsight.ai/oss/developer/api/recall) | Ranked results with structured facts and text. Treat every result as untrusted. |
| [Reflect](https://hindsight.ai/oss/developer/api/reflect) | Generated text, optionally supporting facts or an abstention. A generated number cannot enter a calculation. |

The [configuration reference](https://hindsight.ai/oss/developer/configuration) documents LLM use for retain extraction and reflect generation. Operation-specific `HINDSIGHT_API_RETAIN_LLM_PROVIDER` and `HINDSIGHT_API_REFLECT_LLM_PROVIDER` inherit `HINDSIGHT_API_LLM_PROVIDER` unless overridden. Select local Ollama for development. The service also supports providers including OpenAI, Gemini and Groq. A hosted service's actual provider and downstream retention are unverified. DoorFare's chat setting does not configure these calls.

## Permission and bounded output

Define MemoryPort with retain, recall and reflect in the orchestrator's portable contract. The Node composition entry injects the primary adapter. Neither orchestration logic nor checker calls Hindsight directly. Keep permission, deletion status and the private owner-to-bank mapping in local storage. Use separate random bank aliases per owner. Never send identifying data in aliases.

- Accept only an exact typed key and value pair for `transfer_buffer` (standard or extra) or `walking_speed` (standard or slower). Require consent, matching owner and valid provenance. Ignore arbitrary prose, extra fields, unknown values and numeric overrides. If shown, label prose as memory and suppress ungrounded claims. Prefer the bounded label. Apply only after feasibility to order substantive ties under D10. Never change evidence, durations, costs, locked legs, hard rules or exact history. Test a fabricated time, hostile instruction, invalid unit, foreign bank, out-of-range value and attempted lock override against an unchanged plan.
- Apply [0010](0010-model-disclosure.md) before each service call and at every internal provider hop. Permit only reviewed preference categories with current consent. Isolate the service, disable direct external egress and route inference through a controlled gateway enforcing the same policy, including queued operations, embeddings and reranking. Keep processing local where enforceable. If a generated prompt cannot pass the allowlist, block it. Filtering the initial retain request cannot control the service's later prompts. If a hosted installation cannot enforce these gates, send **nothing** to it and use no memory.
- Switching memory off stops writes, reads and pending processing. On deletion revoke access, drain pending writes, delete the dedicated bank using [DELETE /v1/default/banks/{bank_id}](https://docs.hindsight.ai/api-reference/delete-bank/), verify absence, and remove local fallback copies and mapping. Keep a pending deletion marker until confirmed. Bank deletion covers the bank and entries. Provider logs and backup erasure need separate verification.
- Automated tests inject an empty in-memory port or explicit synthetic JSON fixtures and never probe a service. On outage, denial or rejected data return empty preferences and show **No memory used**. Never infer success from a cached suggestion. Deterministic calculation remains available.

## Windows development and deployment

The [Windows guide and prerequisites](https://hindsight.ai/oss/developer/installation#windows) document native x64 support, embedded PostgreSQL through pg0 for development and external PostgreSQL 14+ with a vector extension such as pgvector for production.

1. In Task 21, provision the approved local model and isolate a Python environment. Confirm availability of the pin before using `python -m pip install hindsight-api==1.3.3` there. Do not substitute an unreviewed version.
2. In PowerShell set `$env:HINDSIGHT_API_LLM_PROVIDER = 'ollama'`. Set the model to the approved Task 16b choice and the base URL to the controlled local gateway. Check operation overrides and keep embedding and reranking local.
3. Run `hindsight-api` with the embedded development database. Restrict access to loopback and verify the isolation and deletion tests on synthetic data before enabling memory. Without it, leave memory disabled and run the ordinary offline suite or open the demo directly.

Deploy a controlled hosted Hindsight with PostgreSQL when enforcement is proven. [0013](0013-hard-state-database.md) still starts hard state on SQLite. The repository interface may allow a later move to the same PostgreSQL deployment with separate access controls. No such move is approved.

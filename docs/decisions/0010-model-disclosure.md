# 0010 · Model providers and disclosure

**Status** — Proposed. Takes effect only after Rithwik approves.

**Context.** D53 explanation facts contain private references. [R33](../01-Requirements.md) requires provider approval and permission for each request. The current output scanner cannot grant either.

**Options.** A cloud-only loop would make local privacy and availability harder to demonstrate. Binding to a single local runtime would couple tests to a model. Prefer a common adapter with a scripted fake, optional local development and one separately gated cloud adapter.

**Recommendation.** Implement the [field policy](../blueprint/03-tools-and-orchestrator.md#grounding-and-disclosure) before any real adapter. Use only a fake in tests. For development propose Ollama **0.17.7** on loopback with pre-provisioned local weights, cloud features disabled, outbound access blocked and no automatic downloads or fallback. Verify the local configuration before sending data. The model weights, digest, licence and hardware fit are unverified and deferred. Never run this adapter in deterministic offline mode.

**Evidence checked 2026-12-19.** Ollama publishes the [runtime release](https://github.com/ollama/ollama/releases/tag/v0.17.7), [MIT licence](https://raw.githubusercontent.com/ollama/ollama/v0.17.7/LICENSE), [loopback default](https://raw.githubusercontent.com/ollama/ollama/v0.17.7/envconfig/config.go), [chat tool calls](https://docs.ollama.com/capabilities/tool-calling) and [local-only setting](https://docs.ollama.com/faq) `OLLAMA_NO_CLOUD=1`. These guides do not prove isolation on this machine. The pinned runtime and model combination remains untested.

**Cloud option, off by default.** A future adapter could translate approved actions to [OpenAI Responses function calls](https://developers.openai.com/api/docs/guides/function-calling) using the documented [gpt-4.1-mini-2025-04-14 snapshot](https://developers.openai.com/api/docs/models/gpt-4.1-mini) (both checked 2026-12-19). Recheck availability and terms before selection. Require a separate provider decision, explicit enablement and current traveller permission. Never forward raw conversation, tool output or private references.

**Consequences and blockers.** Approving this contract allows the fake and projection work. It grants no installation or data transfer. Denial, revocation or filter failure must leave local planning available. Real traffic waits for reviewed provider, model, permitted fields and passing isolation checks.

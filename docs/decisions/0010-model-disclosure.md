# 0010 · Local development and configurable model providers

**Status** — Accepted by Rithwik on 20 December 2026, with the Task 8B amendment. This approves the design. Implementation and the manual trial belong to Task 16b.

## Boundary

Use our own small provider interface in the Node API. One non-streaming HTTP adapter maps approved action schemas, filtered context and a remaining budget to Chat Completions. It returns validated tool names, argument handles, a clarification or reply outline, or a typed failure. Allow one proposal at a time. Reject malformed arguments and unsupported capabilities. Only the host can run tools. R22–R24 grounding checks every reply, including local ones. Never call an endpoint from the browser, checker or core.

Local development uses pre-provisioned Ollama on loopback with [cloud features disabled](https://docs.ollama.com/faq) (checked 2026-12-20) and outbound access restricted. A web deployment need not host a local inference process. Configure a hosted endpoint instead. No model SDK or Vercel AI SDK is approved. The required subset is small and our validation, consent, grounding and fallback rules must remain independent of any SDK.

## Compatibility evidence

Provider documentation checked 2026-12-20. These are documented capabilities. No provider was contacted for inference. Model-specific support, argument shapes, multi-turn behaviour and the actual local installation remain unverified until a permitted trial.

| Provider | Documented contract |
|---|---|
| [Ollama](https://docs.ollama.com/api/openai-compatibility) | OpenAI-compatible chat endpoint with tools and tool choice. Use a tool-capable local model. |
| [Google Gemini](https://ai.google.dev/gemini-api/docs/openai#function-calling) | The OpenAI compatibility guide demonstrates function calling under the Gemini OpenAI base URL. |
| [Groq compatibility](https://console.groq.com/docs/openai) and [local tool calling](https://console.groq.com/docs/tool-use/local-tool-calling) | Compatible chat API and application-executed tools on supported models. Test the selected model and avoid provider-specific tool options. |
| [OpenAI](https://developers.openai.com/api/docs/guides/function-calling) | Native Chat Completions supports function tools and tool-call results on compatible models. Exclude Responses-only models from this adapter. |

## Configuration and enforcement

- The Node process reads `LLM_PROVIDER` and `LLM_API_KEY` only from its environment. An unset provider disables model calls. `ollama` selects local use. Only an explicit `gemini`, `groq` or `openai` selection with credentials enables a deployed cloud client. Reject unknown values and missing credentials. An optional `LLM_MODEL` and `LLM_BASE_URL` must match a reviewed model and destination. Pin the destination, require HTTPS outside loopback and refuse redirects. Never fall back to another provider.
- Task 16b must keep `.env` ignored, track a placeholder-only `.env.example` and add a tracked-file secret scan that reports safe file and line references only. Fail the test entry gate on a cloud selector **before** forcing the scripted fake. Tests never construct a real provider or use the network. Demos use fakes. Any cloud trial is separate, manual and requires later explicit approval, configuration and traveller permission.
- Apply the [R33 projection](../blueprint/03-tools-and-orchestrator.md#grounding-and-disclosure) on every dispatch. Require provider and field approval plus current permission. Construct only allowlisted categories, reason codes and temporary opaque slots. Strip coordinates, identities, private references and receipts locally. Block the whole call on filter failure, revocation or unknown fields. Never forward raw user text or explanation objects. Test captured outbound objects and zero sends on denial.
- Apply the same controls to [memory processing](0011-experiential-memory.md), including internal calls and background jobs. A provider switch never grants consent. Log only fixed event codes, adapter category and success or failure. Disable request, header, body, prompt and exception-payload logging, including traces and retries. Do not log keys or traveller details.

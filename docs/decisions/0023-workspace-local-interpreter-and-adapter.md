# 0023 · Local interpreter, provider adapter and split workspace

**Status** · Proposed — autonomous default, pending user review. Implemented in Tasks 16b, 23 and 24 (merged), 2026-12-22. The user asked for the project to be built without waiting for approvals; this record lists what that default chose.

## Context

Task 16b needs a real provider adapter and a local model trial. Ollama is not installed on the development machine, and installing it plus a model is an off-machine download the agent did not make. Decision 0021 (wider provider payload) is still Proposed, and accepted 0010 excludes raw traveller text. The user's priority is a working, visible demo (roadmap §0).

## Decisions

1. **Local rule interpreter as the default provider.** `localRules()` in the orchestrator maps keywords in the typed message to tool proposals and writes replies made only of fact slots and reviewed words. It is deterministic code, not a model, and it receives exactly the filtered payload a model would, so the conversation loop's binding, typed-time guard, grounding and confirmation rules apply unchanged. Provider id `local_rules` was added to the disclosure contract. The UI labels it "local rule interpreter (no model)".
2. **Reply vocabulary extended** (decision 0021's glue list) with non-quantity words needed for delay, lock and save replies: `delay delays breaks holds miss missed connection save saved lock locked booked nothing not no this that of here`. Number words stay forbidden. The list is exported as `replyVocabulary` so an adapter can show it to a model.
3. **Leg mode in the travel-mode label.** Facts for `legs[].mode` are labelled `travel mode · intercity bus` (etc.) so a model can name the right `leg_x` alias. Resolves core-gaps item 1; the mode word is not private.
4. **One Chat Completions adapter** (`apps/api/src/openai.ts`), plain `fetch`, no SDK, non-streaming, `redirect:'error'`, 30 s abort, JSON-object response, no logging and no fallback provider. It sends only `buildPayload`'s output plus a fixed instruction block.
5. **Configuration** (`apps/api/src/config.ts`): unset `LLM_PROVIDER` → local interpreter. `ollama` requires `LLM_MODEL` and a loopback URL. Cloud providers (`openai`, `groq`, `gemini`) are refused unless `DOORFARE_ALLOW_CLOUD=yes` **and** a key are set, and require HTTPS. This keeps 0010's rule that a provider switch never grants consent. `.env` is ignored; `.env.example` is tracked; a test scans tracked files for secret-shaped strings and fails if tests run with a cloud selector.
6. **API boundary** (`apps/api`): transport-free `createApp` (in-process testable) plus a loopback `node:http` server that also serves the built web app. Sessions are in memory, owner-isolated, bounded (32, oldest evicted). Responses carry rendered strings and codes only — no handles, commands, receipts or owner tags (tested).
7. **Canvas view in the orchestrator** (`canvasView`): read-only projection built from tool results and core's replay view; times through core `renderService`, durations through `durationText`, money through `formatAmount`. Raw second counts are included only to size bars. In what-if mode, times core does not compute for the scenario (transfer walk arrival, intermediate stop) are shown as "Not computed", never derived.
8. **Web dependencies** (decision 0012 stack, rechecked on npm 2026-12-22, exact pins, all MIT): react 19.2.6, react-dom 19.2.6, motion 15.0.3; dev: vite 7.3.2, @vitejs/plugin-react 5.2.0, tailwindcss 4.1.18, @tailwindcss/vite 4.1.18, @types/react 19.2.18, @types/react-dom 19.2.7. Transitive licences: MIT, ISC, Apache-2.0, BSD, MPL-2.0 (lightningcss, build-time), CC-BY-4.0 (caniuse-lite data, build-time), BlueOak-1.0.0. Installed with `--ignore-scripts`. React is newer than the 0012 review pin only where 0012 named one; versions match 0012 exactly.
9. **Web tests** use `node:test` source checks (no DOM test framework): own-origin `/api` only, no remote assets, CSP `connect-src 'self'`, only reviewed imports, orchestrator imported as types only, no client-side time or money formatting. Visual verification was done in the app's browser pane; screenshots are in `docs/evidence/ui/`.

## Consequences

- The demo works end to end with no model. A real-model trial needs Ollama installed and a model pulled (user action), then `LLM_PROVIDER=ollama LLM_MODEL=<model>`.
- Sending the typed message to a local model is within this machine; sending it to a cloud model still needs the user's explicit `DOORFARE_ALLOW_CLOUD=yes`. 0021's broader policy remains Proposed.
- The interpreter understands a fixed set of phrasings. Anything else gets the recorded summary.
- The single-file offline build (Task 25) is not done; the workspace needs the local server.

## Blocks

Real-model grounding quality evaluation (roadmap §5) waits on a local model.

## Amendment · 22 December 2026 (owner's instruction)

- **Cloud opt-in flag removed.** The owner wants to use API keys locally and in deployment. Setting `LLM_PROVIDER` to `groq`, `gemini` or `openai` together with `LLM_API_KEY` now selects that provider directly; default models are filled in (`llama-3.3-70b-versatile`, `gemini-2.0-flash`, `gpt-4o-mini`; verify current names with the provider). What leaves the machine is unchanged: only `buildPayload`'s projection (typed message, rendered facts with aliases, codes, tool names). Handles, place names, coordinates and receipts never leave.
- **Deploy settings.** `HOST` (default `127.0.0.1`; `0.0.0.0` on a host) and `PORT`. `npm run serve` loads `.env` when present; `npm start` reads the platform's environment.
- **UI rebuilt after the feature audit** (`docs/VALIDATION.md`): single-column "dusk to dawn" design, glass surfaces with a solid fallback and `prefers-reduced-transparency`, fonts bundled locally (Instrument Serif and Geist, both OFL-1.1, `@fontsource` 5.3.1 exact). Feasibility score, delay lab, revision numbers and reason codes removed from the traveller view. Times shown to the minute, rounded conservatively by the orchestrator through core arithmetic (departures down, arrivals and lateness up); exact clocks on hover.
- **New API routes** `/api/arrival` (arrival what-if) and `/api/book` ("I've booked this"). Both are controls, so they always use the deterministic interpreter through the same checked conversation loop, whatever model is configured.

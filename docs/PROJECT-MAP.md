# DoorFare project map

## Layout
- `packages/core` pure engine (time, money, evidence, journey, locks, commands, session, planner, ranking, explain, replay-view). Frozen until decision 0014.
- `packages/reality-checker` transfers, time evidence, fare ledger, conditions, screening/score, delay simulation.
- `packages/agent-orchestrator`
  - `inputs.ts`, `outputs.ts`, `index.ts` Zod tool contracts and `callTool` (8 tools; drafts never mutate a session)
  - `context.ts` immutable per-conversation tool context, plan and draft handles
  - `ledger.ts` fact registry, aliases, staleness; `reply.ts` slot renderer; `disclosure.ts` provider payload gate
  - `provider.ts` provider interface, proposal schema, scripted fake; `conversation.ts` loop, confirm, decline (Task 16)
- `tools/` replay, converse (scripted demo), privacy scanner, boundaries rules, private reporter, demo builder
- `demo/doorfare.html` offline single-file demo; `sample/` derived sample; `research/` private evidence (has coordinates; untouched)
- `docs/` requirements, decisions 0001–0022 (0014 reserved), blueprint, traceability, handoff

## Data flow
sample → assembly → planner/ranking → `callTool` → `recordTool` (ledger facts) → `buildPayload` → provider proposal → tool call or `renderReply` → traveller. Writes: draft → sheet → `confirm` → core `applyCommand`.

## Closed sets
Tool failures `failureCodes` (index.ts); reply rejections `replyCodes`; disclosure `disclosureCodes`; turn stops `stopPrefixes` (conversation.ts); explanation reasons in core `explain.ts`; verdicts/reasons in reality-checker.

## Commands
`npm.cmd --offline test` (typechecks + all tests), `run coverage`, `run replay [-- --arrival HH:MM[:SS]]`, `run build:demo`, `run converse`.

## Invariants
Core pure; dependency direction enforced by `tools/boundaries.mts`; no coordinates outside `research/`; no model-produced numbers; only `confirm` writes; no network in tests.

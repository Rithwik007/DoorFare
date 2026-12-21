# Package boundaries and offline checks

Proposed for Milestones 2–4 · [Audit](01-audit.md) · [Tool catalogue](03-tools-and-orchestrator.md)

[package.json](../../package.json) lists core, reality-checker and agent-orchestrator. Extend that explicit workspace list one entry at a time as tasks are approved. Keep the current core package, exports, compiler settings and tests intact. No new runtime dependency belongs in core.

| Workspace | May import directly | Responsibility and environment |
|---|---|---|
| `packages/core` | Nothing outside itself | Existing deterministic calculation, values, commands, explanations. No host APIs, clock, randomness, storage or network. |
| `packages/reality-checker` | core | Pure transfer scenarios, diagnostics and admissibility. The caller supplies evidence, evaluation moment and versioned policy. |
| `packages/storage` | core | Define a repository contract and provide memory and local database adapters. Storage can replay commands but cannot decide a trip or contact a model. |
| `packages/agent-orchestrator` | core and reality-checker public entries, [Zod 4.6.7](../decisions/0020-local-tool-contracts.md), `node:` built-ins for Node | Validate goals, dispatch tools, bind facts, enforce consent and approval. A separate Node entry owns the API, repository and provider adapters. |
| `apps/web` | agent-orchestrator only | Render the chat and timeline. Use its browser entry locally and the separate API for optional connected functions. |

Use public package entry points. The Task 14 entry is Node-only. Storage remains forbidden until a later task changes the rule. The browser entry may reach only portable tool logic, checker and core. Pass a local session explicitly for temporary edits. Keep even indirect imports of the database, API, credentials and model clients out of its graph. Keep server wiring out of re-export barrels shared with the browser. The existing replay and future M1 page are the two direct core consumers outside this application graph under [0008](../decisions/0008-neuro-symbolic-direction.md).

## Make a forbidden edge fail a test

A future root boundary test should resolve static imports, re-exports, type imports, literal dynamic imports and require calls using the repository compiler and each project's actual configuration. Identify the owning workspace by resolved real path. Compare source and destination against the table and public entry list, including declared manifest dependencies. Reject cross-package relative paths, private subpaths, unresolvable or computed loads, cycles and unapproved dependencies. Traverse the entire browser graph separately. For portable code reject host modules and retain the current host-global checks.

Prove failure with in-memory examples of a checker importing storage through an alias, a web re-export of core, a server dependency hidden behind a browser barrel and a case-only path mismatch. Check valid entry points too. Inspect tests separately so test-only host imports cannot grant source permission. Keep fixtures outside production resolution.

## One offline gate

From the repository root in Windows PowerShell, keep `npm.cmd --offline test`. With dependencies already present, extend its existing two checks in workspace order, followed by one test run.

1. Run a strict no-emit source project per workspace, from leaves to consumers. This is the proposed alternative to an emitting project-reference build. Keep the existing portable settings including empty ambient types. Give the Node and browser entries separate projects with only the environment they need.
2. Run the strict test project for each workspace including its test helpers and Node declarations. Keep the legacy JavaScript tests running under their present rules. Neither compiler step downloads or generates anything.
3. Run the boundary checks and all suites through [the private reporter](../../tools/private-reporter.mjs). Confirm discovery with a named test from each new workspace and preserve the original 144 tests. Fail on missing families, output suppression, unexpected skips or network attempts. Use temporary local database files, fake transports and scripted replies. No live provider, browser service or operator is needed.

Use a cross-platform root driver for ordering and explicit test discovery if required. Resolve paths from the repository, quote paths with spaces, normalise Windows separators and check exact on-disk case. Use no shell globs or Unix environment assignments. Close file handles before a Windows restart test. Any new dependency needs its own approved reason, licence and pin first.

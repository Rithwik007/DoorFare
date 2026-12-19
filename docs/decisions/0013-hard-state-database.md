# 0013 · First durable store

**Status** — Accepted by Rithwik on 20 December 2026.

**Context.** A detached journey lacks the history needed for D12. The first store needs exact restart on a single Windows machine. [The storage design](../blueprint/04-storage.md) explains why it must retain every new receipt, including rejections.

**Options.** Keep volatile sessions, use built-in SQLite, add a separate driver or start with a database service. Volatile sessions fail the restart requirement. No local blocker yet justifies another dependency or service. Defer PostgreSQL and an ORM as optional adapters.

**Decision.** Pin the initial Windows trial to existing Node **24.16.0** and its bundled `node:sqlite` in packages/storage only. Use short serial transactions, prepared statements and command replay. No additional library. Keep a replaceable repository boundary and move lengthy work outside writes.

**Evidence checked 2026-12-19.** The [versioned Node manual](https://nodejs.org/download/release/v24.16.0/docs/api/sqlite.html) marks the module **1.2, release candidate** and documents synchronous DatabaseSync operations and parameter binding. Node publishes a [Windows x64 build](https://nodejs.org/download/release/v24.16.0/) and [runtime licence and bundled notices](https://raw.githubusercontent.com/nodejs/node/v24.16.0/LICENSE). [SQLite documents atomic transactions](https://www.sqlite.org/transactional.html). The release-candidate designation leaves API stability open.

**Local evidence, 2026-12-19.** A read-only version query in an in-memory database here returned `v24.16.0 win32 x64 3.53.0`. This checks module loading, opening, querying and closing only. Windows file locking, interruption recovery, long histories and release suitability are unverified.

**Consequences and blockers.** Suitable for a bounded pilot. Synchronous work can delay other requests. Gate durable use on Task 18 Windows file restart, contention, crash and interruption tests with exact replay, lock and receipt comparisons. If node:sqlite fails, select one reviewed library, pin its exact version and licence behind the same repository interface and require it to pass the identical tests. Do not rely on either driver before it passes. This decision gates the database adapter only. The offline deterministic path must never depend on it.

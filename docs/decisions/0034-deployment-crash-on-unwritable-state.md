# 0034 · The deployed API crashed on the first memory consent

**Status** · Accepted. Found on the live Render deployment on 23 December 2026, fixed the same day.

## Context

- **What happened.** On the deployed site, `/api/health`, `/api/cities` and `/api/memory/owner` answered, but the first `/api/memory/consent` took the whole service down (Render returned 502 until the instance restarted).
- **Cause.** The Dockerfile copies the app as root and runs it as the `node` user. Saving the owner registry calls `mkdir data/state`, which fails with a permission error inside `/app`. The error was thrown inside the async request handler in `server.mts`, became an unhandled rejection and ended the Node process. SQLite sessions already caught the same failure (`store_unavailable`) and fell back to memory, so only memory showed it.
- **Why tests missed it.** Tests and local runs have a writable `data/state`.

## Decision

1. **Writable state folder in the image.** The Dockerfile creates `data/state` and gives it to `node`. On a free Render instance this folder still disappears on sleep or redeploy; decision 0033's keyed aliases and on-device consent cover that.
2. **The registry saves on a best-effort basis.** `fileRegistry` keeps working in memory when its file cannot be written, instead of throwing. Memory content lives in Hindsight; the registry only maps owners to bank aliases, and with `DOORFARE_MEMORY_SECRET` the alias is derived, so a lost file loses nothing.
4. **Longer Hindsight timeout.** After the crash fix, the first live memory write still failed with `memory_unavailable` after 8 s: a synchronous retain runs a Gemini extraction and an embedding on a 0.1-CPU free instance. The per-call timeout is now 90 s by default and `HINDSIGHT_TIMEOUT_MS` (1000 to 120000) overrides it. A first try at 45 s worked, but timing three live round trips gave warm writes of 28 to 41 s, read 4 to 5 s and forget about 14 s, too close to 45. While a write runs, the memory switch is disabled and the page says "Saving to memory� this can take a minute; your choice already applies". Hindsight's asynchronous retain would answer at once but the read straight after would not yet show the preference, so writes stay synchronous. The manual trial tool already used 120 s, which is why the local trial passed.
3. **No request can end the process.** `server.mts` catches any error thrown by a handler and answers a fixed `500 internal_invariant`, logging only the code `request_failed`.

## Verification

- New test: a registry whose parent path is a file (mkdir fails on every OS) does not throw on `set` or `remove`, and `get` reflects the in-memory state. It failed with `ENOTDIR` before the fix.
- New test: `hindsightTimeout` gives 90 s by default, accepts 20000, and rejects 0, 999, 120001, non-numbers, decimals and negatives.
- `npm.cmd --offline test`: 395 pass.
- Live, after redeploy (23 December 2026): consent, both preferences saved, read back as "From memory" with both labels, Forget returned deleted and the next read was empty. Stop files load from Render secret files (`/api/stopfile` returned a stop for a Hyderabad name). The server stayed up throughout.

## Consequences

- A host whose disk is read-only now runs with memory and sessions held in process memory instead of crashing.
- Links: decisions 0028 (memory), 0033 (online memory).

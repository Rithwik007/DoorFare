# 0029 · Durable sessions by command replay

**Status** · Proposed — autonomous default, pending user review. 23 December 2026. Implements Tasks 17 and 18 under [0013](0013-hard-state-database.md).

## Context

A core session cannot be loaded from JSON on purpose (`newSession` is the only root, and every later session descends from `applyCommand`). Restoring after a restart therefore has to replay commands. The roadmap requires the restore to include rejected commands, and locks and receipts must come back exactly equal. Decision 0013 put the first durable store on Node's bundled `node:sqlite` in `packages/storage` and gated it on Windows restart, contention, crash and corruption tests.

## Decision

1. **Command log.** `packages/storage` stores one stream per session. Each entry records:
   - the exact input that was given to `applyCommand`;
   - the one-use approval it consumed;
   - core's outcome, reason, replay flag and result revision;
   - a sha256 fingerprint of the whole session (journeys, locks, receipts) after that command.

   Rejected commands are stored, because their receipts are part of the history (D12).
2. **Restore.** Replay into `newSession()`. Each step must reproduce the same outcome and the same fingerprint. Any gap, reordering or difference fails with `corrupted_history` and the step number. Nothing is repaired or guessed.
3. **Adapters.**
   - **Memory.** The in-memory repository is the reference behaviour.
   - **SQLite.** WAL mode with `synchronous = FULL`. Each append is one `BEGIN IMMEDIATE` transaction that writes only if the sequence number is exactly the next one (otherwise `conflict`). Each row carries a sha256 of stream, sequence and body. `PRAGMA quick_check` runs on open, and an unreadable file is refused.
4. **Boundary change.** `packages/agent-orchestrator` may import `@doorfare/storage`, and `packages/storage` may use Node built-ins. This is the direction in the handoff (orchestrator → {reality-checker, storage} → core). The orchestrator boundary test listed storage as forbidden only because the package did not exist yet. That test now lists it as allowed, and every other refusal in it is unchanged.
5. **Conversation and API.**
   - **Conversation.** It writes through `record` and keeps `history`. `resume(sample, host, history)` rebuilds it, including used approvals, so a confirmation retried after a restart replays instead of failing.
   - **API: commit before acknowledging.** The API stores the new entries before it replies to a confirm or decline. If the store refuses, the session stays unchanged and the reply is `409 store_conflict`.
   - **API: resuming.** A random session id is the capability to reopen that session (`POST /api/session {resume}`).
   - **Web.** The sample page keeps the id in local storage.
6. **Configuration.** The database is `data/state/sessions.db`, or `DOORFARE_DATA_DIR` if set. `DOORFARE_STORE=off` keeps sessions in memory.

## Evidence (this machine, Windows 11, Node 24.16.0, SQLite 3.53.0)

Automated tests:
- a restart, with an exact fingerprint and exact journeys and receipts;
- a child process killed inside an open write transaction, after which the uncommitted row is absent and the history still replays;
- two connections racing for the same sequence number, where exactly one wins;
- a row edited in the database, refused as `corrupted_history`;
- a file that is not a database, refused.

A manual live restart of the server resumed a saved session at the same revision.

## Consequences

- `node:sqlite` is a release candidate in Node 24.16, so its API may change. The repository interface keeps it replaceable.
- On a free Render instance the disk is wiped on redeploy, so sessions last until the next deploy.
- Sessions hold no personal data: they contain the recorded sample's commands and an opaque id only.

## Blocks

Nothing.

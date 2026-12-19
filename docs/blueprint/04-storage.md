# Restoring a trip without losing a decision

Milestone 3 design · [Database choice](../decisions/0013-hard-state-database.md) · [Memory choice](../decisions/0011-experiential-memory.md)

A traveller locks a bus at revision 2. An invalid replacement is rejected at 2. Another edit reaches 3. After restart the rejected request must still return its original reason at **2**, with **3** as the current revision. Saving the final journey or just its successful edits loses this distinction.

## Choose ordered command replay

| Approach | Benefit | Cost and failure mode |
|---|---|---|
| Snapshot the latest journey | Short read path | parseJourney produces a detached record. It cannot establish a genuine [Session](../../packages/core/src/session.ts), prove lock history or restore all retry outcomes. A trusted snapshot needs a new core boundary, versions and receipt history. |
| Persist each receipt-producing command in order | Rebuild through newSession and applyCommand without a hydration bypass. Check original outcomes against replay. | Reads grow with history. Preserve wire and rule versions. Reject incompatible streams. Measure restart time before proposing checkpoints. |

Choose the second approach. The authoritative record is the ordered stream with its receipts. Keep **both** valid rejections and successes. A rejection can advance the stream without advancing the journey. Use one local owner and one writer per journey initially. Defer cross-device merging and receipt expiration.

## Logical records

| Collection | Fields and responsibility |
|---|---|
| Itineraries | Local owner and journey ID, current revision, last stream position, policy and evidence version, creation and update moments. Permit an empty revision-zero head for a pre-create rejection. Associate ordered fare observations by command, leg and component position so a repeated source does not collapse two amounts. |
| Commands and receipts | Unique owner, journey and request key plus unique per-journey sequence. Keep operation, expected revision, validated wire payload, canonical comparison value from core, contract and rules versions, explicit moments, decision reference where required, outcome, reason and original result revision. Preserve array order, omitted fields, explicit nulls, native service days, decimal seconds and integer paise. |
| Locks | Rebuildable index by journey and leg, establishing sequence and revision, immutable full leg and its protected snapshot. Preserve incomplete identity references as such. Compare with replay. Never use the index alone as authority. |
| Conversation turns | Local conversation key, turn order, goal category, base revision, tool names and call order, checked bindings needed for local display, rule versions, consent decision, confirmation outcome and stop reason. Link any write to its receipt. Exclude raw prompts, model prose, tickets, secrets and location. Old facts cannot authorise a new turn. |
| Preferences | Local owner, permitted key, version, bounded value, unit, source, update moment and permission scope. Refusal or deletion disables reuse. |
| Experiential entries | The primary Hindsight adapter owns the authorised per-owner bank. Keep the opaque bank mapping, consent, deletion status, source, moment and confidence metadata separate from itinerary history. No second local memory engine. Use an empty in-memory port or synthetic JSON in tests. |

## Repository contract and transaction

The orchestrator requests an owner-scoped current or historical read, a serial command submission, a turn append and permitted preference reads or versioned writes. Retain, recall and reflect belong to a separate orchestrator-side MemoryPort with a Node adapter. The adapter must apply 0010 at every hop. Denial or outage yields “No memory used” and cannot change a stored trip. Hosted memory needs PostgreSQL. The hard-state repository can support a later PostgreSQL adapter, with a separate decision required. Support local deletion as a separate operation with explicit scope. Return typed results including unavailable, not found and history mismatch. Keep storage handles and query details inside the adapter. Run the same behavioural contract against memory and the first local database.

1. Verify owner and request origin. Open a short exclusive writer operation for the stream. Load the head and ordered history together. Rebuild with a fresh session, passing each stored wire command to applyCommand. Compare sequence, canonical receipt, outcome, reason, original revision, final head and lock index. Reject gaps, duplicates, unsupported versions or divergence. Never silently start over.
2. Route a known key through applyCommand on the restored session to validate its payload and compare the original receipt. Never trust a caller’s retry flag. Follow [D12](../decisions/0002-domain-rules.md) exactly. Invalid inputs, prior-key replays and key conflicts create no new receipts. A known valid retry returns the original outcome alongside the current journey, even if the original approval was consumed.
3. For an unseen key on a protected action, require an explicit decision bound to the exact proposal and recheck the current base before issuing it. A stale review produces no command. Submit each new authorised command once to applyCommand. Persist only if the returned session gained a receipt. Compare the stream position as well as revision to prevent lost rejection receipts.
4. Commit the new command, receipt, head, evidence side records, lock index and related decision together. Rejections with receipts keep the journey intact. Acknowledge only after commit. Never wait for a model or human inside the transaction. Unrelated conversation turns can be appended separately and cannot trigger a write during restore.

Replay must never consult a current timetable, clock, preference, provider or fresh consent. Store only validated inputs and local evidence references. Versioned replay protects against accidental inconsistency within a trusted local store. It cannot authenticate a malicious rewrite of the entire database. Defer any import or sync trust model.

## Crash and restart evidence required

- Interrupt before the first write, after log insertion, after the lock index update and after commit but before acknowledgement. Reopen the same temporary file in a fresh process. Observe either the entire old state or the entire new state. An acknowledged mutation must survive.
- Retry the identical request after each cut, then submit a changed payload under the same key. Check one durable receipt, original and current revisions, and byte-identical locked legs. Repeat for action and revision rejections, including one before create. Race two valid edits and two different rejected requests at the same revision.
- Compare overnight times, component bases, unknowns, observation times and exact paise after restart. Corrupt a sequence or receipt in an isolated test copy and expect history mismatch with writes withheld. With storage unavailable allow a supplied-input replay only. Never claim unsaved edits were persisted.

# DoorFare — Remaining Roadmap

Source: `docs/blueprint/05-roadmap.md` (written in Task 8, amended in Tasks 8B and 9), extended here with a recommended execution order. Sizes: S/M/L = one small/medium/large working session. Re-read the blueprint docs (`docs/blueprint/01–05`) before starting each milestone; they contain the tool catalogue, orchestrator loop, storage design and package rules in detail.

**You have full autonomy** to merge small adjacent tasks, reorder within dependency limits, and cut scope, as long as you record the reason in `docs/progress-log.md` and keep the hard rules in `00`.

## 0. Priorities (the user's wish)

1. A **working end-to-end demo** a guide can see: a conversation on the left, a living journey canvas on the right, all numbers deterministic and grounded, human confirmation before locking.
2. A **polished UI with motion and graphics** (see `05`).
3. Durability, memory and tracking come after the visible demo, unless they unblock it.

Honest scope note for the user's minor-project context: the full plan is large. If time runs short, the defensible cut line is **end of Milestone 3 minus durable storage and Hindsight, plus the web workspace**. Everything else is "future work" and must be labelled as such in the report and deck.

## 1. Task 15 — Numeric grounding and disclosure filter (M) — FIRST, finish if incomplete

Check `git log` for a Task 15 commit. If it exists, audit it against this spec; if not, build it. Package: `packages/agent-orchestrator`. Covers R23, R24, R33, A08, A11.

**A. Fact ledger.** Every successful tool result registers facts through an explicit registry (tool, output field → fact): stable id, kind (instant, duration seconds, paise amount, count, score, verdict code, reason code, display name), human label, typed core value, producing tool call and turn, provenance (`recorded`, `scenario`, `adjusted_by_conditions`), plan handle and session revision. **Deny by default**: unregistered output fields create no fact. A test fails if a tool output field is neither registered nor marked "not quotable". Facts become **stale** when superseded (new plan, revision change). Rendering uses core's formatters only (time render, amount format, duration text). The orchestrator package never formats times or money.

**B. Grounded replies via slots.** The model writes replies with slot placeholders (e.g. `{{f12}}`) for every number, time, duration, amount, service name and place. A local renderer substitutes the exact rendered value. Backstop: scan the raw reply for literal digit runs, times, currency, duration patterns and number words used as quantities; reject unless on a tiny explicit allowlist. Verdict: accepted + rendered text, or rejected with closed reason codes (`ungrounded_literal`, `unknown_slot`, `stale_slot`, `malformed_slot`, `empty_reply`, `scenario_slot_without_label`) and a **safe fallback** = core's deterministic explanation text for the same plan. Scenario/adjusted facts are rendered with a visible "what-if" label by the renderer, not by the model. Never "fix" a model reply by guessing. **Known limitation to document:** slot grounding cannot stop the model picking the wrong slot; mitigations: labels, provenance, fallback, and the UI always showing the deterministic journey card beside the chat.

**C. Disclosure filter (one code path for local and cloud).** Provider payload built only from an explicit allowlist. Allowed: ledger facts as `{id, kind, label, rendered value, provenance}`, closed reason/verdict codes, the traveller's typed message, a fixed system instruction, the tool catalogue. **Never**: internal identifiers (trip refs, journey/leg ids, plan and draft handles, owner/session ids, receipts, lock reservation references, private evidence source keys, file paths) — replaced by per-conversation aliases (`leg_a`, `option_b`) with the alias map kept local; place names that reveal the traveller's own start/destination appear as aliases (`origin`, `destination`) restored locally. **Fail closed**: any key/value outside the allowlist, any coordinate-like value (reuse the privacy scanner patterns incl. quoted decimal pairs), or private-reference pattern → rejection with closed code (`forbidden_field`, `coordinate_detected`, `private_reference_detected`, `payload_not_allowlisted`) and **nothing sent**. Never strip silently and continue. The traveller's typed message is sent as typed but scanned for coordinate pairs. Zod-validate payloads. No logging of payloads/handles/messages (guard test). One function returns the exact payload a provider adapter may transmit. Cloud stays off by default; no env reads in this task.

**Tests:** registry completeness; slot rendering for the five scenarios; backstop rejections (swapped literal time, wrong fare, number word "ten minutes", literal "₹1,045", unknown/malformed/stale slots, empty reply); two-turn conversation (A08) incl. staleness after a plan change; golden provider payload reviewed field by field; nested forbidden key/coordinate/unregistered field/private-reference pattern → rejection and a recording sink receives **zero** calls; seeded fuzz; determinism.
**Decision** (next free number): slot syntax, literal allowlist, number-word list, staleness rule, wrong-slot limitation. Status Proposed/autonomous-default.

## 2. Milestone 3 — Orchestrator, storage, recovery, memory

| Task | Size | Goal | Proof / notes |
|---|---|---|---|
| **16 First conversation** | L | Bounded orchestrator loop (goal → plan → tool call → observe → iterate; max 8 iterations), scripted **fake provider**, temporary in-memory session, **human confirmation** before lock/replace (R31), grounded replies via Task 15, safe fallback. Applying drafts happens here, through core's `applyCommand`, only after an explicit confirmation bound to owner + proposal content + evidence version + operation + base revision (one-use). | Tests: refusal, stale decision, valid lock, duplicate request (D12 replay before fresh-action checks), timeout, iteration limit, tool error handling. **First demo**: scripted conversation: recorded 04:37 → 04:55; ask about 04:30 arrival; show one second breaks the 04:45 connection (04:30:01); return to recorded plan; decline a lock (revision unchanged); confirm a fresh review; retry same request; exactly one new revision. R22 R25 R26 R31 R33 R34 |
| **16b Provider adapter + local trial** | M | OpenAI-compatible adapter (plain HTTP from the Node API only, never the browser or core); Ollama first; env `LLM_PROVIDER`, `LLM_API_KEY` (+ base URL, model name); `.env` git-ignored, `.env.example` tracked; test that fails on secret-looking strings in tracked files and fails if tests run with a cloud provider set (suite forces fake provider). First live conversation against a local model (**state the model and size you chose**). Optional hosted trial **only when the user sets variables** and only through the disclosure filter. | Grounding check must catch a real model's wrong numbers. No SDK unless a concrete benefit is recorded. R22 R23 R33 |
| **17 Replay repository** | M | Repository interface + in-memory adapter; restore by **ordered command replay** including **rejected-command receipts** (before-create rejections and conflicts), exact lock/receipt equality. | R17 R32 |
| **18 Durable adapter** | L | SQLite (`node:sqlite` if durable and stable enough on Windows; else one pinned library) behind the repository interface; transactional file store, turn records; **crash tests, two writers, corrupted history on Windows must pass** (gate of decision 0013). | R17 R32 A11 |
| **19 Disruption preview** | M | **First write decision 0014** (core change): atomic multi-leg replacement + explicit activation command (a bus change often moves the final walk; single `replaceLeg` can't do it). Then ranked recovery proposals with immutable locks, risk warnings, compound preview with zero writes. Add `replanUnlocked` tool. Progress-report input (R35): current time, current leg, actual delay seconds, walking pace multiplier; **"no change needed, X s slack"** when still feasible. | R09 R28 R29 R30 R35 |
| **20 Confirm recovery** | L | `acceptReplan`: exact proposal + base revision → one supported replacement through the repository; decline/race/confirm/retry/restart; locks byte-for-byte unchanged. | R17 R30 R31 A10 |
| **20a Activation** | M | Explicit activation of a draft itinerary (needs 0014). | R07 R17 R30 R31 A10 |
| **20b Atomic multi-leg replacement** | L | One atomic set of reviewed replacements; a locked member rejects the whole set. | same |
| **21 Memory** | M | `MemoryPort` (retain, recall, reflect) with in-memory and JSON/no-op fallback first; then **Hindsight adapter** (pin v1.3.3; verify local Windows setup; confirm its internal LLM calls fall under the disclosure policy; deletion support). Output bounded to a closed list of preference keys (transfer buffer margin, walking pace) within allowed ranges; free text shown only as labelled memory and never used in calculations; can never override a lock, hard constraint or feasibility. Malicious/malformed memory result test. Fallback fails closed to "no memory used" and says so. Tools `readPreferences`, `writePreference`. | R32 R33 |
| **22 Restore and disconnect** | M | Milestone 3 acceptance replay: exact records after restart; deny provider, remove storage, compare supplied-input facts with zero network attempts. | R23 R30 R31 R32 R33 R34 A08 A10 A11 |

## 3. Milestone 4 — Web workspace (see `05` for the design brief)

| Task | Size | Goal |
|---|---|---|
| **23 API boundary** | M | Separate Node entry (HTTP or in-process) over the checked tools + portable browser entry; owner isolation, stale approval handling, browser dependency closure test. R22 R31 R33 |
| **24 Split workspace** | L | **React + Vite + Tailwind** app (`apps/web`): copilot chat left; living journey canvas right (timeline, mode badges, transfer buffer indicators, provenance tags, lock toggles, feasibility score and named conflicts, cliff sensitivity, honest fare ledger, discrepancy alerts, confirmation sheets). Motion and graphics per `05`. Visible values must equal the ledger values. Keyboard flow and screen-reader labels. R23 R24 R31 N02 A08 A10 |
| **25 Disconnected delivery** | L | Self-contained local mode (extend the proven single-file approach from `demo/doorfare.html` and `docs/notes/browser-packaging.md`) that works cold with API, model and store absent; cold reopen, edit and reset; compare choices, amounts, facts, codes, and request count (zero). R32 R33 R34 A11 |

**Recommended execution order for a visible product early:** 15 → 16 → 16b → **23+24 merged as "thin workspace on in-memory state"** → motion/graphics polish pass → 19 (+0014) → 20 → 17 → 18 → 21 → 22 → 20a/20b (if time) → 25. Reason: durable storage is invisible to a guide; the UI and conversation are what proves the idea. Record your final order.

## 4. Milestone 5 — Progress tracking (after M3; optional for the minor project)

- **P1** Decision 0015 (currently Proposed): on-device tracking boundary. Stop coordinates live only in a local, git-ignored file; matching happens on the device; only derived facts (leg id, seconds behind plan, bounded pace multiplier, data age) leave that component; raw coordinates never reach tools, logs, storage or any provider. Manual "I am here" always works. Foreground-only (browser); no claim while closed/locked; native app out of scope. Add a test that fails if coordinates appear in tracked files or tool output. R37.
- **P2** Pure progress engine in the checker package: plan + position events → status, seconds behind, bounded pace multiplier (smoothing, minimum samples).
- **P3** Simulated trace replay and tests: slow walker, 20-minute wait at the metro, missed bus, GPS dropout, underground gap. Build and demo **against simulated traces** — deterministic, no one has to walk. (A12)
- **P4** Browser foreground Geolocation adapter with manual fallback.
- **P5** Auto-trigger of disruption preview when behind a threshold; confirmation before any change.

## 5. Other items

- **Pitch deck rebuild** (5–7 slides) after the UI exists; honest status tags; no ML/accuracy claims; no live/booking/seat claims. TO-FILL placeholders for roll number, guide name, academic year, date.
- **User review queue:** keep `docs/needs-user-review.md` with every Proposed/autonomous decision (assumed numbers in 0017/0018/0019, 0015, Task 15 policy, model choice, any dependency added).
- **Compliance gap:** research evidence with coordinates (decision 0009): do not touch; propose a private-archival/sanitise migration as a separate, approved task if the user wants a coordinate-free repository claim.
- **Real-model quality:** after 16b, run a small scripted evaluation of the grounding layer with the real local model (how often replies are rejected; whether placeholders are followed) and tune the system instruction — not the safety rules.

## 6. Scope guard (do NOT build unless the user asks)

Live operator access or scraping; ticket import; bookings or payments; GPS outside P4; distance/venue-hours/weather-alert checks (need coordinates; deferred by 0009); additional corridors or feeds; Android/native; multi-device sync; a second database; custom ML training; any cloud model call with real traveller data without the user's explicit setting.

## 7. Milestone acceptance summary

- **M1** done. **M2** done at checker level (tools wrap it).
- **M3 done** when: scripted conversation demo passes; real local model trial works; grounding rejects bad numbers; confirmation required for lock/replace; recovery preview/confirm works with locks immutable; (if built) durable restore after crash; memory bounded.
- **M4 done** when: the web workspace runs the conversation and canvas, matches the ledger exactly, is accessible, runs offline mode, and passes the checks in Task 25.

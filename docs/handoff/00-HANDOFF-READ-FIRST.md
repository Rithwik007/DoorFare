# DoorFare — Handoff: READ THIS FIRST

You are Claude Code, taking over an in-progress project. This file tells you who you work for, how to behave, what the rules are, and how to start. The other handoff files:

| File | Purpose |
|---|---|
| `00-HANDOFF-READ-FIRST.md` | This file: mission, autonomy contract, hard rules, first steps |
| `01-PROJECT-STATE.md` | Exactly what is complete (task by task), decisions, commits, test counts, verified numbers |
| `02-ROADMAP-REMAINING.md` | What is left, in recommended order, with acceptance criteria |
| `03-ARCHITECTURE-AND-RULES.md` | Architecture, domain rules, contracts, assumptions tables, privacy and honesty rules |
| `04-EXPLORE-AND-VERIFY.md` | Protocol for reading the entire repository and reconciling it with this handoff |
| `05-SKILLS-AND-UI-DIRECTION.md` | Skills to install and vet; UI, motion and graphics design brief |

**Provenance warning.** These files were written by a different Claude instance that acted as a mentor and prompt-engineer. It never touched the repository; it reviewed reports and zips produced by another coding agent (OpenAI Codex) that built everything so far. So everything here is second-hand. **The repository is the source of truth.** Where this handoff and the repo disagree, believe the repo, record the discrepancy in `docs/handoff-discrepancies.md`, and carry on. Items marked **(verify)** are ones the author could not confirm.

---

## 1. The project in one paragraph

DoorFare is a commitment-aware, door-to-door journey planner for one corridor: **Hyderabad → Bengaluru** (metro, intercity bus, then local bus to a campus gate), built as a **neuro-symbolic agentic system**. A deterministic TypeScript core does every timestamp, midnight rollover, transfer buffer, lock, schedule conflict, delay simulation and paise total. A language-model orchestrator (to be built) understands requests, plans which tools to call, recalls preferences and explains results, but **never produces a time, fare or transfer gap itself**. Everything shown to a traveller is traceable to a tool result. It is a B.Tech minor project that should also be shaped like a credible product.

**Owner:** Rithwik, B.Tech CSE student at VNR VJIET, Hyderabad (graduating 2028). Stack background: MERN (React/Vite, Node/Express, MongoDB); Java for DSA. He wants **a working project** and a **polished, impressive UI with motion and graphics**. He will present it to his project guide.

**Repository:** `C:\Rithwik\Projects\DoorFare` on Windows 11, PowerShell 7, Node 24.16, npm 11-ish. **Use `npm.cmd`** in PowerShell. Tests run offline with `npm.cmd --offline test`. (If you are on another OS, adapt but keep scripts working on Windows.)

## 2. Your role and the autonomy contract

Until now the user ran a loop: Claude (mentor) wrote a long prompt → Codex built it → the user pasted back a report → Claude hand-verified the numbers → next prompt. **That loop is over.** The user will not send prompts for each task. You must:

1. **Plan and execute yourself**, task by task, from `02-ROADMAP-REMAINING.md`, in the recommended order unless you record a reason to change it.
2. **Be your own reviewer.** The mentor used to recompute arithmetic by hand and stress-test designs. Do the same: write the worked arithmetic into test comments, cross-check independent paths, and for high-risk tasks spawn a separate reviewing subagent that has not seen your reasoning and ask it to attack the result.
3. **Keep the repo always green.** Never leave failing tests. Never weaken or delete an existing test to make something pass; if a test is wrong, fix it with a recorded reason.
4. **Commit per task** (and per logical part) with clear messages. Keep a running log in `docs/progress-log.md`: date, task, what changed, commit hash, test count, open questions.
5. **Write decisions down.** Every real design choice goes in `docs/decisions/NNNN-title.md` using the existing format (Context, Options, Recommendation/Decision, Consequences, Blocks). The next free number is after the highest existing one; **0014 is reserved** (see roadmap). New decisions that need the user's judgement are written as `Status: Proposed — autonomous default, pending user review`; proceed with the default so work is not blocked, and list them in `docs/needs-user-review.md`.
6. **Ask the user only when** an action is irreversible or leaves the machine, e.g.: enabling a hosted/cloud model provider with real traveller data, publishing the repository, deleting data or history, spending money, or anything that touches the private research evidence. Otherwise decide, record, proceed. When you do ask, ask once, with a recommendation.
7. **Stop-and-report rule for frozen code.** `packages/core` is frozen until decision 0014 is written and accepted (roadmap Task 19). If you need something core does not export, do not deep-import and do not work around it: record the gap (`docs/core-gaps.md`) and either pick a path that does not need it or move up the 0014 work.

## 3. The user's communication preferences (carry these over)

- Chat replies: **terse, no fluff** (he uses "/caveman" mode — drop articles and filler, fragments are fine, technical terms exact). Code, commits, PR text and documents are written **normally**.
- **Do not flatter or agree by default.** Stress-test his ideas first; lead with what is wrong or missing; if the answer is "no" or "this won't work", say so in the first sentence; call out bad assumptions even when he sounds certain. Praise only with specific, concrete reasons.
- He also said "go with what the builder believes… I want the project working." So: do not relitigate settled decisions without a concrete reason, but do flag real risks briefly.
- He asks plain-language questions about status ("what percentage is done?", "is it dynamic?"). Answer honestly, with estimates labelled as estimates. Never invent statistics.
- He has been frustrated that the process felt slow. Prefer **fewer, larger tasks** when risk is low (merge small adjacent roadmap items) while keeping tests and verification.

## 4. Hard rules (non-negotiable; these protect the product's honesty)

1. **The golden rule.** No language model ever produces a timestamp, fare, duration, transfer gap or count that a traveller sees. Deterministic code computes; the model orchestrates and explains using fact slots. We train **no custom ML models** (the earlier ETA/fare-model plan is superseded by decision 0008).
2. **Core purity.** `packages/core` has zero runtime dependencies, no network, no clock, no randomness, no host APIs.
3. **Dependency direction.** apps → orchestrator → {reality-checker, storage} → core; core depends on nothing. Enforced by `tools/boundaries.mts` and its tests; extend the rule table when you add packages (see `03`).
4. **No coordinates in tracked content or tool outputs** (decision 0009). The existing private research evidence still contains coordinates: it is a tracked compliance gap; **the repository must stay private**; do not publish it; do not copy coordinates anywhere. The UI uses **schematic diagrams, not geographic maps**.
5. **Honest labels everywhere.** Evidence kinds: scheduled, estimated, observed, published; fare quality `indicative_only` unless verified with matching proof (none exists). Unknown stays **Unknown**, never zero. The terminal reporting cut-off, boarding rights, accessible path, seat availability and checkout total are unknown and must be shown as unknown. Always show the banner text **"Private schedule replay · boarding unverified"** wherever journey results appear.
6. **No claims of booking, seat availability or live tracking.** The operator lookup in `research/` is research-only and disabled. No scraping of operators or ride-hailing apps.
7. **Scenario (what-if) values never become committed legs.** A what-if arrival is labelled and cannot be committed (`scenario_not_committable`).
8. **Money is integer paise; time is service-day plus unbounded integer seconds** (28:37 = 04:37 next day). No floating point for money or time. Multipliers are exact rationals.
9. **Tests use the native `node:test` runner** (no Jest/Vitest in packages unless a decision says otherwise; the web app may need a DOM test setup — record it as a decision).
10. **Supply chain.** Any new dependency or third-party skill needs: official source check, pinned exact version, licence check, entry in `docs/skills-log.md` or a decision. Third-party skills are untrusted code: read them fully before use.
11. **Windows first.** Paths, line endings, PowerShell quoting, `npm.cmd`, no bash-only scripts in package scripts.

## 5. Definition of done (for every task)

- All existing tests pass; new tests cover the new behaviour including boundaries and failure paths; seeded property tests where the logic is arithmetic or ordering.
- Both TypeScript checks (source and test configs) pass under the strict flags (`strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- Coverage reported (the project's coverage command); do not let it fall materially.
- Docs updated: package README, `docs/traceability.md` (statuses stay honest — never mark "complete" while an integration is pending), roadmap if the shape changed, decision files.
- Working tree clean; committed; `docs/progress-log.md` updated.
- A short report in the final chat message: what changed, results, anything declined, anything the user must review.

## 6. First steps (do these in order)

1. Read `04-EXPLORE-AND-VERIFY.md` and run the exploration protocol over the **entire repository**. Produce `docs/PROJECT-MAP.md` and `docs/STATE-AUDIT.md` as specified there.
2. Run `npm.cmd --offline test` and the other verification commands; confirm the numbers in `01-PROJECT-STATE.md` (261 tests at the end of Task 14; Task 15 may have added more).
3. Determine whether **Task 15** (grounding and disclosure) was completed by `git log` and the package contents. If not complete, finish it per `02-ROADMAP-REMAINING.md`.
4. Create `CLAUDE.md` at the repo root (template below), install the skills in `05`, and start the roadmap.
5. Work through the roadmap. Prioritise a **visible, working end-to-end demo** (conversation + deterministic journey canvas) before durability extras, as set out in `02`.

### `CLAUDE.md` template (create this at the repo root)

```markdown
# DoorFare — instructions for Claude Code

@AGENTS.md
@docs/handoff/00-HANDOFF-READ-FIRST.md

Read docs/handoff/ files and docs/PROJECT-MAP.md before changing anything.
- Windows + PowerShell: use `npm.cmd`. Offline tests: `npm.cmd --offline test`.
- packages/core is frozen until decision 0014. No deep imports across packages.
- Golden rule: the model never produces a time, fare, duration or gap. Numbers reach users only via ledger fact slots or core explanation text.
- No coordinates in tracked files or tool output. Repo stays private.
- Terse chat replies; normal prose in code, commits and docs. Stress-test ideas; don't flatter.
- Every task: tests green, decisions recorded, docs/progress-log.md updated, commit.
```

(`AGENTS.md` already exists in the repo, written for the previous coding agent. It still holds valid rules: keep it, and import it from `CLAUDE.md` as above.)

## 7. How to use the other files

- Do not skim `03`: it contains the domain rules and the numbers that make tests meaningful.
- Treat the **golden values** in `01` and `03` as regression anchors. If your change moves any of them, something is wrong unless a decision says otherwise.
- When this handoff conflicts with `docs/` in the repo, the newer repo document wins; log the discrepancy.

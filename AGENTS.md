# DoorFare working rules

DoorFare helps people plan door-to-door journeys between Hyderabad and Bengaluru. It accounts for getting to the boarding point, travelling between cities and reaching the final door. It explains changes to connections while protecting the traveller’s commitments.

**Scope note.** [Decision 0036](docs/decisions/0036-india-wide-travel.md) widens the product from one corridor to any town in India, in phases. [Decision 0037](docs/decisions/0037-any-town-engine-and-panels.md) describes what is built.

**Current milestone**

Stages 0 to 2: a person can change their arrival time, see the next viable bus and understand the change with the network disabled. No machine learning, no GPS, no live provider calls.

## Golden rule for the neuro-symbolic platform

[Decision 0008](docs/decisions/0008-neuro-symbolic-direction.md) governs future milestones. A language model may interpret requests, recall preferences and explain checked choices. It may only repeat tool values and must never be the source of a timestamp, fare or transfer gap. Trace every traveller-facing number to a tool result. Deterministic code owns arithmetic, constraints, locks and simulations. Train no custom models.

Apps depend on the orchestrator. The orchestrator depends on the reality checker and core. The reality checker depends on core. Core depends on nothing and remains pure, offline and deterministic. The offline replay uses core directly. The pending Milestone 1 bundle must do the same.

Decision 0008 takes precedence over the original delivery order below. The full workspace moves to Milestone 4. The web framework and the timing of native Android remain open.

## Accepted scope

- Follow [decision 0001](docs/decisions/0001-technology-stack.md), [domain rules 0002](docs/decisions/0002-domain-rules.md) and [Milestone 1](docs/milestone-1.md). They resolve the open questions in the Stage 0 review and matrix for this milestone.
- Option B uses a pure TypeScript core on Node 24 with no Node-only or DOM APIs in library code. React and a Node API come later. No database, OpenTripPlanner, Python or Android in Milestone 1. Reconsider native Android at Stage 4.
- The Stage 2 client is a static, disconnected browser page, including a cold reopen. No location access of any kind. The full passenger interface stays in Stage 3.
- Among feasible journeys prefer earliest final-door arrival, then fewer changes, lower total cost and later required leave time. Show earliest qualifying onward departure as secondary information.
- Retain the recorded research coordinates in this private repository. Publishing requires a rights and privacy review first. Do not publish the repository, sample or demo without clearance.
- Record every new decision in a new sequentially numbered Markdown file in `docs/decisions/`. Preserve prior decisions and link any superseded rule.

## Every task

1. Read this file, the assigned task, the relevant Markdown requirements, traceability rows and decisions. Markdown is authoritative. Do only the assigned task, even if the next stage looks obvious.
2. Restate the task in two sentences and give a short plan. Flag contradictions. Label missing facts unknown and ask before committing to a disputed rule or stack.
3. For logic, write a failing offline test first. Check why it fails, implement the minimum change and rerun it. Never delete, skip or weaken a test to obtain a pass.
4. Make small, focused commits. Preserve the baseline and unrelated work. Keep traceability current for changed behaviour. Research checks do not establish product acceptance.
5. Run the full suite. Never claim something works without the exact command and its output. Report failures, skipped verification and uncertainty.

## Invariants

- Store money in integer paise. Check arithmetic and bounds. Never use floating-point currency or rounded display strings for calculations.
- Identify a service by operator, service date, route, direction, trip and stop sequence. A service number alone is insufficient.
- Keep the service day plus seconds since midnight, including values beyond 24 hours. 28:37 means 04:37 on the next day. Convert only for display.
- Label every price and time with basis (scheduled, published, observed, estimated or missing), source and age. Mark unavailable age unknown. A missing leg makes the known amount a subtotal. Unknown never becomes zero or “sold out”.
- A replan never changes a booked leg. Preserve service, date, departure and stop pair. Warn if at risk. Saving, opening a link, booking and boarding are distinct events. Only the rider confirms boarding.
- No component submits a booking, cancellation, payment, OTP or document. Never log precise locations, ticket data, passenger details, credentials, OTPs or browser state.

## Boundaries

- Never run the live operator lookup. Never enable browser automation in product code. Do not edit `research/` without explicit instruction.
- Never invent observations, fares, timetables or coordinates. Keep source, date, rights and gaps visible. Public access does not establish reuse permission.
- No network calls from tests, including live providers. Use local evidence. Stop and report unexpected network attempts.
- Before adding any dependency, record its purpose, version and licence in `docs/decisions/`. Keep proposals separate from approved decisions. Do not install unreviewed tools.

## Full test suite

Use PowerShell from the repository root with Node.js 24 and npm. For a fresh checkout install exactly the lockfile with lifecycle scripts disabled. This setup may contact the npm registry on an empty cache.

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
```

With the compiler already cached, the clean reinstall can also run offline.

```powershell
npm.cmd ci --offline --ignore-scripts --no-audit --no-fund
```

Run **the full suite** after each change.

```powershell
npm.cmd --offline test
```

This runs strict core type checking followed by Node test discovery, including the core smoke test and T01–T10. Use test filenames matching Node discovery and verify expected counts. No browser, server or network is required. The following focused check covers research only.

```powershell
node --test --test-reporter=spec research/check-8207.test.cjs
```

## End-of-task report

- What changed, including files and commits
- Commands run, relevant output and results
- Requirements touched, tests and remaining coverage gaps
- Risks and deviations
- Open questions
- Next suggested task, then wait for assignment

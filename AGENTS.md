# DoorFare working rules

DoorFare helps people plan door-to-door journeys between Hyderabad and Bengaluru. It accounts for getting to the boarding point, travelling between cities and reaching the final door. It explains changes to connections while protecting the traveller’s commitments.

**Current milestone**

Stages 0 to 2: a person can change their arrival time, see the next viable bus and understand the change with the network disabled. No machine learning, no GPS, no live provider calls.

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

Run from the repository root in PowerShell with Node.js 24. The only suite at Stage 0 is offline. Add exact PowerShell commands here when a later task creates another suite.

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

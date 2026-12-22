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

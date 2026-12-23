# Needs user review (autonomous defaults in force)

- 0017 / 0018 / 0019: assumed placeholder numbers (conditions, score ceilings, 300 s fragility).
- 0021 (Proposed): expanded provider payload sends raw typed message and exact times/fares; 0010 currently forbids this. No live provider is enabled. Needs your explicit approval before Task 16b can use a real model.
- 0022 (Proposed): conversation loop, confirmation binding, 8-iteration bound, 30 s provider timeout, typed-time guard.
- Lock reservation source `policy:traveller_declared` is a chosen label.
- 0023 (Proposed): local rule interpreter as default provider, extended reply vocabulary, web dependencies (React 19.2.6, Vite 7.3.2, Tailwind 4.1.18, Motion 15.0.3, all MIT).
- Real-model trial: install Ollama and pull a tool-capable model (suggest `qwen2.5:7b`, ~4.7 GB; this PC has 16 GB RAM and no NVIDIA GPU, so expect slow CPU replies). Not done by the agent: it is a download you should choose.
- Dependencies added: see 0023 §8.
- Cloud model use: setting `LLM_PROVIDER` + `LLM_API_KEY` sends the typed message and rendered times/fares to that provider (your decision, 2026-12-22). Verify the default model names before deploying.
- Real timetables (0024): HMRL metro, TGSRTC city buses and BMTC installed locally (data/ is git-ignored).
- 0024 assumed numbers: 120 s change time, 1.2 m/s walking, 1.3 detour, 400 m walking links, 240 s metro entry, 120 s exit.
- 0025 (Proposed): door to door around a booked bus; defaults 30 min early at boarding, 10 min to get off; station entry 4 min / exit 2 min.
- 0026 (Proposed): compiled timetable packs are committed to the public repository (coordinate-free; OGL/GODL/ODbL attribution in timetables/NOTICE.md). Offline: last plan saved on the device. Check offline reopening on your phone after deploying.
- 0027 (Proposed): intent-only copilot on the door-to-door plan; a model may only pick one of seven intents.
- Correction: conversation.test.ts held a literal coordinate pair (a well-known city centre, not a private place) from commit 62181ee; replaced with a runtime-built value. It remains in public Git history.
- 0028 (Proposed): memory holds only buffers (standard/extra = 30+10 or 45+20 min) and walking pace (slower = walks × 4/3); local store by default, Hindsight when HINDSIGHT_URL is set. Real Hindsight trial not done: needs Python 3.11+, the multi-GB package and a local model (see docs/memory.md).
- 0029 (Proposed): durable sessions on node:sqlite (release candidate in Node 24.16) in packages/storage; the orchestrator may now import storage (boundary test updated); a random session id is the capability to reopen a session.
- 0014 (Proposed): first change to the frozen core — `replaceLegs` (atomic set, 1–8 legs), `activate` (draft → active), `previewReplacements`, `clockText` export. Recovery offers the next three city buses after a reported delay; nothing changes until you pick one.
- 0030 (Proposed): manual "I'm here" progress (no location), pace bounds 1/2–2/1 after 2 walks, 60 s on-plan tolerance, automatic re-plan preview after a late overnight bus. 0015 (GPS tracking) still needs your yes or no; P4 stays off until then.

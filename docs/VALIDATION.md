# DoorFare feature validation · 22 December 2026

Every feature checked on two questions: **is it correct** (verified against the recorded data, by tests and by hand arithmetic) and **is it useful to a traveller** (would a person on this trip act differently because of it). Verdicts: Keep, Reframe, Hide, Cut, Build.

## The trip DoorFare plans

Hyderabad (Next Galleria Mall, Punjagutta) → walk → metro PUN1→MGB1 → walk to MGBS → overnight intercity bus 8207 (17:30) → Kempegowda, Bengaluru (scheduled 04:37) → walk to the city bus stand → local bus KBS-3A → walk → CHRIST Central Campus Gate 1.

The painful moment is real: an overnight bus that arrives at an uncertain time around 04:30–04:40, followed by a 15-minute transfer to a city bus that runs every few minutes before dawn. Missing it costs 5–30 minutes in the dark with luggage.

## Verdicts

| # | Feature | Correct? | Useful? | Verdict |
|---|---|---|---|---|
| 1 | **Recorded plan** (leave 16:00, KBS-3A 04:55, gate 05:22, backup 356-M 05:00) | Yes. Hand-checked: 04:37 + 15 min allowance = 04:52 ready; 04:45 bus too early, 04:55 first catchable; 356-M is the next. Golden tests. | Yes, this is the product. | **Keep** as the hero: "Leave by / Reach the gate by". |
| 2 | **"My bus arrives at …" what-if** (04:30 → 04:45 bus, gate 05:12) | Yes. 04:30 + 15 min = 04:45 ready = 04:45 departure, catchable at equality. | Yes. Overnight buses routinely arrive early or late; this is what a traveller asks at 04:20 on the bus. | **Keep**, reframe as "Bus arriving early or late?" with a time picker. |
| 3 | **Second-level precision** (04:30:01 misses the 04:45) | Yes, and it must stay inside the engine: rounding errors are how planners silently promise impossible transfers. | **No, not as a display.** Timetables are minute-level and walking estimates are ± minutes. Showing "16:00:17" or "3 minutes one second" looks precise but is false comfort. | **Hide** seconds from the traveller. Departures are shown rounded **down**, arrivals rounded **up** (both conservative, computed by core arithmetic). The 04:30:01 case stays as an engineering proof for the guide, not a user feature. |
| 4 | **Transfer allowance / time to spare / fragile flag** (3 minutes spare at Kempegowda) | Yes: 04:52 ready vs 04:55 departure = 180 s. | Yes: "tight connection, 3 min spare" tells the traveller to get off the bus first and walk straight to the stand. | **Keep**, in plain words, no gauge numbers. |
| 5 | **Delay lab** (+1 s / +5 / +15 / +30 min chips) | Yes. +5 min: ready 04:57 misses 04:55 → 356-M 05:00, gate 05:26:17 (+257 s). | The chips as a "lab" are a developer tool. The underlying question — **"I'm running late by N minutes, what now?"** — is the most useful feature in the app. | **Reframe** as "Running late?": enter minutes or tap 5/10/15/30; answer in one sentence ("You'll still make KBS-3A" or "Take 356-M at 05:00, gate about 05:27"). Drop the +1 s chip. |
| 6 | **Conditions** (luggage, rain, late night → slower walk) | Arithmetic correct; the multipliers are **assumed placeholders** (decision 0017), never calibrated. | Somewhat: luggage and rain genuinely slow a 489 s transfer walk. But the numbers are guesses. | **Keep** two toggles (luggage, rain), always labelled "estimate". |
| 7 | **Feasibility score 0–100** (score 60, "needs evidence") | Computed correctly from assumed band ceilings (0018). | **No.** A number like 60/100 reads as a probability; it is not one. Travellers need "what is confirmed and what is not". | **Cut** the score from the UI. Show a short checklist: connections hold ✓, times from timetable ✓, terminal reporting cut-off unknown ?. The score stays in the engine for ranking. |
| 8 | **Source disagreement** (listing 04:30 vs timetable 04:37, plan uses 04:37) | Yes. | Yes: it explains why we plan conservatively. | **Keep**, as one line: "Arrival listed 04:30–04:37; we plan with the later time." |
| 9 | **Fare ledger** (₹40 + ₹970 + ₹35 = ₹1,045, indicative) | Yes: 4,000 + 97,000 + 3,500 = 104,500 paise. | Yes: total trip cost is a real planning input. | **Keep**, labelled indicative, "checkout price unknown". |
| 10 | **Lock a leg / save itinerary with confirmation** | Yes: decline leaves revision 0; confirm 1; lock 2; retry replays. | Partly today. "I've booked this bus" is meaningful because a replan must never move it — but replanning that **applies** changes needs decision 0014 (Task 19). | **Keep** as "I've booked this"; its value arrives with recovery. Hide revision numbers. |
| 11 | **Backup and later departures** | Yes (retained onward timetable). | Yes: "if you miss it" is the most-asked question before dawn. | **Keep**, prominent. |
| 12 | **Unknowns strip** (seat availability, reporting cut-off, boarding rights, accessible path) | Yes, honest. | Yes, but five chips are noise. | **Keep**, compact: one line with a "what we can't confirm" disclosure. |
| 13 | **Copilot chat** | Grounded: every number comes from a tool fact; an invented number is rejected and replaced by the checked explanation (tested). | Useful as a quick way in. The rule interpreter understands a fixed set of phrasings; a real model (API key) understands free text. | **Keep**, as a floating "Ask" dock rather than half the screen. |
| 14 | **Grounding, disclosure filter, owner isolation** | Tested (312 tests). | Invisible but essential: it is why the app can be trusted with an LLM. | **Keep**; show a small "every number checked" marker. |
| 15 | **Revision counter, tool names, reason codes in the UI** | Correct. | No. | **Hide** (developer details). |
| 16 | **Schematic route line** | Correct order and modes. | Yes as an overview of the whole night. | **Keep**, redesigned as a vertical journey ribbon. |

## The gap that matters most

DoorFare plans **one recorded trip on one date**. That proves the engine but is not useful to any other traveller. A complete product needs:

1. **Real timetables.** Public GTFS exists for Hyderabad Metro (official, redistributable with attribution per Transitland) and for BMTC buses (unofficial dataset from the Namma BMTC app; licence unclear). Intercity buses (TGSRTC, KSRTC, private operators) have **no open feed**.
2. **Therefore the right product shape:** the traveller enters the bus they booked (operator, boarding point, departure, expected arrival). DoorFare plans the first mile and last mile around that ticket from public timetables, and answers "arriving early / late / running late" in real time. This matches how people actually travel this corridor and needs no scraping.

Downloading those datasets is a data-rights decision for the owner (see `docs/needs-user-review.md`). Until then the recorded trip remains the demo data.

## Changes made from this audit

- UI rebuilt around the Keep/Reframe verdicts (seconds hidden with conservative rounding, score cut, delay lab → "Running late?", chat → dock, developer details hidden).
- Provider config simplified: an API key selects a cloud model directly (owner's decision, 2026-12-22).

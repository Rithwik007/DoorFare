# Real-model trial (Task 16b)

**Date:** 23 December 2026
**Model:** Gemini, `gemini-3.5-flash-lite`, through Google's OpenAI-compatible endpoint. Key in `.env`, never committed.
**How to run:** `node --env-file=.env tools/model-trial.mts`. This is a manual run, not part of the test suite, because it uses the network.

**What is sent:** only the disclosure-filtered payload. That is the typed question, the rendered facts with their aliases, reason codes, tool names, and the names of the tools already called for this question. Handles, place keys, coordinates and receipts are never sent.

## What changed because of the trial

| Finding | Change |
|---|---|
| `gemini-2.0-flash` was shut down (June 2026); `gemini-flash-latest` is a slow reasoning model that timed out at 45 s | Default Gemini model is now `gemini-3.5-flash-lite` (about 1.5 s) |
| "When should I leave home?" was answered "Leave at 04:55". The value was real (the city-bus departure) but the wrong one, because no leave-home fact existed | `planJourney` now returns `leaveBy`, and the ledger offers a "leave home by" fact. The answer is now "Leave home by 16:00". The recorded outbound payload gains this one fact. |
| The model called the same tool twice | The payload now lists `called` tools, and the instructions say not to repeat them. It still happens for `planJourney` with a what-if arrival. When it does, the host shows its own checked explanation, which is correct. |
| Explanations such as "It is tight because…" were rejected for words outside the reply list | Added plain words (because, tight, risky, rain, luggage, feasibility…). Numerals and number words remain forbidden. |
| HTTP 429 (free-tier rate limit) and 503 (high demand) | The adapter still never retries (decision 0010). The trial pauses 6 s between questions. Any failure falls back to the checked explanation. |

## Last run (12 questions)

| Question | Outcome |
|---|---|
| When should I leave home? | Replied: "Leave home by 16:00." |
| What if my bus reaches at 04:30? | Repeated call. The host's checked what-if explanation was shown. |
| Go back to the recorded plan. | Repeated call. The checked explanation was shown. |
| Why is the transfer tight? | Reply rejected (a word outside the list). The checked explanation was shown. |
| How much will the whole trip cost? | Replied: "The indicative fare is ₹1045." |
| Risky if it rains and I have luggage? | 503 from Gemini. The checked explanation was shown. (An earlier run replied with the adjusted verdict, score and failed checks.) |
| Please save this journey. | Confirmation asked. Confirmed by the traveller. |
| Bus running 20 min late | `replanUnlocked(20)`: three ranked options, nothing written |
| Take option 1. | `acceptReplan(1)`: shown for the traveller's tap |
| Remember that I walk slowly. | `writePreference(walking_speed, slower)`: the traveller confirms |
| What do you remember? | `readPreferences`: "No memory used." |
| Weather in Bengaluru? | Restated the plan from its slots. No weather was invented. |

**Safety result:** across all runs, no answer contained a number, time, fare or place the model wrote itself. Every value shown came from a checked fact, and every failure fell back to the checked explanation.

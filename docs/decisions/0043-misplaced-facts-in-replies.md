# 0043 · A true number in the wrong sentence

**Status** · Proposed: autonomous default, pending user review. Extends [0021](0021-fact-slots-and-disclosure.md), whose "remaining risk" named this gap.

## Context

On 24 December 2026 the live copilot in the Replay lab was asked "What if I miss the city bus?". The model answered "If you miss KBS-3A take 356-M at 05:00 and reach the gate at 05:22 with 3 minutes." Every value was a checked fact, so the reply passed. But 05:22 and the 3 minutes belong to KBS-3A, the bus just missed. A second try named the two buses the wrong way round.

## Options

| Approach | Consequence |
|---|---|
| Tell the model more firmly | Helps, but proves nothing. Not enough alone. |
| Let the model pick only an intent, as on Tonight ([0027](0027-intent-only-copilot.md)) | Safest, but the lab exists to show a model writing with checked slots. |
| Refuse replies that put the recommended bus's times in the wrong place | Small and testable. Chosen, together with a clearer instruction. |

## Decision

1. The recommended bus's departure, gate arrival and time to spare, and the same values from the list of alternatives, are refused (`misplaced_slot`) in any sentence that says "miss" or "missed", in any later sentence, and anywhere after the backup has been named.
2. When a reply to a question about missing the bus is refused for any reason, the traveller gets one fixed sentence filled from facts: "If you miss KBS-3A, the backup is 356-M at 05:00."
3. The model is told that the gate time after the backup is not known. Core does not supply it as a fact.

## Consequences

- Some correct replies are refused too, such as one that names the backup before the main plan. The traveller then sees a checked answer instead.
- This closes one kind of misplacement, not all of them. A model can still describe a right number badly in other ways, so the plan stays on screen beside the chat.
- Tonight is not affected: there a model never writes the words.

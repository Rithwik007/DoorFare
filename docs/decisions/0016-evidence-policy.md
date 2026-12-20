# 0016 · Evidence age and indicative fares

**Status** · Applied to the offline checker in Task 10, 21 December 2026. No checkout verifier or new evidence source is authorised.

## Which times participate?

The caller groups readings for one comparable event. [D07 and D09](0002-domain-rules.md) and [R28](../01-Requirements.md) govern the bound and age. Only the recorded pairing has sample approval. An edited scenario cannot be submitted as evidence. Resolve a required arrival to the latest usable reading and a departure to the earliest. Keep original service days, including after midnight.

A caller may supply an inclusive maximum age. Exclude a known age only when it exceeds the limit. Retain every reading with its inclusion flag. An unknown age remains eligible for schedule comparison and visibly unknown, even with a limit. It cannot satisfy a requirement for demonstrated freshness. Without that distinction both recorded schedules would disappear when the evaluation instant is absent. No maximum is implicit. Revisit eligibility if a policy requires a positive freshness guarantee.

Report the spread of the usable readings only. One usable instant has zero spread. No usable reading yields a null bound and spread. Repeated equal evidence from one source cannot establish independent agreement. The unknown MGBS reporting cutoff has no reading. The terminal walk alone cannot establish safe boarding.

## What counts as verified?

[The blueprint decision rule](../blueprint/03-tools-and-orchestrator.md#rules-behind-the-checker), [0008](0008-neuro-symbolic-direction.md), R29 and D08 require matching approved proof. The replay contains none. A three-way split into verified, estimated and unpriced would lose exact indicative amounts. Keep an explicit `indicative` class for exact published, scheduled or observed amounts. A walk with no cost component is `not_applicable`. Explicit missing amounts are `unpriced`. Only supplied intervals are `estimated_range`, including equal endpoints.

The listing contributes 97,000 paise to the indicative sum. The other two fares are also indicative. Removing 3,500 paise reduces 104,500 to a 101,000 paise subtotal. Neither journey has a verified total. Return null for an empty price group. Only an explicit amount can supply a zero. Coverage of every required component does not verify checkout or availability.

[D35–D36 and D42](0006-first-journey-calculation.md) put the observation beside the journey. Link it only to a unique matching source and unchanged component name, basis and amount. Ambiguous or missing links give unknown age. Compute age from the observation and supplied evaluation via core. Never infer price age from departure time.

**Revisit** when a proof issuer and a matching rule for a particular journey revision, leg, service, price and scope are approved. Until then the public ledger takes no verification flags. An internal aggregation test uses preclassified synthetic components solely to exercise verified and range arithmetic. This supplies no authority to approve a price.

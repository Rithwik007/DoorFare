# Core and tool gaps (no workaround taken)

1. **Leg aliases carry no mode label to the model.** The ledger exposes `travel mode` facts whose provider value is an alias (`leg_a`…), so a model can choose a leg to lock only by position. Needs a quotable per-leg label in the ledger (orchestrator change, not core). Target: before Task 16b real-model trial.
2. **Atomic multi-leg replacement and activation** need decision 0014 (core change), planned at Task 19.

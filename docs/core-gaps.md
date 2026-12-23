# Core and tool gaps (no workaround taken)

1. **(Resolved by 0023)** Leg aliases carry no mode label to the model. The ledger exposes `travel mode` facts whose provider value is an alias (`leg_a`…), so a model can choose a leg to lock only by position. Needs a quotable per-leg label in the ledger (orchestrator change, not core). Target: before Task 16b real-model trial.
2. **(Resolved by 0014)** Atomic multi-leg replacement and activation.
3. **(Resolved by 0014)** `clockText` is exported; the recovery view uses it.
4. **Open.** The checker's transfer screening only matches the recorded legs, so a recovered journey shows no feasibility or delay gauge for the moved connection.

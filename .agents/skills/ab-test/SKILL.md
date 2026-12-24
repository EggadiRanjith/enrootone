---
name: ab-test
description: >-
  Use when the user invokes /ab-test or asks to review active A/B tests, evaluate
  72h cohort results, crown winning rules into learnings, or start a new controlled experiment.
---

# `/ab-test` — EnrootOne Controlled Experiment Lab

Design, monitor, and graduate 1-variable growth experiments cleanly without cherry-picking lucky outliers.

## Steps
1. Read [ab-testing-rubric.md](../growth/references/ab-testing-rubric.md), [experiments.json](../../../data/growth/experiments.json), and [learnings.json](../../../data/growth/learnings.json).
2. Run `npm run growth` so active A/B cohorts get updated `24h / 72h / 7d` checkpoints in [history.json](../../../data/growth/history.json) and fresh `snapshot.experiments` evaluations.
3. For each active experiment:
   - Report settled counts per variant (`>= 72h` old vs. `minSamplePerVariant`).
   - Compare **median** views/reach, `medianAvgWatchMs`, `medianSharesPer1kReach`, and `medianSavesPer1kReach`.
   - Only nominate a winner when both arms meet the sample floor and lift is `>= 15%` with `status: "ok"`.
4. With user sign-off:
   - Promote validated winners into [learnings.json](../../../data/growth/learnings.json) (which [reach_router.mjs](../../../src/automation/reach_router.mjs) uses in ranking), **or**
   - Register 1–2 new single-variable tests in [experiments.json](../../../data/growth/experiments.json).

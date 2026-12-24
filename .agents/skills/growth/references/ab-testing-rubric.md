# EnrootOne A/B Testing & Learning Promotion Rubric

Never guess winners from 1 or 2 posts. Use this rubric in **Stage 4** and **Stage 6**.

## 1. Rules for Every Controlled Test
1. **Change ONLY ONE variable** per experiment (e.g., masthead visibility OR clip duration OR headline hook style — never all three at once).
2. **Equal content pool:** Compare comparable stories within the same channel (`telugu` OR `india`) and format (`ig_reel`, `fb_reel`, `ig_carousel`, `yt_short`). Never put all cinema viral clips in Variant A and all dry government press notes in Variant B.
3. **Minimum sample & wait gate:**
   - Default `minSamplePerVariant: 5` (recommended `7–10` for noisy Reels feeds).
   - Default `minSettleHours: 72` so delayed Day 2–3 algorithmic pushes are counted fairly.
4. **Use Median, Never Mean:** One accidental outlier spike distorts averages; `evaluateExperiments` in `growth_snapshot.mjs` compares **median** views/reach, `medianAvgWatchMs`, `medianSharesPer1kReach`, and `medianSavesPer1kReach`.

## 2. Schema for `data/growth/experiments.json`
```json
{
  "id": "exp-telugu-reel-masthead-01",
  "name": "Telugu Incident Reels: Clean Video vs Category Masthead",
  "status": "active",
  "channelId": "telugu",
  "metricSlot": "ig_reel",
  "variable": "showCategoryMasthead",
  "hypothesis": "Hiding the large Perandory title on raw incident/human clips lifts 3s hold and median views by >= 20%.",
  "minSamplePerVariant": 5,
  "minSettleHours": 72,
  "variants": {
    "A_clean_no_masthead": ["s_abc123", "s_def456"],
    "B_with_masthead": ["s_ghi789", "s_jkl012"]
  },
  "createdAt": "2026-12-25T00:00:00.000Z"
}
```

## 3. Winning & Promotion Criteria (`data/growth/learnings.json`)
- Promote a rule to `learnings.json` only when:
  1. Both variants have `settledPosts >= minSamplePerVariant`, **and**
  2. One variant beats the other by **`>= 15%` median lift** on the primary format metric **without hurting** watch time or share/save rate, **and**
  3. All underlying API fetches reported `status: "ok"`.
- If lift is `< 15%`, mark the experiment `"inconclusive_or_tie"` and move to a higher-impact variable (e.g., first-2-second opening hook or clip trimming).

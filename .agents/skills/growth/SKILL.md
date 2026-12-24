---
name: growth
description: >-
  Use this skill when the user invokes /growth or asks for a full 6-stage research,
  insights, A/B testing, queue optimization, and 1M-follower roadmap review across
  EnrootOne Telugu and India channels on Instagram, Facebook, and YouTube Shorts.
---

# EnrootOne Agentic Research & Growth System

Run the **6-stage closed loop** below strictly in order whenever reviewing performance or boosting upcoming posts. Do not skip Stage 1 or guess metrics from memory.

## Stage 1 — Gather Truth (`npm run growth`)
1. Check whether local `.env` exists and which Meta / YouTube / Google Sheet keys are populated (without printing secret values).
2. Run [growth_snapshot.mjs](../../../scripts/growth_snapshot.mjs):
   - Default fast incremental check (last 7 days + active A/B cohorts + unsettled `<14d` posts + Google Sheet `READY` queue):
     `npm run growth` (requires outbound network access if outside sandbox).
   - Full 30-day refresh (first run, or when explicitly requested):
     `npm run growth:full`
3. Inspect `out/growth-snapshot.json` along with [history.json](../../../data/growth/history.json), [experiments.json](../../../data/growth/experiments.json), and [learnings.json](../../../data/growth/learnings.json).
4. **Truth Gate:** Flag any `status: "unavailable"` API errors or missing scopes (e.g., `yt-analytics.readonly`, `read_insights`, empty `locationPageIds`) separately from measured `0` views.

## Stage 2 — Deep Research & Pattern Comparison
1. Compare **top 20% performers vs. bottom 20% posts** per channel (`telugu`, `india`) and per format (`ig_reel`, `ig_carousel`, `fb_reel`, `fb_feed`, `yt_short`).
2. Identify signals across:
   - Headline length & curiosity trigger vs. neutral statement
   - Masthead shown vs. omitted on video Reels
   - Duration / `avgWatchMs` / `averageViewPercentage`
   - `Shares + Saves` per 1,000 reach (virality velocity) and `Comments` (FB reach driver)
   - Publish time (`istHour`), beat (`beat`), and city/geo match (`geo`)
3. Consult [platform-algorithms.md](./references/platform-algorithms.md) for format benchmarks.
4. For important upcoming `READY` stories in the queue, optionally run web research (or delegate read-only angle lookup) to see how top public discussions are framing the story right now — find the sharpest curiosity angle that stays strictly factual.

## Stage 3 — Root-Cause Classification
Assign every stalled or zero-view cohort to one explicit bottleneck before proposing changes:
- **A. Delivery / API / Tech Defect:** Missing OAuth scope, failed container/status, invalid location ID, or unreadable framing/font.
- **B. Format Mismatch:** Raw visual clip handled as static slide, or dense text data squeezed into a Reel without visual motion.
- **C. First-2-Second Hook Failure:** Slow intro seconds (`0–3s`), weak Slide-1 headline, or generic caption lacking share/save triggers.
- **D. Cadence / Timing Drag:** Posting low-share wire filler that dilutes Page trust or clustering posts too tightly off-peak.

## Stage 4 — Formulate Boost Plan & Controlled A/B Tests
1. Read [ab-testing-rubric.md](./references/ab-testing-rubric.md) and [viral-hook-patterns.md](./references/viral-hook-patterns.md).
2. Evaluate any active tests already reported in `snapshot.experiments`:
   - Only judge once `settledPosts >= minSamplePerVariant` (default `5` posts `>= 72h` old per arm).
   - Compare **median views/reach, watch time, and shares/saves per 1k reach** — never judge from one viral outlier.
3. Propose at most **1–2 active A/B tests** (1 changed variable per cohort) + specific fixes across **all formats**:
   - **Reels / Shorts:** Hook framing, opening seconds, masthead policy (`true` vs `false`), target duration band, custom thumbnail / first-frame clarity.
   - **IG Carousels:** Stronger Slide-1 curiosity gap + highlighted statistic + Slide-2 swipe tension.
   - **FB Single Photo:** Punchy top-2-line hook + discussion-provoking `first_comment` prompt (excluding `STRICT_FACTUAL` beats).
4. Score `queue.readyCandidates` from `out/growth-snapshot.json` and suggest exact headline, caption, and format (`REEL_AND_SHORT` vs. `CAROUSEL_AND_FB_PHOTO` vs. `SKIP_OR_HOLD`) upgrades right in chat for user sign-off.

## Stage 5 — Dry-Run & Visual Self-Verification Gate
- Before recommending any visual/config edit to live automation:
  - Run `npm run dry-run -- --channel=<telugu|india>` or `--mode=video --dry-run` on representative sample stories and inspect rendered PNG/MP4 frames directly with file/image tools to verify Telugu legibility, safe margins, contrast, and clean center focus.
- Present concrete recommendations clearly to the user and **wait for approval** before changing configs, workflows, or publishing anything live.

## Stage 6 — Persistent Memory Writeback
After user review/confirmation:
1. Log newly approved A/B cohorts into [experiments.json](../../../data/growth/experiments.json).
2. Promote validated winners (`>= 15%` median lift across `>= 5` settled posts per variant) into [learnings.json](../../../data/growth/learnings.json) with channel, format, evidence summary, and date.
3. Keep `history.json` checkpoints (`24h` → `72h` → `7d` → `30d`) synced on subsequent snapshots so long-term memory outlives the 72h state rotation in `data/state/*.json`.

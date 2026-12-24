# EnrootOne Cross-Platform Algorithm Signals & Benchmarks

Use this guide in **Stage 2** and **Stage 4** to diagnose performance accurately by format rather than applying identical advice to IG, FB, and YouTube.

## 1. Instagram Reels (`1080×1920`, `ig_reel`)
- **Primary non-follower reach levers (in priority order):**
  1. **3-Second Hold & Watch Completion / Replays:** Avoid slow intros; center action must fill the unobstructed visual band in the first `0–2s`.
  2. **Sends per Reach (DM Shares):** News that triggers *"send this to someone who needs to know"* (policy rules, travel cancellations, local alerts, astonishing moments) expands non-follower explore distribution fastest.
  3. **Likes & Saves:** Support signal; secondary to watch time and DM sends.
- **Formatting rules:**
  - Keep center `36%–76%` visual action clear.
  - Omit big category masthead on raw CCTV/celebrity/temple clips unless Breaking/Policy (`layout_policy.mjs`).
  - Use concrete `location_id` when city is known and verified.

## 2. Instagram Carousels (`1080×1350`, `ig_carousel`)
- **Primary reach levers:**
  1. **Slide-1 Stop → Slide-2 Swipe:** Slide 1 must create an open question or stake so viewers swipe (`Slide 1 -> Slide 2`).
  2. **Saves per Reach:** Guides, exam schedules, new rules, breakdowns, budgets, and step-by-step civic benefits drive Saves.
  3. **Keyword & Topic Discovery:** Specific city + entity + category tags and descriptive Slide-1/2 alt text.
- **Dead-post watchout:** Carousels rarely spike on viral emotions alone; save them for multi-fact stories (`>= 420` chars) with clear public utility or impact.

## 3. Facebook Explicit Reels (`video_reels`, `fb_reel`)
- **Primary reach levers:**
  1. **Completion Rate & Avg Watch ms (`total_video_avg_time_watched`):** Strong audio/visual hook in seconds `0–3`.
  2. **Public Shares & Meaningful Comments:** Regional civic pride, local breakthroughs, and relatable citizen stories outperform dry press notes on Facebook.
  3. **Delivery Hygiene:** Verify `videoStatus === 'ready'` and valid `place` tagging; do not evaluate distribution if API status wasn't ready.

## 4. Facebook Single Photo Feed (`fb_feed`)
- **Primary reach levers:**
  1. **Comment velocity + Reshares:** Keep caption front-loaded (hook in first 2 lines before `See more`), 1–3 focused hashtags max (never IG hashtag blocks), and zero inline URLs inside post copy.
  2. **Account-average protection:** Too many 0-engagement wire posts weaken subsequent Page reach. Hold weak filler from FB Feed.

## 5. YouTube Shorts (`9:16`, `yt_short`)
- **Primary reach levers:**
  1. **Viewed vs. Swiped Away (`> 70%` Viewed goal):** Seconds `0–2` decide Shorts feed push. Trim silent lead-ins cleanly.
  2. **Average % Viewed (`>= 95–110%` on tight clips):** Tight `12–34s` edits beat dragged `55s` raw clips on Shorts unless suspense builds throughout.
  3. **Browse/Search Title (`<= 100 chars`):** Put specific city/entity + crisp curiosity payoff before `#Shorts`.
  4. **Telemetry requirement:** Requires `youtube.readonly` + `yt-analytics.readonly` OAuth scopes to see `averageViewPercentage` and `subscribersGained`.

## Stage Roadmap Targets (Honest Benchmarks)
- **Stage 1 (0 → Baseline 1k–10k views/Reel):** Zero broken uploads/scopes, eliminate `0–3s` dead intros, attach verified city geo-tags, match visual stories strictly to Reels/Shorts and data explainers to Carousels.
- **Stage 2 (10k → 100k followers):** Lift median `shares / 1k reach` and `avgViewPercentage` via 1-variable A/B tests; kill lowest-retention categories.
- **Stage 3 (100k → 1M followers):** Double down on recurring signature franchises (named local/national angles viewers recognize immediately) across `telugu` and `india`.

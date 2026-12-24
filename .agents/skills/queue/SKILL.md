---
name: queue
description: >-
  Use when the user invokes /queue or asks to score, filter, format-route, or
  improve upcoming Google Sheet READY stories before EnrootOne publishes them.
---

# `/queue` — Upcoming Sheet Pre-Flight Scorer

Score upcoming `READY` rows from your Telugu and India Google Sheets and upgrade weak hooks before they post.

## Steps
1. Run `npm run growth` (or `node scripts/growth_snapshot.mjs --days=7`) to refresh `queue.readyCandidates` in `out/growth-snapshot.json` alongside proven rules in [learnings.json](../../../data/growth/learnings.json).
2. Check channel configs ([telugu.json](../../../config/channels/telugu.json), [india.json](../../../config/channels/india.json)) and present scored `A / B / C` candidates with:
   - Reach score (`0–100`) & recommended format (`REEL_AND_SHORT`, `CAROUSEL_AND_FB_PHOTO`, or `SKIP_OR_HOLD`)
   - Concrete weaknesses (flat headline, missing city/number anchor, text `< 420` chars for Carousel, slow opening clip risk)
3. Consult [viral-hook-patterns.md](../growth/references/viral-hook-patterns.md) and draft improved **Telugu / English headlines**, **IG/FB captions**, and **first comments** for every `B`/`C` candidate (respecting `STRICT_FACTUAL` rules on tragic/court beats).
4. Optionally run a local `--dry-run` preview on any rewritten story the user picks — never auto-publish or alter Sheets without user confirmation.

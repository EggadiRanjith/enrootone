---
name: audit
description: >-
  Use when the user invokes /audit or asks to check recent 7-day or 30-day reach,
  diagnose 0-view posts, or compare winning vs. failing posts across Instagram,
  Facebook, and YouTube Shorts.
---

# `/audit` — EnrootOne Performance & Zero-View Doctor

Run a fast, evidence-only insights and bottleneck audit across `telugu` and `india`.

## Steps
1. Check whether `.env` exists (never print secret values).
2. Run the telemetry collector:
   - Default quick audit (7d + unsettled/active A/B posts + READY queue): `npm run growth`
   - Deep 30-day audit (when user asks for `30d` or `full`): `npm run growth:full`
3. Inspect `out/growth-snapshot.json` and [history.json](../../../data/growth/history.json).
4. **Truth Gate:** List `status: "unavailable"` API/permission gaps separately from measured `views: 0`.
5. Consult [platform-algorithms.md](../growth/references/platform-algorithms.md) and break results cleanly by:
   - Format (`ig_reel`, `ig_carousel`, `fb_reel`, `fb_feed`, `yt_short`)
   - Top 20% winners vs. bottom posts (noting category, clip length, masthead status, beat, and `istHour`)
   - Root cause (`Delivery/Scope Bug` vs `Format Mismatch` vs `0–3s Hook` vs `Timing/Dilution`)
6. Close with top 3 highest-leverage next actions and wait for user approval before modifying any config.

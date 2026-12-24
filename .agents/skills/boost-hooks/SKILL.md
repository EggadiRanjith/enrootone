---
name: boost-hooks
description: >-
  Use when the user invokes /boost-hooks or pastes a news story, headline, or video clip
  asking for higher-virality Telugu or English hooks, captions, Shorts titles, or angles.
---

# `/boost-hooks` — Multi-Platform Viral Hook & Angle Generator

Turn any raw news item or video topic into tailored high-retention packages across all formats.

## Steps
1. Read [viral-hook-patterns.md](../growth/references/viral-hook-patterns.md) and [platform-algorithms.md](../growth/references/platform-algorithms.md), plus check active winning patterns in [learnings.json](../../../data/growth/learnings.json).
2. Classify tone first using [story_formatter.mjs](../../../src/automation/story_formatter.mjs) rules:
   - If tragic, fatal, court verdict, or disaster (`STRICT_FACTUAL`): zero hype, emojis, clickbait, or poll questions.
3. When helpful on major developing news, optionally check live search curiosity framing (`search_web`) so the hook captures real public questions without inventing unverified facts.
4. Output a crisp side-by-side pack for the target channel (`telugu` or `india`):
   - **IG Carousel Slide 1 Headline** (fits mobile bounds + strong Red-highlight phrase)
   - **Reels / Shorts `0–2s` Hook Angle & Masthead Decision** (`show` on Breaking/Policy vs. `hide` on raw viral/CCTV)
   - **Facebook Discussion Caption + `first_comment` Question** (if non-sensitive)
   - **YouTube Shorts Title** (`<= 100` chars with city/entity + `#Shorts`)

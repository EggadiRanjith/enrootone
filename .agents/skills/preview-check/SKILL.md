---
name: preview-check
description: >-
  Use when the user invokes /preview-check or asks to render local Carousel PNGs or
  Video Reel dry-runs and inspect visuals for typography, contrast, or layout bugs.
---

# `/preview-check` — Local Dry-Run & Visual Inspector

Render safe offline/local previews and inspect actual output images before publishing.

## Steps
1. Confirm target channel (`telugu` or `india`) and format (`carousel` or `video`).
2. Run local dry-run without touching IG/FB/YT:
   - Carousel: `npm run dry-run -- --channel=<telugu|india>`
   - Video Reel: `node scripts/autopost.mjs --channel=<telugu|india> --mode=video --dry-run`
3. Locate rendered outputs inside `out/` (e.g., `out/<channel>/.../slide-01.png`, `slide-02.png`, or MP4 clip frames) and inspect PNGs directly with `read_file`.
4. Verify against EnrootOne visual standards:
   - `telugu`: bundled `Anek Telugu` / `Noto Sans Telugu` glyph crispness, zero clipping or overlapping boxes.
   - `india`: `Perandory` masthead alignment + `Playfair Display` headline contrast & safe zones.
   - Video Reels: edge-to-edge `9:16` center focus clarity (`top >= 164px`, `bottom >= 298px`, `right >= 124px` clear of phone UI overlays).
5. Report pass/fail findings with exact file paths and only suggest edits with user confirmation.

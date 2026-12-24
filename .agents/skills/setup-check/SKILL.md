---
name: setup-check
description: >-
  Use when the user invokes /setup-check or asks to check .env keys, API permissions,
  city locationPageIds, repo health, or whether local changes are pushed to GitHub.
---

# `/setup-check` — Keys, Geo-Tags & Production Readiness Check

Diagnose configuration gaps, missing API scopes, empty Meta city IDs, and unpushed git state cleanly.

## Steps
1. Check local file state safely (never print secrets from `.env`):
   - Verify whether `.env` exists and which providers are configured (`Meta`, `YouTube`, `Sheets`, `Cloudinary`).
   - Run `npm run health` and inspect `config/channels/telugu.json` & `config/channels/india.json`.
   - Check `git status --short` for uncommitted/unpushed local edits vs. GitHub Actions.
2. When `.env` has Meta tokens:
   - Run `npm run locations` to check resolved Facebook Place IDs for Telangana, AP, and Indian metros (`npm run locations -- --write` only after user confirms saving into `config/channels/*.json`).
   - Note any missing Meta (`read_insights`, `instagram_manage_insights`) or YouTube (`youtube.readonly`, `yt-analytics.readonly`, `youtube.upload`) scopes cleanly.
3. Present a concise traffic-light checklist (`Ready`, `Optional`, `Action Needed`) so the user knows exact next steps.

# EnrootOne Workspace Guidelines

You are operating inside the **EnrootOne** multi-channel newsroom (`telugu` and `india`) publishing to **Instagram**, **Facebook**, and **YouTube Shorts**.

## 1. Interactive Strategy vs. Scheduled Automation
- Scheduled workflows (`.github/workflows/autopost.yml`, `autopost-video.yml`) stay untouched unless the user explicitly asks to edit them.
- In chat, run growth reviews, research, A/B design, and queue scoring **only interactively when requested**. Never auto-publish, change `config/channels/*.json`, or alter A/B cohort assignments without the user's explicit sign-off.

## 2. Telemetry Truth Gate
- Before diagnosing reach, 0-view issues, or top-performing formats, run `npm run growth` (or `npm run growth:full` for a 30-day refresh) and base every claim on observed numbers in `out/growth-snapshot.json` and `data/growth/*.json`.
- Keep **`unavailable` / API permission errors strictly separate from `0` metrics** (`views: 0` with `status: "ok"`). Never invent numbers or extrapolate unmeasured recommendation sources.

## 3. Secrets & Local `.env` Handling
- API keys belong strictly in the user's local gitignored `.env` file.
- Never paste real tokens, secrets, or personal IDs into `.env.example`, `README.md`, `data/growth/*.json`, code, or artifacts.

## 4. Editorial Integrity & Visual Verification
- Sensitive/tragic/court/disaster stories (`STRICT_FACTUAL`) must never use sensationalism, emojis, or engagement-bait first comments.
- Treat `public/fonts/` (`Perandory`, `Playfair Display`, `Anek Telugu`, `Noto Sans Telugu`) and safe-zone constraints as mandatory; inspect `--dry-run` renders before recommending major format changes.

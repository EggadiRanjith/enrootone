# EnrootOne — Zero-Touch Instagram & Facebook Auto-Poster

This folder runs your exact editorial design engine (`engine/renderer.js`, `engine/matcher.js`, and 18 flagship templates) headlessly on a free **GitHub Actions** schedule (`every 2 hours`), so your static website can stay hosted on GitHub Pages / Google Studio while fresh carousels run automatically across active verticals (`channels/registry.json`).

---

## How the Pipeline Works

1. **Fetch & Cross-Run Deduplicate (`automation/lib/collect.mjs`)**: Pulls full-text RSS feeds configured in `channels/<id>.json`, drops stale items older than `36h` (`MAX_STORY_AGE_HOURS`), strips multi-escaped HTML, deduplicates against both previous runs (`data/state/<id>.json`, `data/pending/<id>.json`, capped retries) and cross-outlet similar titles, and filters out tiny or unsuitable photos.
2. **Lean OpenAI / Gemini Polish + Fact Guard (`automation/lib/ai_polish.mjs`)**:
   - **Optional** (`OPENAI_API_KEY` with `gpt-4o-mini` by default, and/or `GEMINI_API_KEY` as fallback).
   - **Minimal Token Design (~400–550 tokens/post):** AI only generates the cover `headline`, cover `summary`, and `socialCaption` (`max_tokens: 260`), keeping Slides 2–N rendered from full verified RSS paragraphs via `matcher.js` so internal story pages never bloat cost or hallucinate.
   - Uses beat-aware tone gating (`STRICT_FACTUAL` vs `ENGAGING_HUMAN` vs `CLEAR_EDITORIAL`) and verifies all multi-digit numbers match the RSS source cleanly. Optional `AI_SKIP_SENSITIVE=true` spends `0` tokens on accident/crime beats. If AI hits quota or hallucinates a figure, falls back seamlessly to non-AI `matcher.js`.
3. **Pre-Publish Gatekeeper & Failure Checks (`automation/lib/gatekeeper.mjs`, `automation/scripts/autopost.mjs`)**:
   - **Mandatory Quality & PNG Gate:** Every run validates zero leaked HTML tags (`<p`, `<a`, `href=`), zero placeholder text, valid `>= 2` slide structure with Credits strictly on the final slide, blocked keyword filter (`GATE_BLOCK_WORDS`), and real PNG header/size verification (`>= 15 KB`) before uploading anything.
   - **Approval Gate Options:**
     - `REQUIRE_APPROVAL=true`: Holds every verified post in `pending.json` (and optionally sends a Telegram preview alert) until you approve it (`--approve=<story_id>` or GitHub Actions `approve_id` input).
     - `HOLD_SENSITIVE=true`: Auto-posts civic/welfare/metro/sports stories while holding sensitive crime/accident/outbreak stories for manual approval.
   - **Strict Failure Checks:** Validates Meta/Cloudinary credentials upfront before uploading, tracks per-platform errors (`instagramError` / `facebookError` in `state.json -> failed`), and exits non-zero on failure so GitHub Actions notifies you immediately.
4. **Headless `1080 × 1920` PNG Rendering (`render_carousel.mjs`)**: Launches one shared Playwright Chromium session per batch against your exact `engine.js` canvas renderer.
5. **Instagram & Facebook Publish + Auto-Cleanup (`meta_publisher.mjs`, `storage_host.mjs`)**:
   - Uploads temporary PNGs to free Cloudinary, publishes your **Instagram Carousel** + **Facebook Multi-Photo Post**, then **immediately deletes** both temporary Cloudinary assets and local PNG files to keep space free.

---

## Free Setup (GitHub Repository Secrets)

Go to **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Required? | Where to get it (Free) |
|---|---|---|
| `META_PAGE_ACCESS_TOKEN` | Yes (to post) | Meta Developer App -> Graph API Explorer (Page + IG publish permissions: `pages_manage_posts`, `instagram_content_publish`, `instagram_basic`) |
| `META_IG_USER_ID` | For Instagram | Your Instagram Business Account ID linked to your Facebook Page |
| `META_FB_PAGE_ID` | For Facebook | Your Facebook Page ID |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes for Instagram | Free [Cloudinary](https://cloudinary.com/) account (25 GB free; uploaded slides are auto-deleted seconds after Meta publishes) |
| `OPENAI_API_KEY` | Optional | OpenAI API key (`gpt-4o-mini` lean mode, ~400–550 tokens/post) |
| `GEMINI_API_KEY` | Optional | Free key from [Google AI Studio](https://aistudio.google.com/apikey) (used alone or as fallback) |

---

## Local Testing (`Dry-Run`)

```bash
cd automation
npm install
npx playwright install chromium
node scripts/autopost.mjs --dry-run
```

Generated PNG slides + `caption.txt` for inspection are saved under `automation/out/<story_id>/` (gitignored).

# EnrootOne

Zero-touch multi-channel newsroom rendering & publishing automation for **`enrootone.telugu.news`** (`telugu`) and **`enrootone.india.news`** (`india`).

## Directory Structure

```text
├── .agents/skills/          # Chat slash agents (/growth, /audit, /queue, /ab-test, /boost-hooks, /preview-check, /setup-check)
├── .github/workflows/       # Scheduled IG/FB Carousel, Video Reels, Insights & GitHub Pages workflows
├── config/channels/         # Independent channel configs (`telugu.json`, `india.json`)
├── data/
│   ├── growth/              # Cross-chat growth history, active A/B experiments & proven learnings
│   ├── pending/             # Gatekeeper holds awaiting Admin approval
│   └── state/               # Seen, published, and failed ledgers per channel & mode
├── public/                  # Static website (`index`, `admin`, `preview`, `privacy`, `data-deletion`), CSS & bundled fonts
├── scripts/                 # CLI runners (`autopost.mjs`, `growth_snapshot.mjs`, `resolve_meta_locations.mjs`, `fetch_insights.mjs`, `meta_diagnostics.mjs`, `health_check.mjs`, `build_pages.mjs`)
├── src/
│   ├── automation/          # Sheet collector, story formatter, reach router, quality gate, renderers & Meta/YouTube publishers
│   ├── engine/              # Fixed `post-001` carousel canvas renderer, design tokens & editorial engine
│   ├── integrations/relay/  # Google Apps Script Sheet API & auto-archiver (`Code.gs`)
│   ├── video/               # Remotion 9:16 center-focused Cinema Reel composition (`NewsReelComposition.jsx`, `layout_policy.mjs`)
│   └── web/                 # Client controllers for Admin Center (`admin.js`) and Carousel Preview (`preview.js`)
├── tests/                   # Offline verification suite (`automation.test.mjs`)
├── .env.example             # Local environment configuration template
├── GEMINI.md                # Workspace telemetry, security & editorial rules
└── package.json             # Scripts (`test`, `health`, `growth`, `growth:full`, `locations`, `dry-run`, `post`, `build:pages`)
```

## Quick Commands

```bash
npm ci
npx playwright install chromium

npm test                                      # Run offline test suite
npm run health -- --live --save               # Probe Sheet READY queue & config health
npm run growth                                # Fast 7-day insights + Sheet queue score (reads .env)
npm run growth:full                           # Deep 30-day insights refresh
npm run locations -- --write                  # Resolve Meta city Place IDs from .env
npm run dry-run -- --channel=telugu           # Render Carousel PNGs locally without publishing
node scripts/autopost.mjs --channel=india --mode=video --dry-run
npm run build:pages                           # Build `_site/` for GitHub Pages
```

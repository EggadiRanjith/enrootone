# EnrootOne

Editorial newsroom automation & multi-channel carousel engine (`EnrootOne` on web; `enrootone.<vertical>.news` across automated social channels).

## Directory Structure

```text
├── .github/workflows/       # GitHub Actions (autopost schedule + GitHub Pages deploy)
├── config/
│   └── channels/            # Channel registry + per-vertical RSS & brand configs (ts-ap, india, usa, world)
│       └── niches/          # Starter blueprints for future verticals (finance.template.json, health.template.json)
├── data/
│   ├── pending/             # Gatekeeper holds awaiting manual approval (when REQUIRE_APPROVAL=true)
│   └── state/               # Seen, published & failed story ledgers per channel
├── public/                  # Static website & studio pages (index, admin, desk, templates, card) + CSS
├── scripts/                 # CLI runners (`autopost.mjs`, `inspect.mjs`, `build_pages.mjs`)
├── src/
│   ├── automation/          # Collector, Lean OpenAI/Gemini polish, gatekeeper, Playwright renderer & Meta API
│   ├── engine/              # Shared 1080×1920 canvas renderer, story matcher, media filter & 18 presets
│   ├── integrations/        # Optional Google Apps Script CORS RSS relay (`relay/Code.gs`)
│   └── studio/              # Client controllers for admin, desk, gallery, and standalone card views
├── tests/                   # Automated verification suite (`automation.test.mjs`)
├── .env.example             # Local environment configuration template
└── package.json             # Root scripts (`test`, `inspect`, `dry-run`, `post`, `build:pages`)
```

## Quick Commands

```bash
npm install
npx playwright install chromium

npm test                                # Run offline collector, matcher, gatekeeper & niche tests
npm run inspect -- --live --save        # Probe live RSS feeds, image suitability & slide density
npm run dry-run -- --channel=usa        # Render real 1080x1920 PNG slides locally into ./out/
npm run build:pages                     # Assemble clean static `_site/` artifact for GitHub Pages
```

## Expanding to a New Niche (Finance, Health, etc.)

1. Copy [finance.template.json](config/channels/niches/finance.template.json) or [health.template.json](config/channels/niches/health.template.json) to `config/channels/<niche-id>.json` and configure `postingBrand`, `preferredTemplates`, `extraAiRule`, and RSS `feeds`.
2. Add `"<niche-id>"` to `activeChannels` in [config/channels/registry.json](config/channels/registry.json).
3. Add optional `META_PAGE_ACCESS_TOKEN_<ENV_PREFIX>`, `META_IG_USER_ID_<ENV_PREFIX>`, and `META_FB_PAGE_ID_<ENV_PREFIX>` secrets in GitHub Actions. Both the scheduler workflow and the admin dashboard load channels dynamically from `registry.json`.

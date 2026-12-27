# EnrootOne — Design Freeze Specification

**Status:** Frozen (`2026-12-27`, branch `main` base `789b703`)
**Live Domain:** `https://enrootone.podu.dev/`
**Build Command:** `npm run build:pages` → static output in `_site/` (2 editions, 40 articles, 24 scoped categories, 90 HTML files at freeze snapshot)

> Future visual changes require a reproducible defect, evidence, impact assessment, and explicit approval. Security fixes, accessibility defects, and genuine bugs may still be fixed without altering this approved design.

---

## 1. Architecture & Route Inventory
- **Universal Landing Portal:** `/` (brand hero, India & Telugu edition cards with live counts, shared hubs)
- **Independent Editions (`scripts/pages/editions.mjs`):**
  - `/in/` (India · English, `en_IN`, redirect alias `/india/` → `/in/`)
  - `/te/` (తెలుగు · TS & AP, `te_IN`, redirect alias `/telugu/` → `/te/`)
- **Per-Edition Routes:** `headlines/`, `latest/`, `explore/`, `swiper/` (image-only stories), `reels/` (redirect-only to YouTube Shorts / Instagram / Facebook Reels; zero inline iframes), `category/<slug>/`, `<article-slug>/`, `data/feed.json`, `rss.xml`
- **Shared Global Pages:** `/jobs/`, `/about.html`, `/editorial-policy.html`, `/corrections.html`, `/contact.html`, `/privacy.html`, `/terms.html`, `/data-deletion.html`, `/404.html`
- **Private Utility Pages (`noindex,nofollow`):** `/admin.html`, `/preview.html` (read repo JSON via authenticated GitHub API when connected)
- **Public `_site/` Copy Policy (`scripts/build_pages.mjs`):** Strictly `public/`, `src/web/`, `src/engine/`, and `data/web/media/` plus generated public feeds (`data/web-feed.json`, `in/data/feed.json`, `te/data/feed.json`). Internal `config/`, `data/state/`, `data/pending/`, `data/growth/`, `src/automation/`, and raw `data/web/*.json` shards are **excluded** from public output.

---

## 2. Navigation & Brand Identity
- **5-Item Primary Navigation (PC top bar + Mobile fixed bottom bar):**
  - India (`/in/`): `Home · Headlines · Latest · Swiper · Reels`
  - Telugu (`/te/`): `హోమ్ · ముఖ్యం · తాజా · కార్డులు · రీల్స్`
- **Edition Switcher:** `All · India · తెలుగు` (desktop header right, mobile menu drawer, footer)
- **Brand Assets (`public/assets/`):**
  - `logo-avatar.webp` (`128×128`, `4 KB` — `logo-avatar.png` retained as fallback): crisp reader mascot inside white circular `.brand-mark` (`36×36px` mobile / `34×34px` desktop / footer badge)
  - `logo-full.webp` (`600×380`, `16 KB` — `logo-full.png` retained as fallback): full mascot + `EnrootOne` wordmark on `About EnrootOne`
  - `favicon-32.png`, `icon-192.png`, `icon-512.png`: favicon, Apple touch icon, and PWA `site.webmanifest`

---

## 3. Color Tokens (WCAG 2.2 AA `≥ 4.5:1` Verified — `20/20 PASS`)
Defined in `public/styles/tokens.css`.

| Token | Light Mode | Dark Mode (`[data-theme="dark"]`) | Usage |
|---|---|---|---|
| `--bg` / `--paper` | `#ffffff` | `#111111` / `#171719` | Canvas and cards |
| `--surface` / `--surface-tint` | `#f3f3f1` / `#eaeae8` | `#1e1e21` / `#26262a` | Subtle panels & chips |
| `--ink` / `--soft-ink` | `#171717` / `#303030` | `#f5f5f5` / `#d4d4d8` | Primary & body text |
| `--muted` / `--subtle` | `#5f6368` / `#666666` | `#a1a1aa` / `#8b8b93` | Secondary & metadata (`≥ 4.92:1` everywhere) |
| `--accent` / `--accent-hover` | `#c42229` / `#a31b21` | `#ff575e` / `#ff777d` | Text links, eyebrows, active tabs (`≥ 5.16:1` on light tints) |
| `--accent-fill` / `--accent-fill-hover` | `#d52b32` / `#b92229` | `#d52b32` / `#b92229` | Primary CTA buttons & badges (white ink `4.98:1`) |
| `--guide` | `#0f6237` | `#4ade80` | Guide badges |
| `--line` / `--line-strong` | `#e5e5e5` / `#cfcfcf` | `#2d2d32` / `#404047` | Hairline dividers & borders |
| `--footer-bg` / `--footer-muted` | `#111111` / `#a8a8a8` | `#09090a` / `#9a9aa2` | Publication footer |

---

## 4. Typography Rules
| Role | Family | Bundled Asset | Weight | Line-Height | Tracking |
|---|---|---|---|---|---|
| English Display / Headlines | `Plus Jakarta Sans` | `public/fonts/english/plus-jakarta-sans.woff2` | `400 800` | `1.14–1.28` | `-0.015em` to `-0.028em` |
| English Body / UI | `Inter` | `public/fonts/english/inter.woff2` | `400 800` | `1.48–1.6` | normal |
| Telugu Headlines | `Noto Sans Telugu` | `public/fonts/NotoSansTelugu-Web.ttf` (`303 KB` instanced `wdth=100` `wght=400–800` Telugu subset, `unicode-range: U+0C00-0C7F, U+200C-200D, U+25CC`) | `700` | `1.44` | **`0` (mandatory)** |
| Telugu Body / Nav | `Noto Sans Telugu` | Same bundled variable font | `400–600` | `1.2` nav / `1.5+` body | **`0`** |

- **Spacing Scale:** `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-12: 48px`, `--space-16: 64px`
- **Radii:** `--radius-xs: 4px`, `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-pill: 9999px`
- **Motion:** `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, durations `140ms / 220ms / 360ms`; native scrolling only; `prefers-reduced-motion: reduce` collapses transitions to `0.01ms`.

---

## 5. Card, Media & Responsive Rules
- **Breakpoints:** Mobile-first base (`320–639px`, `14px` gutter, `86×82px` wire thumbs) → `640px+` (`20px` gutter, `112×76px` wire thumbs, 2-col card grids) → `861px+` (`52px` single-row PC header, `1240px` max width, bottom nav hidden, centered `410px` Reels frame, horizontal split Swiper card) → `960px+` (flush Hero + Briefing 2-col, 2-col wire rows with `104×72px` thumbs).
- **Fallback Cover System:** 12 luminous category-themed editorial gradients (`metro`, `economy`, `jobs`, `culture`, `cinema`, `sports`, `law`, `weather`, `health`, `politics`, `telugu`, `brand`) with frosted icon chips and corner watermarks; small thumbnails omit text to prevent truncation.
- **Reels Split Tray:** Top poster uncovered (`object-fit: contain`, centered optically balanced SVG `playIconSvg()` triangle at `(12, 12)` centroid, duplicate fallback icon/meta hidden on image-less slides); solid `#101014` tray below carries badge, headline, summary, redirect CTAs, and Like/Save/Report rail.
- **Icons:** Inline crisp stroke SVG helpers (`scripts/pages/icons.mjs`) with `.icon-btn svg, .theme-toggle svg { pointer-events: none; }` so clicks never detach the target during bubble.
- **Safety:** `sanitizeSafeHref()` enforces `https://`, `http://`, `mailto:`, or safe relative paths on external links; `escapeHtml()` escapes untrusted content; `STRICT_FACTUAL` stories suppress AdSense and hype UI.

---

## 6. Accessibility, SEO & Security Baseline at Freeze
- **Accessibility:** `20/20` WCAG 2.2 AA contrast pairs passing; skip-link first Tab stop; `.sr-only` `<h1>` on Reels + visible `<h1>` on every page (`missingH1: 0`, `multiH1: 0`); `Escape` closes drawers/search and restores trigger focus; footer links `min-height: 28px`, `.cat-tab` `min-width: 38px`; `320px` reflow `0px` overflow; `prefers-reduced-motion` verified (`1e-05s`).
- **SEO:** `90` HTML pages, `0` duplicate titles/descriptions/canonicals, `154` valid JSON-LD blocks (`0` errors), `0` unsafe `target="_blank"` links, `0` missing `alt`, `85` sitemap URLs, `40` RSS items (`23` IN, `17` TE). `hreflang` intentionally omitted because editions carry independent stories, not translations.
- **Security:** `0` secret regex hits in `_site/`, `0` exposed internal directories (`config/`, `data/state/`, `data/pending/`, `data/growth/`, `src/automation/`, raw `data/web/*.json`), `javascript:` URLs blocked.

---

## 7. Performance Results, Known Limitations & `NOT TESTED` Items
- **Slow 4G Lab Performance (Cold Cache, `1.6 Mbps / 150ms RTT / 4× CPU`, `390×844` — BEFORE → AFTER optimization):**
  - Optimization applied: `NotoSansTelugu-Web.ttf` (`868 KB → 303 KB`, original TTF kept for Remotion/posters), `logo-avatar.webp` (`53 KB → 4 KB`), `logo-full.webp` (`379 KB → 16 KB`), Google Drive responsive `srcset` (`=w400-rw`/`=w640-rw` WebP + `=w1080-rj` JPEG instead of `1.2–1.6 MB` PNGs), and `fetchpriority="high"` on eager hero images (`scripts/pages/utils.mjs`, `components.mjs`).
  - `/`: `3,608 KB → 573 KB` (`-84%`), LCP `3.41s → 2.70s`, CLS `0.0317`
  - `/in/`: `5,149 KB → 749 KB` (`-85%`), LCP **`23.14s → 2.26s` (10.2× faster)**, CLS `0.0001`
  - `/te/`: `2,463 KB → 772 KB` (`-69%`), LCP **`22.63s → 2.73s` (8.3× faster)**, CLS `0.0150`
  - `/in/headlines/`: `3,875 KB → 675 KB` (`-83%`), LCP `1.72s → 1.69s`, CLS `0.0001`
  - `/te/reels/`: `1,213 KB → 599 KB` (`-51%`), LCP `1.74s → 1.72s`, CLS `0.0002`
  - Telugu Article: `2,785 KB → 590 KB` (`-79%`), LCP **`14.39s → 2.08s` (6.9× faster)**, CLS `0.0297`
  - *(Note: Lab numbers are single-run emulated measurements, not real-user CrUX field data. Further TTF→WOFF2 compression is optional post-freeze.)*
- **Unverified Environments (`NOT TESTED`):** Firefox desktop, macOS Safari / iOS WebKit, real Android/iOS physical devices, screen readers (NVDA / VoiceOver / TalkBack), live HTTP response security headers (CSP/HSTS), and real-user CrUX field data.
- **Local Verification Results at Freeze:** `npm run build:pages` PASS · `npm test` PASS · `npm run health` PASS · `28×12` Chrome matrix PASS (`0` overflows) · `6/6` Edge routes PASS · `9/9` E2E user journeys PASS · `9/9` isolated content-fixture checks PASS · Telugu conjunct proof PASS (`ov320 = 0`, `ov360 = 0`).

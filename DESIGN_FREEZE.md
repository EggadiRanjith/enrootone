# EnrootOne — Design & Implementation Specification

**Status:** Synchronised Working Specification (`2026-12-28`, base `main` `1f32fa0` + Phases 4 Batch 1, Batch 2 & Batch 3 P2 — *not a final product certification*)
**Live Domain:** `https://enrootone.podu.dev/`
**Build Command:** `npm run build:pages` → static output in `_site/` (2 editions, 40 articles, 24 scoped categories, 90 HTML files at current snapshot)
**Direction:** Modern Editorial Precision (`[D01]`) — conservative hardening + disciplined visual consistency, preserving EnrootOne's existing editorial architecture and brand identity.

> Approved design principles (`D01–D14`) are distinct from implemented CSS details below. Future visual changes require reproducible evidence, impact review, and explicit approval. Deferred P3 items and separate editorial data-pipeline issues remain explicitly tracked in Section 8.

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
| `--line` / `--line-strong` | `rgba(0, 0, 0, 0.08)` / `rgba(0, 0, 0, 0.16)` | `rgba(255, 255, 255, 0.09)` / `rgba(255, 255, 255, 0.18)` | Crisp translucent hairline dividers & borders |
| `--shadow-card` | `0 1px 2px rgba(0, 0, 0, 0.04)` | `0 1px 0 rgba(255, 255, 255, 0.04) inset` | Subtle surface separation (no decorative glow/neon) |
| `--footer-bg` / `--footer-muted` | `#111111` / `#a8a8a8` | `#09090a` / `#9a9aa2` | Publication footer |

---

## 4. Typography Rules
| Role | Family | Bundled Asset | Weight | Line-Height | Tracking |
|---|---|---|---|---|---|
| English Display / Headlines | `Plus Jakarta Sans` | `public/fonts/english/plus-jakarta-sans.woff2` | `400 800` | `1.14–1.28` | `-0.015em` to `-0.028em` |
| English Body / UI | `Inter` | `public/fonts/english/inter.woff2` | `400 800` | `1.48–1.6` | normal |
| Telugu Headlines | `Noto Sans Telugu` | `public/fonts/NotoSansTelugu-Web.ttf` (`309,924 B` instanced `wdth=100` `wght=400–800` Telugu subset, `unicode-range: U+0C00-0C7F, U+200C-200D, U+25CC`) — loaded on `/`, `/404.html`, `/about.html`, and all `/te/*` | `700` | `1.44` | **`0` (mandatory)** |
| Telugu Body / Nav | `Noto Sans Telugu` | Same bundled variable font on dynamic/Telugu routes | `400–600` | `1.2` nav / `1.5+` body | **`0`** |
| Telugu Fixed Chrome (EN routes) | `Noto Sans Telugu Chrome` | `public/fonts/NotoSansTelugu-Chrome.ttf` (`75,488 B`, `--layout-features=*`, exact 8 fixed chrome words on `/in/*`, `/jobs/`, and trust pages excluding `/about.html`) | `400–800` | Same optical metrics | **`0`** |

- **Spacing Scale:** Foundational `4px` base (`--space-1: 4px` to `--space-16: 64px`); `14px` mobile gutter retained intentionally (`D04`).
- **Radii:** Approved semantic preference (`D05`): `0px` / `4px` / `8px` / `9999px` (implemented CSS currently retains `--radius-xs: 4px`, `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-pill: 9999px`; global radius consolidation remains deferred/unimplemented).
- **Motion:** `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, durations `140ms / 220ms / 360ms`; tactile `:active` press feedback on cards/tabs/rows; native scrolling only; `prefers-reduced-motion: reduce` collapses transitions to `0.01ms` (`D11`).
- **Bottom Navigation Active State:** Tinted `--accent-soft` pill behind active SVG icon (`stroke-width: 2.25`, constant geometry to prevent shift).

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
- **Local Verification Results (Batch 3 snapshot):** `npm run build:pages` PASS · `npm test` PASS · `npm run health` PASS · `audit_seo_hygiene.mjs` PASS (`0` issues) · `qa_content_fixtures.mjs` PASS (`9/9`) · `qa_edge_and_journeys.mjs` PASS (`9/9` Chrome journeys, `6/6` Edge routes) · `git diff --check` PASS.

---

## 8. Completed Batches, Deferred P3 & Separate Data Track
- **Batch 1 (P0 — Closed):**
  - `F01`: Localized Telugu Load More label via `data-more-label` + `<span class="load-more-text">` child (preserves button children/icons).
  - `F02`: Mobile Swiper top-aligned (`+85px` IN / `+74px` TE clearance at `390×844`; reachable with `121px`/`157px` scroll and `+22px` clearance at `320×640`), single-line read-time (`nowrap-meta`).
  - `F03`: Accurate footer social icons (`fb` for verified FB URLs, internal `reels` icon & EnrootOne wording for `/te/reels/`, no YouTube icon/label for internal links).
  - `F11`: Centralized Telugu UI & 19-key runtime dictionary in `scripts/pages/editions.mjs` passed via escaped `<body data-i18n="...">` with zero `innerHTML` dictionary injection.
- **Batch 2 (P1 — Closed):**
  - `F04`: `textarea, select` inherit UI font; invalid `<select>` renders error border.
  - `F05`/`F06`: Compact non-truncating `.wire-meta` (controlled wrap, `<time datetime aria-label title>` intact) and compact `1 min` hero read-time at `≤360px`.
  - `F07`: `/jobs/` header wrap + right-edge fade mask on informational `<span role="listitem">` exam-chip strip (no unnecessary `tabindex`).
  - `F08`: Distinct Search `Clear` (`క్లియర్`) & `Close` (`మూసివేయి`) actions with native clear hidden and `Escape`/focus restoration preserved.
  - `F09`/`F10`: Reused `playIconSvg(13)` on IG toggle close (`0` Unicode `&#9654;` in `_site/`); `/terms.html` accurately states links to external YouTube Shorts and embedded Instagram Reels (16 on-demand IG iframe buttons, 0 YT iframes).
  - `F16`/`F19`: Desktop Swiper tightened (`Previous`/`Next` / `మునుపటి`/`తదుపరి`, centered `12px` gap); balanced Drawer Editions (`1+2`), `/jobs/` (`3-in-1`), and `/404.html` (`2×2`) button layouts.
  - `F11` follow-ups: Localized Telugu month names in `formatIstDayParts()` (`27 డిసెం 2026`) and `'తెలుగు విభాగం'` category eyebrow.
- **Batch 3 (P2 — Implemented, pending final review):**
  - `F13`: Scoped `NotoSansTelugu-Chrome.ttf` (`75,488 B` vs `309,924 B`, **`-234.4 KB` / `-76%`** on `/in/*`, `/jobs/`, trust pages; `/in/swiper/` saves **`309.9 KB`** until drawer opens). Full font retained on `/`, `/404.html`, `/about.html`, and all `/te/*`.
  - `F14a`: Removed 36 verified superseded legacy CSS classes (`_site/styles/news.css`: **`93,888 B → 86,414 B` raw**, **`17,519 B → 16,306 B` gzip**, `!important` `9 → 6`). `skeleton-*` preserved. No minification performed.
  - `F24`: This document synchronized with actual approved/implemented state.
- **Deferred / Closed P3 Decisions:**
  - `F15` (Reels background): **Closed** — keep solid `#09090b`, no blur.
  - `F17` (Dark-mode `/about.html` logo framing): **Deferred** — white artwork retained; no `filter: invert()` or `mix-blend-mode: multiply`.
  - `F23` (`admin.html`/`preview.html` legacy `E` mark): **Deferred** (private utility pages).
- **Separate Upstream Data-Pipeline Track (Outside UI Scope):**
  - `F12`: Telugu article data shards (`data/web/*.telugu.json`) contain English `metaDescription`, `highlights`, `faqs`, and raw `beat` labels (`headline` & `body` are 100% Telugu). `.bigger-picture-box` remains gated on `ed.lang === 'en'`.
  - `F22`: Historical India shard (`2026-12-25.india.json`) has missing `imageUrl` (`8/23`), missing `sourceUrl` (`16/23`), and `0/16` videos with `youtubeId`.

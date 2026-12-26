import { escapeHtml, escapeJsonLd } from './utils.mjs';
import {
  buildTopChromeHtml,
  UI_CONTROLS_SCRIPT,
  UI_OVERLAYS_BOTTOM_HTML
} from './ui_runtime.mjs';

export { buildTopChromeHtml, UI_CONTROLS_SCRIPT, UI_OVERLAYS_BOTTOM_HTML };

export function renderHeaderHtml({ prefix, activeNav = 'home' }) {
  const cls = key => (activeNav === key ? 'nav-pill active' : 'nav-pill');
  const qCls = key => (activeNav === key ? 'nav-quiet-link active' : 'nav-quiet-link');
  const tabCls = key => (activeNav === key ? 'mobile-tab active' : 'mobile-tab');
  const drawerCls = key => (activeNav === key ? 'drawer-link active' : 'drawer-link');
  return `<header class="site-header">
  <div class="container header-bar-inner">
    <a class="brand" href="${prefix}">
      <span class="brand-mark">E</span>
      <span class="brand-name">EnrootOne</span>
    </a>
    <nav class="nav-links" aria-label="Main Navigation">
      <a class="${cls('home')}" href="${prefix}">Latest</a>
      <a class="${cls('in')}" href="${prefix}in/">India</a>
      <a class="${cls('te')} is-te" lang="te" href="${prefix}te/">తెలుగు</a>
      <a class="${cls('jobs')}" href="${prefix}jobs/">Jobs</a>
    </nav>
    <div class="nav-primary-wrap">
      <div class="nav-secondary" aria-label="Newsroom links">
        <a class="${qCls('about')}" href="${prefix}about.html">About</a>
        <a class="${qCls('policy')}" href="${prefix}editorial-policy.html">Policy</a>
        <a class="${qCls('contact')}" href="${prefix}contact.html">Contact</a>
      </div>
      <div class="header-actions">
        <button type="button" id="theme-toggle-btn" class="theme-toggle" aria-label="Toggle Light or Dark reading theme" aria-pressed="false" title="Toggle theme">&#9790;</button>
        <button type="button" id="menu-toggle-btn" class="icon-btn menu-toggle-btn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-nav-drawer" title="Menu">&#9776;</button>
      </div>
    </div>
  </div>
  <nav id="mobile-nav-drawer" class="mobile-nav-drawer" aria-label="Mobile Menu" hidden>
    <div class="container mobile-drawer-grid">
      <a class="${drawerCls('home')}" href="${prefix}">Latest Stories</a>
      <a class="${drawerCls('in')}" href="${prefix}in/">India (English)</a>
      <a class="${drawerCls('te')}" href="${prefix}te/">తెలుగు (TS &amp; AP)</a>
      <a class="${drawerCls('jobs')}" href="${prefix}jobs/">Jobs &amp; Alerts</a>
      <a class="${drawerCls('about')}" href="${prefix}about.html">About Newsroom</a>
      <a class="${drawerCls('policy')}" href="${prefix}editorial-policy.html">Editorial Policy</a>
      <a class="${drawerCls('contact')}" href="${prefix}contact.html">Contact Desk</a>
      <a class="${drawerCls('terms')}" href="${prefix}terms.html">Terms of Use</a>
      <a class="${drawerCls('privacy')}" href="${prefix}privacy.html">Privacy Policy</a>
      <a class="${drawerCls('data-deletion')}" href="${prefix}data-deletion.html">Data Deletion</a>
      <a class="drawer-link" href="${prefix}rss.xml">RSS Feed</a>
    </div>
  </nav>
</header>
<nav class="nav-mobile-tabs" aria-label="Editions">
  <a class="${tabCls('home')}" href="${prefix}">Latest</a>
  <a class="${tabCls('in')}" href="${prefix}in/">India</a>
  <a class="${tabCls('te')}" href="${prefix}te/">తెలుగు</a>
  <a class="${tabCls('jobs')}" href="${prefix}jobs/">Jobs</a>
</nav>`;
}

export function renderFooterHtml({ prefix }) {
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand-block">
        <a class="brand footer-brand" href="${prefix}">
          <span class="brand-mark">E</span>
          <span class="brand-name">EnrootOne</span>
        </a>
        <p class="footer-brand-copy">Independent bilingual digital newsroom delivering fast, verified reports across Telangana &amp; Andhra Pradesh in Telugu and national India updates in English.</p>
        <div class="social-follow">
          <a class="social-btn" href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">Facebook Telugu</a>
          <a class="social-btn" href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">Facebook India</a>
        </div>
      </div>
      <div class="footer-col">
        <h3>Editions</h3>
        <ul>
          <li><a href="${prefix}">Latest Stories</a></li>
          <li><a href="${prefix}in/">India (English)</a></li>
          <li><a href="${prefix}te/">తెలుగు (TS &amp; AP)</a></li>
          <li><a href="${prefix}jobs/">Jobs &amp; Alerts</a></li>
          <li><a href="${prefix}rss.xml">RSS Feed</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h3>Newsroom</h3>
        <ul>
          <li><a href="${prefix}about.html">About Us</a></li>
          <li><a href="${prefix}editorial-policy.html">Editorial Policy</a></li>
          <li><a href="${prefix}contact.html">Contact Desk</a></li>
          <li><a href="${prefix}terms.html">Terms of Use</a></li>
          <li><a href="${prefix}privacy.html">Privacy Policy</a></li>
          <li><a href="${prefix}data-deletion.html">Data Deletion</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h3>Official Desks</h3>
        <ul>
          <li><a href="${prefix}in/">India &middot; FB &amp; IG</a></li>
          <li><a href="${prefix}te/">Telugu &middot; YT, FB &amp; IG</a></li>
          <li><a href="${prefix}contact.html">Corrections &amp; Tips</a></li>
          <li><a href="${prefix}privacy.html">Ad Disclosure</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 EnrootOne Media.</span>
      <span>enrootone.podu.dev &middot; Digital Edition</span>
    </div>
  </div>
</footer>`;
}

export function renderHtmlShell({
  lang = 'en',
  title,
  description,
  canonicalUrl,
  ogType = 'website',
  ogImage = '',
  ogLocale = 'en_IN',
  robotsMeta = 'index,follow,max-image-preview:large',
  prefix = './',
  buildVersion = '1',
  jsonLdBlocks = [],
  adsenseClient = '',
  allowAds = false,
  ga4Id = '',
  gscToken = '',
  includeReadProgress = false,
  headerProps = {},
  mainHtml = '',
  fullBleed = false
}) {
  const ga4Html = ga4Id
    ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${escapeHtml(ga4Id)}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${escapeHtml(ga4Id)}');</script>`
    : '';
  const gscHtml = gscToken ? `<meta name="google-site-verification" content="${escapeHtml(gscToken)}">` : '';
  const adsScript = (adsenseClient && allowAds)
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(adsenseClient)}" crossorigin="anonymous"></script>`
    : '';
  const ldHtml = jsonLdBlocks.map(b => `<script type="application/ld+json">${escapeJsonLd(b)}</script>`).join('\n  ');

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f5f5f7">
  <meta name="robots" content="${escapeHtml(robotsMeta)}">
  ${gscHtml}
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:site_name" content="EnrootOne">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:locale" content="${escapeHtml(ogLocale)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}">` : ''}
  <meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  ${ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}">` : ''}
  <script>(function(){try{var t=localStorage.getItem('enrootone-theme');if(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches)t='dark';if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#09090b');}}catch(e){}})();</script>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%231d1d1f'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='sans-serif' font-size='19' font-weight='800' fill='%23f5f5f7'%3EE%3C/text%3E%3C/svg%3E">
  <link rel="manifest" href="${prefix}site.webmanifest">
  <link rel="alternate" type="application/rss+xml" title="EnrootOne RSS" href="${prefix}rss.xml">
  <link rel="stylesheet" href="${prefix}styles/news.css?v=${escapeHtml(buildVersion)}">
  ${ldHtml}
  ${ga4Html}
  ${adsScript}
</head>
<body>
  ${buildTopChromeHtml({ includeReadProgress })}
  ${renderHeaderHtml({ prefix, ...headerProps })}
  <main id="main-content" class="news-main${fullBleed ? ' is-bleed' : ''}">
    ${fullBleed ? mainHtml : `<div class="container">\n      ${mainHtml}\n    </div>`}
  </main>
  ${renderFooterHtml({ prefix })}
  ${UI_OVERLAYS_BOTTOM_HTML}
  ${UI_CONTROLS_SCRIPT}
</body>
</html>\n`;
}

import { escapeHtml, escapeJsonLd } from './utils.mjs';
import { EDITIONS, getEditionById } from './editions.mjs';
import { iconSvg } from './icons.mjs';
import {
  buildTopChromeHtml,
  UI_CONTROLS_SCRIPT,
  UI_OVERLAYS_BOTTOM_HTML
} from './ui_runtime.mjs';

export { buildTopChromeHtml, UI_CONTROLS_SCRIPT, UI_OVERLAYS_BOTTOM_HTML };

export function renderHeaderHtml({ prefix = './', activeNav = 'home', edition = null, editionPrefix = '' }) {
  const defaultEd = getEditionById('india');
  const navEd = edition || defaultEd;
  const navEdBase = edition ? (editionPrefix || `${prefix}${edition.route}/`) : `${prefix}${navEd.route}/`;
  const labels = edition ? edition.labels : defaultEd.labels;

  const qCls = key => (activeNav === key ? 'nav-pill active' : 'nav-pill');
  const tabCls = key => (activeNav === key ? 'mobile-tab active' : 'mobile-tab');
  const drawerCls = key => (activeNav === key ? 'drawer-link active' : 'drawer-link');

  const searchFeedUrl = edition ? `${navEdBase}data/feed.json` : `${prefix}data/web-feed.json`;
  const searchPlaceholder = edition
    ? labels.searchPlaceholder
    : 'Search India, Telangana, AP…';

  // Exact 5-item navigation from user's ChatGPT code:
  // Home · Headlines · Latest · Swiper · Reels
  const navItems = [
    { key: edition ? 'edition-home' : 'home', label: labels.home, href: edition ? navEdBase : prefix, icon: 'home' },
    { key: 'headlines', label: labels.headlines, href: `${navEdBase}headlines/`, icon: 'newspaper' },
    { key: 'latest', label: labels.latest, href: `${navEdBase}latest/`, icon: 'clock' },
    { key: 'swiper', label: labels.swiper, href: `${navEdBase}swiper/`, icon: 'swiper' },
    { key: 'reels', label: labels.reels, href: `${navEdBase}reels/`, icon: 'reels' }
  ];

  const desktopNavHtml = navItems.map(item =>
    `<a class="${qCls(item.key)}" href="${item.href}">${escapeHtml(item.label)}</a>`
  ).join('\n      ');

  const editionSwitcherLinks = EDITIONS.map(ed => {
    const isAct = edition && edition.id === ed.id;
    const lbl = edition?.lang === 'te' && ed.id === 'india' ? 'భారత్' : ed.shortLabel;
    return `<a class="nav-quiet-link${isAct ? ' active' : ''}"${ed.lang !== 'en' ? ` lang="${escapeHtml(ed.lang)}"` : ''} href="${prefix}${ed.route}/">${escapeHtml(lbl)}</a>`;
  }).join('\n        ');

  const drawerEditionsHtml = EDITIONS.map(ed => {
    const act = edition?.id === ed.id;
    const lbl = edition?.lang === 'te' && ed.id === 'india' ? 'భారత్ · ఆంగ్లం' : ed.nativeLabel;
    return `<a class="${act ? 'drawer-link active' : 'drawer-link'}"${ed.lang !== 'en' ? ` lang="${escapeHtml(ed.lang)}"` : ''} href="${prefix}${ed.route}/">${escapeHtml(lbl)}</a>`;
  }).join('\n        ');

  const mobileTabsHtml = navItems.map(item =>
    `<a class="${tabCls(item.key)}" href="${item.href}">${iconSvg(item.icon, 19)}<span>${escapeHtml(item.label)}</span></a>`
  ).join('\n  ');

  const navEdLabel = edition ? edition.shortLabel : navEd.shortLabel;
  const sectionsHeading = labels.sectionsLabelFmt.replace('{name}', navEdLabel);

  return `<header class="site-header" data-prefix="${prefix}" data-feed-url="${escapeHtml(searchFeedUrl)}">
  <div class="container header-bar-inner">
    <a class="brand" href="${edition ? navEdBase : prefix}">
      <span class="brand-mark"><img src="${prefix}assets/logo-avatar.webp" alt="" width="36" height="36" decoding="async"></span>
      <span class="brand-name">${edition?.lang === 'te' ? 'ఎన్‌రూట్‌<span class="brand-accent">వన్</span>' : 'Enroot<span class="brand-accent">One</span>'}</span>
    </a>
    <nav class="nav-links" aria-label="${escapeHtml(labels.navMainAria)}">
      ${desktopNavHtml}
    </nav>
    <div class="nav-primary-wrap">
      <div class="nav-secondary" aria-label="${escapeHtml(labels.editionsLabel)}">
        <a class="nav-quiet-link${!edition && activeNav === 'home' ? ' active' : ''}" href="${prefix}">${escapeHtml(edition?.lang === 'te' ? 'అన్నీ' : 'All')}</a>
        ${editionSwitcherLinks}
      </div>
      <div class="header-actions">
        <button type="button" id="search-toggle-btn" class="icon-btn" aria-label="${escapeHtml(labels.searchAria)}" aria-expanded="false" aria-controls="search-overlay" title="${escapeHtml(labels.searchAria)}">${iconSvg('search', 19)}</button>
        <button type="button" id="theme-toggle-btn" class="theme-toggle" aria-label="${escapeHtml(labels.themeToggleAria)}" aria-pressed="false" title="${escapeHtml(labels.themeToggleAria)}">${iconSvg('moon', 19)}</button>
        <button type="button" id="menu-toggle-btn" class="icon-btn menu-toggle-btn" aria-label="${escapeHtml(labels.menuToggleAria)}" aria-expanded="false" aria-controls="mobile-nav-drawer" title="${escapeHtml(labels.menuToggleAria)}">${iconSvg('menu', 20)}</button>
      </div>
    </div>
  </div>
  <div id="search-overlay" class="search-overlay" role="search" hidden>
    <div class="container">
      <div class="search-form-row">
        <div class="search-input-wrap">
          <input id="search-input" class="search-input" type="search" placeholder="${escapeHtml(searchPlaceholder)}" aria-label="${escapeHtml(labels.searchAria)}" autocomplete="off">
          <button type="button" id="search-clear-btn" class="search-clear-btn" aria-label="${escapeHtml(labels.searchClearAria)}" hidden>${escapeHtml(labels.searchClear)}</button>
        </div>
        <button type="button" id="search-close-btn" class="search-close-btn" aria-label="${escapeHtml(labels.searchCloseAria)}">${escapeHtml(labels.searchClose)}</button>
      </div>
      <div id="search-results" class="search-results"></div>
    </div>
  </div>
  <nav id="mobile-nav-drawer" class="mobile-nav-drawer" aria-label="${escapeHtml(labels.menuToggleAria)}" hidden>
    <div class="container">
      <p class="drawer-section-label">${escapeHtml(labels.editionsLabel)}</p>
      <div class="mobile-drawer-grid is-editions">
        <a class="${drawerCls('home')}" href="${prefix}">${escapeHtml(labels.allEditions)}</a>
        ${drawerEditionsHtml}
      </div>
      <p class="drawer-section-label">${escapeHtml(sectionsHeading)}</p>
      <div class="mobile-drawer-grid">
        <a class="${drawerCls('headlines')}" href="${navEdBase}headlines/">${escapeHtml(labels.headlines)}</a>
        <a class="${drawerCls('latest')}" href="${navEdBase}latest/">${escapeHtml(labels.latest)}</a>
        <a class="${drawerCls('swiper')}" href="${navEdBase}swiper/">${escapeHtml(labels.swiper)}</a>
        <a class="${drawerCls('reels')}" href="${navEdBase}reels/">${escapeHtml(labels.reels)}</a>
        <a class="${drawerCls('explore')}" href="${navEdBase}explore/">${escapeHtml(labels.discover)}</a>
        <a class="${drawerCls('jobs')}" href="${prefix}jobs/">${escapeHtml(labels.jobsAlerts)}</a>
      </div>
      <p class="drawer-section-label">${escapeHtml(labels.savedStories)}</p>
      <div id="drawer-saved-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px;"></div>
      <p class="drawer-section-label">${escapeHtml(labels.editorialStandards)}</p>
      <div class="mobile-drawer-grid">
        <a class="${drawerCls('about')}" href="${prefix}about.html">${escapeHtml(labels.aboutEnroot)}</a>
        <a class="${drawerCls('policy')}" href="${prefix}editorial-policy.html">${escapeHtml(labels.editorialPolicy)}</a>
        <a class="${drawerCls('corrections')}" href="${prefix}corrections.html">${escapeHtml(labels.corrections)}</a>
        <a class="${drawerCls('contact')}" href="${prefix}contact.html">${escapeHtml(labels.contactDesk)}</a>
        <a class="${drawerCls('privacy')}" href="${prefix}privacy.html">${escapeHtml(labels.privacyPolicy)}</a>
        <a class="${drawerCls('terms')}" href="${prefix}terms.html">${escapeHtml(labels.termsOfUse)}</a>
        <a class="${drawerCls('data-deletion')}" href="${prefix}data-deletion.html">${escapeHtml(labels.dataDeletion)}</a>
        <a class="drawer-link" href="${prefix}rss.xml">${escapeHtml(labels.rssFeed)}</a>
      </div>
    </div>
  </nav>
</header>
<nav class="nav-mobile-tabs" aria-label="${escapeHtml(labels.navBottomAria)}">
  ${mobileTabsHtml}
</nav>`;
}

export function renderFooterHtml({ prefix = './', edition = null }) {
  const isTePage = edition?.lang === 'te';
  const editionsHtml = EDITIONS.map(ed => {
    const title = isTePage && ed.id === 'india' ? 'భారత్ · ఆంగ్లం' : ed.nativeLabel;
    const sub = isTePage && ed.id === 'india' ? 'జాతీయ విధానాలు, ఆర్థికం, ఉద్యోగాలు, సైన్స్ & పౌర వార్తలు' : ed.subtitle;
    const code = isTePage ? (ed.id === 'india' ? 'ఆంగ్లం' : 'తెలుగు') : ed.code;
    return `<a class="footer-edition-row" href="${prefix}${ed.route}/">
              <span><span class="footer-edition-title"${ed.lang !== 'en' && !isTePage ? ` lang="${escapeHtml(ed.lang)}"` : ''}>${escapeHtml(title)}</span><span class="footer-edition-sub"${ed.lang !== 'en' && !isTePage ? ` lang="${escapeHtml(ed.lang)}"` : ''}>${escapeHtml(sub)}</span></span>
              <span class="footer-edition-code">${escapeHtml(code)}</span>
            </a>`;
  }).join('\n            ');

  const socialItems = [];
  if (!edition || edition.id === 'telugu') {
    socialItems.push(`<a href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener noreferrer" aria-label="${isTePage ? 'ఫేస్‌బుక్ తెలుగు' : 'Facebook Telugu'}" title="${isTePage ? 'ఫేస్‌బుక్ తెలుగు' : 'Facebook Telugu'}">${iconSvg('fb', 17)}</a>`);
    socialItems.push(`<a href="${prefix}te/reels/" aria-label="${isTePage ? 'ఎన్‌రూట్‌వన్ తెలుగు రీల్స్' : 'EnrootOne Telugu Reels'}" title="${isTePage ? 'ఎన్‌రూట్‌వన్ తెలుగు రీల్స్' : 'EnrootOne Telugu Reels'}">${iconSvg('reels', 17)}</a>`);
  }
  if (!edition || edition.id === 'india') {
    socialItems.push(`<a href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener noreferrer" aria-label="Facebook India" title="Facebook India">${iconSvg('fb', 17)}</a>`);
  }
  const socialsAria = isTePage ? 'సోషల్ లింక్‌లు' : 'Social Links';

  const fLabels = (edition || getEditionById('india')).labels;
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-top-layout">
      <div class="footer-brand-block">
        <a class="brand footer-brand" href="${prefix}">
          <span class="brand-mark"><img src="${prefix}assets/logo-avatar.webp" alt="" width="36" height="36" decoding="async"></span>
          <span class="brand-name">${isTePage ? 'ఎన్‌రూట్‌<span class="brand-accent">వన్</span>' : 'Enroot<span class="brand-accent">One</span>'}</span>
        </a>
        <p class="footer-tagline">${escapeHtml(fLabels.footerTagline)}</p>
        <p class="footer-brand-copy">${escapeHtml(fLabels.footerCopy)}</p>
      </div>
      <div class="footer-grid">
        <div class="footer-col">
          <h3>${escapeHtml(fLabels.ourEditions)}</h3>
          <div class="footer-editions">
            ${editionsHtml}
          </div>
        </div>
        <div class="footer-col">
          <h3>${escapeHtml(fLabels.editorialStandards)}</h3>
          <ul class="footer-links-2col">
            <li><a href="${prefix}about.html">${escapeHtml(fLabels.aboutEnroot)}</a></li>
            <li><a href="${prefix}editorial-policy.html">${escapeHtml(fLabels.editorialPolicy)}</a></li>
            <li><a href="${prefix}corrections.html">${escapeHtml(fLabels.factChecking)}</a></li>
            <li><a href="${prefix}corrections.html">${escapeHtml(fLabels.corrections)}</a></li>
            <li><a href="${prefix}contact.html">${escapeHtml(fLabels.contact)}</a></li>
            <li><a href="${prefix}privacy.html">${escapeHtml(fLabels.privacyTerms)}</a></li>
          </ul>
        </div>
      </div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 ${isTePage ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne'}</span>
      <div class="footer-socials" aria-label="${socialsAria}">
        ${socialItems.join('\n        ')}
      </div>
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
  fullBleed = false,
  hideFooter = false,
  teChromeOnly = false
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

  const shellEd = headerProps.edition || getEditionById('india');
  const uiRuntimeAttr = escapeHtml(JSON.stringify(shellEd.uiRuntime || {}));
  const bttLabel = shellEd.labels?.backToTop || 'Back to top';
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#ffffff">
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
  <script>(function(){try{var t=localStorage.getItem('enrootone-theme');if(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches)t='dark';if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#111111');}}catch(e){}})();</script>
  <link rel="icon" type="image/png" sizes="32x32" href="${prefix}assets/favicon-32.png">
  <link rel="apple-touch-icon" sizes="192x192" href="${prefix}assets/icon-192.png">
  <link rel="manifest" href="${prefix}site.webmanifest">
  <link rel="alternate" type="application/rss+xml" title="EnrootOne RSS" href="${prefix}rss.xml">
  <link rel="stylesheet" href="${prefix}styles/news.css?v=${escapeHtml(buildVersion)}">
  ${ldHtml}
  ${ga4Html}
  ${adsScript}
</head>
<body data-i18n="${uiRuntimeAttr}"${teChromeOnly ? ' data-te-font="chrome"' : ''}>
  ${buildTopChromeHtml({ includeReadProgress, labels: shellEd.labels })}
  ${renderHeaderHtml({ prefix, ...headerProps })}
  <main id="main-content" class="news-main${fullBleed ? ' is-bleed' : ''}">
    ${fullBleed ? mainHtml : `<div class="container">\n      ${mainHtml}\n    </div>`}
  </main>
  ${hideFooter ? '' : renderFooterHtml({ prefix, edition: headerProps.edition || null })}
  ${UI_OVERLAYS_BOTTOM_HTML.replace(/aria-label="Back to top" title="Back to top"/, `aria-label="${escapeHtml(bttLabel)}" title="${escapeHtml(bttLabel)}"`)}
  ${UI_CONTROLS_SCRIPT}
</body>
</html>\n`;
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllWebArticles, resolveWebSiteBasePath, resolveWebSiteOrigin } from '../src/automation/web_publisher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');

function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonLd(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

function formatReadableIstDate(iso = '', lang = 'en') {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  try {
    return new Date(ms).toLocaleString(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }) + ' IST';
  } catch (_) {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function formatEditionBannerDate(lang = 'en') {
  try {
    return new Date().toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatCompactEditionDate(lang = 'en') {
  try {
    return new Date().toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
}

function estimateReadingMinutes(article = {}) {
  const text = [
    article.headline || '',
    ...(Array.isArray(article.paragraphs) ? article.paragraphs : []),
    ...(Array.isArray(article.highlights) ? article.highlights : [])
  ].join(' ').trim();
  const words = text ? text.split(/\s+/).length : 0;
  return Math.max(1, Math.round(words / 180));
}

function channelPathSegment(channelId = 'telugu') {
  return channelId === 'india' ? 'in' : 'te';
}

function resolveArticleRelPath(article) {
  return `${channelPathSegment(article.channelId)}/${article.slug}/`;
}

function resolveCanonicalUrl(siteOrigin, relPath = '') {
  const cleanBase = String(siteOrigin || 'https://enrootone.podu.dev').replace(/\/+$/, '');
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  return cleanRel ? `${cleanBase}/${cleanRel}` : `${cleanBase}/`;
}

function resolveWebAssetUrl(rawUrl = '', { prefix = './', siteOrigin = '', absolute = false } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  const relPath = clean.replace(/^\/+/, '');
  if (absolute) return resolveCanonicalUrl(siteOrigin, relPath);
  return `${prefix}${relPath}`;
}

function renderVideoBadge(article = {}) {
  if (article?.youtubeId) return '<span class="badge video">SHORTS</span>';
  if (article?.mode === 'video') return '<span class="badge video">REEL</span>';
  return '';
}

function extractInstagramReelEmbedUrl(rawUrl = '') {
  const match = String(rawUrl || '').match(/https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  return match ? `https://www.instagram.com/reel/${match[1]}/embed/` : '';
}

function normalizeAdsenseClient(raw = '') {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const digitsMatch = clean.match(/(\d{10,20})/);
  if (!digitsMatch) return '';
  return {
    client: `ca-pub-${digitsMatch[1]}`,
    pubId: `pub-${digitsMatch[1]}`
  };
}

function normalizeGa4MeasurementId(raw = '') {
  const clean = String(raw || '').trim().toUpperCase();
  return /^G-[A-Z0-9]{6,16}$/.test(clean) ? clean : '';
}

function normalizeGscVerification(raw = '') {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const metaMatch = clean.match(/content=["']([A-Za-z0-9_-]{12,128})["']/i);
  if (metaMatch) return metaMatch[1];
  return /^[A-Za-z0-9_-]{12,128}$/.test(clean) ? clean : '';
}

function buildTopChromeHtml({ includeReadProgress = false } = {}) {
  return `<a class="skip-link" href="#main-content">Skip to content</a>
  <div id="nav-progress-bar" class="nav-progress-bar" aria-hidden="true"></div>
  ${includeReadProgress ? '<div class="read-progress-track" aria-hidden="true"><div id="read-progress-fill" class="read-progress-fill"></div></div>' : ''}
  <div id="offline-banner" class="offline-banner" role="status" aria-live="polite" hidden>
    <div class="container offline-inner">
      <span>You appear to be offline — loaded articles remain readable.</span>
      <button type="button" id="offline-retry-btn" class="offline-retry-btn">Retry</button>
    </div>
  </div>`;
}

const UI_OVERLAYS_BOTTOM_HTML = `<button type="button" id="back-to-top" class="back-to-top" aria-label="Back to top" title="Back to top" hidden>&uarr;</button>
  <div id="ui-toast" class="ui-toast" role="status" aria-live="polite"></div>`;

const UI_CONTROLS_SCRIPT = `<script data-enrootone-ui="true">(function(){
  var toastTimer=null;
  function showToast(msg,isError){
    var el=document.getElementById('ui-toast');
    if(!el||!msg)return;
    el.textContent=msg;
    el.classList.toggle('is-error',Boolean(isError));
    el.classList.add('visible');
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){el.classList.remove('visible');},2400);
  }
  window.showEnrootToast=showToast;

  var btn=document.getElementById('theme-toggle-btn');
  function syncTheme(){
    var d=document.documentElement.getAttribute('data-theme')==='dark';
    if(btn){btn.innerHTML=d?'&#9728;':'&#9790;';btn.setAttribute('aria-pressed',d?'true':'false');}
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute('content',d?'#101110':'#f6f5f0');
  }
  syncTheme();
  if(btn){
    btn.addEventListener('click',function(){
      var next=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
      if(next==='dark')document.documentElement.setAttribute('data-theme','dark');
      else document.documentElement.removeAttribute('data-theme');
      try{localStorage.setItem('enrootone-theme',next);}catch(e){}
      syncTheme();
    });
  }
  var menuBtn=document.getElementById('menu-toggle-btn');
  var drawer=document.getElementById('mobile-nav-drawer');
  if(menuBtn&&drawer){
    var header=menuBtn.closest?menuBtn.closest('.site-header'):null;
    function setDrawer(open){
      if(open)drawer.removeAttribute('hidden');
      else drawer.setAttribute('hidden','');
      menuBtn.setAttribute('aria-expanded',open?'true':'false');
      menuBtn.innerHTML=open?'&#10005;':'&#9776;';
    }
    menuBtn.addEventListener('click',function(){setDrawer(drawer.hasAttribute('hidden'));});
    drawer.addEventListener('click',function(e){
      var link=e.target&&e.target.closest?e.target.closest('.drawer-link'):null;
      if(link)setDrawer(false);
    });
    document.addEventListener('click',function(e){
      if(drawer.hasAttribute('hidden'))return;
      if(header?!header.contains(e.target):(!drawer.contains(e.target)&&!menuBtn.contains(e.target))){
        setDrawer(false);
      }
    });
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&!drawer.hasAttribute('hidden')){
        setDrawer(false);
        menuBtn.focus();
      }
    });
    var mq=window.matchMedia?window.matchMedia('(min-width: 861px)'):null;
    function closeOnDesktop(){if((mq&&mq.matches)||window.innerWidth>860)setDrawer(false);}
    if(mq){
      if(mq.addEventListener)mq.addEventListener('change',closeOnDesktop);
      else if(mq.addListener)mq.addListener(closeOnDesktop);
    }
    window.addEventListener('resize',closeOnDesktop);
  }
  var navBar=document.getElementById('nav-progress-bar');
  var navTimer=null;
  function startNavProgress(){
    if(!navBar)return;
    navBar.classList.add('active');
    navBar.style.width='28%';
    if(navTimer)clearTimeout(navTimer);
    navTimer=setTimeout(function(){navBar.style.width='82%';},120);
  }
  function stopNavProgress(){
    if(!navBar)return;
    if(navTimer)clearTimeout(navTimer);
    navBar.classList.remove('active');
    navBar.style.width='0';
  }
  window.addEventListener('pageshow',stopNavProgress);
  document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a||a.target==='_blank'||a.hasAttribute('download'))return;
    var href=a.getAttribute('href')||'';
    if(!href||href.charAt(0)==='#'||href.indexOf('mailto:')===0||href.indexOf('javascript:')===0)return;
    startNavProgress();
  });

  var offlineBanner=document.getElementById('offline-banner');
  var offlineRetry=document.getElementById('offline-retry-btn');
  function syncOnline(){
    var isOffline=typeof navigator!=='undefined'&&navigator.onLine===false;
    if(offlineBanner){
      if(isOffline)offlineBanner.removeAttribute('hidden');
      else offlineBanner.setAttribute('hidden','');
    }
    var vidNote=document.getElementById('video-loader-text');
    if(vidNote&&isOffline){
      vidNote.textContent='Offline: video player needs internet. Full news report remains below.';
    }
  }
  window.addEventListener('online',function(){syncOnline();showToast('Back online');});
  window.addEventListener('offline',function(){syncOnline();showToast('Offline mode active',true);});
  if(offlineRetry)offlineRetry.addEventListener('click',function(){window.location.reload();});
  syncOnline();

  var imgs=document.querySelectorAll('img.media-img');
  for(var im=0;im<imgs.length;im++){
    (function(img){
      if(img.complete&&img.naturalWidth>0){img.classList.add('is-loaded');return;}
      img.addEventListener('load',function(){img.classList.add('is-loaded');});
      img.addEventListener('error',function(){
        img.style.display='none';
        if(img.nextElementSibling)img.nextElementSibling.style.display='flex';
      });
    })(imgs[im]);
  }

  var vidFrame=document.getElementById('article-video-frame');
  var vidLoader=document.getElementById('video-loader');
  if(vidFrame&&vidLoader){
    vidFrame.addEventListener('load',function(){vidLoader.setAttribute('hidden','');});
  }

  var bttBtn=document.getElementById('back-to-top');
  var readFill=document.getElementById('read-progress-fill');
  function syncScrollUi(){
    var y=window.scrollY||window.pageYOffset||0;
    if(bttBtn){
      if(y>420)bttBtn.removeAttribute('hidden');
      else bttBtn.setAttribute('hidden','');
    }
    if(readFill){
      var h=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
      readFill.style.width=Math.min(100,Math.max(0,Math.round((y/h)*100)))+'%';
    }
  }
  window.addEventListener('scroll',syncScrollUi,{passive:true});
  syncScrollUi();
  if(bttBtn)bttBtn.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});
})();</script>`;

function renderHeaderHtml({ prefix, activeNav = 'home', tagLabel = 'Bilingual Newsroom' }) {
  const cls = key => (activeNav === key ? 'nav-pill active' : 'nav-pill');
  const tabCls = key => (activeNav === key ? 'mobile-tab active' : 'mobile-tab');
  const drawerCls = key => (activeNav === key ? 'drawer-link active' : 'drawer-link');
  return `<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="${prefix}">
      <span class="brand-mark">E</span>
      <span class="brand-name">EnrootOne</span>
      <span class="brand-tag">${escapeHtml(tagLabel)}</span>
    </a>
    <div class="header-right">
      <nav class="nav-links" aria-label="Main Navigation">
        <a class="${cls('home')}" href="${prefix}">Latest</a>
        <a class="${cls('in')}" href="${prefix}in/">India</a>
        <a class="${cls('te')}" href="${prefix}te/">తెలుగు</a>
        <a class="${cls('jobs')}" href="${prefix}jobs/">Jobs</a>
        <a class="${cls('about')}" href="${prefix}about.html">About</a>
        <a class="${cls('policy')}" href="${prefix}editorial-policy.html">Editorial Policy</a>
        <a class="${cls('contact')}" href="${prefix}contact.html">Contact</a>
      </nav>
      <div class="header-actions">
        <button type="button" id="theme-toggle-btn" class="theme-toggle" aria-label="Toggle Light or Dark reading theme" aria-pressed="false" title="Toggle theme">&#9790;</button>
        <button type="button" id="menu-toggle-btn" class="icon-btn menu-toggle-btn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-nav-drawer" title="Menu">&#9776;</button>
      </div>
    </div>
  </div>
  <nav class="nav-mobile-tabs" aria-label="Editions">
    <a class="${tabCls('home')}" href="${prefix}">Latest</a>
    <a class="${tabCls('in')}" href="${prefix}in/">India</a>
    <a class="${tabCls('te')}" href="${prefix}te/">తెలుగు</a>
    <a class="${tabCls('jobs')}" href="${prefix}jobs/">Jobs</a>
  </nav>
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
</header>`;
}

function renderFooterHtml({ prefix }) {
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div>
        <a class="brand" href="${prefix}">
          <span class="brand-mark">E</span>
          <span class="brand-name">EnrootOne</span>
        </a>
        <p class="footer-brand-copy">Independent bilingual digital newsroom delivering fast, verified reports across Telangana, Andhra Pradesh in Telugu and national India policy, economy &amp; tech updates in English.</p>
        <div class="social-follow">
          <a class="social-btn" href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">Facebook Telugu</a>
          <a class="social-btn" href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">Facebook India</a>
        </div>
      </div>
      <div class="footer-col">
        <h3>Editions &amp; Feeds</h3>
        <ul>
          <li><a href="${prefix}">Latest Stories</a></li>
          <li><a href="${prefix}in/">India (English)</a></li>
          <li><a href="${prefix}te/">తెలుగు (TS &amp; AP)</a></li>
          <li><a href="${prefix}jobs/">Jobs &amp; Alerts</a></li>
          <li><a href="${prefix}rss.xml">RSS Feed</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h3>Newsroom &amp; Policy</h3>
        <ul>
          <li><a href="${prefix}about.html">About Us</a></li>
          <li><a href="${prefix}editorial-policy.html">Editorial &amp; Fact-Check Policy</a></li>
          <li><a href="${prefix}contact.html">Contact &amp; Corrections</a></li>
          <li><a href="${prefix}terms.html">Terms of Use</a></li>
          <li><a href="${prefix}privacy.html">Privacy Policy</a></li>
          <li><a href="${prefix}data-deletion.html">Data Deletion</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>&copy; 2026 EnrootOne Media. Verified regional &amp; national journalism.</span>
      <span>Built for mobile &amp; desktop speed</span>
    </div>
  </div>
</footer>`;
}

function renderHtmlShell({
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
  mainHtml = ''
}) {
  const ga4Html = ga4Id
    ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${escapeHtml(ga4Id)}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${escapeHtml(ga4Id)}');</script>`
    : '';
  const gscHtml = gscToken
    ? `<meta name="google-site-verification" content="${escapeHtml(gscToken)}">`
    : '';
  const adsScript = (adsenseClient && allowAds)
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(adsenseClient)}" crossorigin="anonymous"></script>`
    : '';
  const ldHtml = jsonLdBlocks
    .map(block => `<script type="application/ld+json">${escapeJsonLd(block)}</script>`)
    .join('\n  ');

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f6f5f0">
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
  <script>(function(){try{var t=localStorage.getItem('enrootone-theme');if(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches)t='dark';if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#101110');}}catch(e){}})();</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Telugu:wght@500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,500..700;1,6..72,500..700&family=Noto+Sans+Telugu:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%2320221f'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='20' font-weight='700' fill='%23f7f7f5'%3EE%3C/text%3E%3C/svg%3E">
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
  <main id="main-content" class="news-main">
    <div class="container">
      ${mainHtml}
    </div>
  </main>
  ${renderFooterHtml({ prefix })}
  ${UI_OVERLAYS_BOTTOM_HTML}
  ${UI_CONTROLS_SCRIPT}
</body>
</html>\n`;
}

function renderThumbnailMarkup(article, eager = false, { prefix = './' } = {}) {
  const safeHeadline = escapeHtml(article.headline);
  const isIndia = article.channelId === 'india';
  const editionTag = isIndia ? 'INDIA DESK' : 'TELUGU DESK';
  const kickerTag = escapeHtml(article.kicker || 'REPORT');
  const displayTopic = escapeHtml(article.beat || (isIndia ? 'National Update' : 'Regional Report'));
  const locText = escapeHtml(article.locationDisplay || (isIndia ? 'India' : 'Telangana & AP'));
  const fallbackHtml = `<div class="card-thumb-fallback${isIndia ? ' is-india' : ''}">
    <div class="fallback-top"><span>ENROOTONE · ${editionTag}</span><span>${kickerTag}</span></div>
    <div class="fallback-title">${displayTopic}</div>
    <div class="fallback-foot">${locText}</div>
  </div>`;
  const imgSrc = resolveWebAssetUrl(article.imageUrl, { prefix });
  if (imgSrc) {
    return `<div class="media-shimmer" style="width:100%;height:100%;position:relative">
      <img class="media-img" src="${escapeHtml(imgSrc)}" alt="${safeHeadline}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';">
      ${fallbackHtml.replace('class="card-thumb-fallback', 'style="display:none" class="card-thumb-fallback')}
    </div>`;
  }
  return fallbackHtml;
}

function renderCardHtml(article, prefix) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const isIndia = article.channelId === 'india';
  const isGuide = article.keepForever || article.viralityAngle === 'SAVABLE_GUIDE';
  const langLabel = isIndia ? 'INDIA' : 'తెలుగు';
  const badgeCls = isIndia ? 'badge india' : 'badge';
  const excerpt = article.metaDescription || article.paragraphs?.[0] || '';
  const dateLabel = formatReadableIstDate(article.publishedAt, article.lang);

  return `<a class="news-card" lang="${escapeHtml(article.lang || 'en')}" href="${href}" data-channel="${escapeHtml(article.channelId)}" data-beat="${escapeHtml(article.beat)}" data-mode="${escapeHtml(article.mode)}">
  <div class="card-thumb">
    ${renderThumbnailMarkup(article, false, { prefix })}
  </div>
  <div class="card-content">
    <div class="meta-row">
      <span class="${badgeCls}">${langLabel}</span>
      ${isGuide ? '<span class="badge guide">GUIDE</span>' : ''}
      ${renderVideoBadge(article)}
      <span>${escapeHtml(article.beat || '')}</span>
    </div>
    <h3 class="card-title">${escapeHtml(article.headline)}</h3>
    ${excerpt ? `<p class="card-excerpt">${escapeHtml(excerpt)}</p>` : ''}
    <div class="card-foot">
      <span>${escapeHtml(article.locationDisplay || '')}</span>
      <span>${escapeHtml(dateLabel)}</span>
    </div>
  </div>
</a>`;
}

function renderRecommendationsHtml({ items = [], prefix, heading = 'Recommended Guides & Reads', sublabel = 'Editors Pick' }) {
  if (!items.length) return '';
  const balanced = items.length >= 4 ? items.slice(0, 4) : (items.length === 3 ? items.slice(0, 2) : items);
  return `<section class="recommend-section" aria-label="${escapeHtml(heading)}">
  <div class="section-bar">
    <h2 class="section-title">${escapeHtml(heading)}</h2>
    <span class="section-sub">${escapeHtml(sublabel)}</span>
  </div>
  <div class="recommend-grid">
    ${balanced.map(item => {
      const isIndia = item.channelId === 'india';
      const isGuide = item.keepForever || item.viralityAngle === 'SAVABLE_GUIDE';
      const mins = estimateReadingMinutes(item);
      return `<a class="rec-card" lang="${escapeHtml(item.lang || 'en')}" href="${prefix}${resolveArticleRelPath(item)}">
        <div class="meta-row">
          <span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>
          ${isGuide ? '<span class="badge guide">GUIDE</span>' : ''}
          <span>${escapeHtml(item.beat || '')}</span>
        </div>
        <h3>${escapeHtml(item.headline)}</h3>
        <div class="rec-meta">${escapeHtml(item.locationDisplay || '')} &middot; ${mins} min read</div>
      </a>`;
    }).join('\n')}
  </div>
</section>`;
}

function renderAdSlotHtml(adsenseClient, allowAds, slotKind = 'in-article') {
  if (!allowAds) {
    return `<!-- AdSense suppressed on STRICT_FACTUAL story -->`;
  }
  if (!adsenseClient) return '';
  return `<div class="ad-slot" data-ad-slot="${escapeHtml(slotKind)}" aria-label="Advertisement">
  <ins class="adsbygoogle" style="display:block" data-ad-client="${escapeHtml(adsenseClient)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>`;
}

function renderBriefingItemHtml(article, prefix) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const isIndia = article.channelId === 'india';
  const mins = estimateReadingMinutes(article);
  return `<a class="briefing-item" lang="${escapeHtml(article.lang || 'en')}" href="${href}">
  <div class="meta-row">
    <span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>
    ${renderVideoBadge(article)}
    <span>${escapeHtml(article.beat || '')}</span>
  </div>
  <h3>${escapeHtml(article.headline)}</h3>
  <div class="briefing-meta">${escapeHtml(article.locationDisplay || '')} &middot; ${mins} min read</div>
</a>`;
}

function renderFeedPageHtml({
  channelFilter = 'all',
  articles = [],
  siteOrigin,
  prefix = './',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const isHome = channelFilter === 'all';
  const isTe = channelFilter === 'telugu';
  const isIn = channelFilter === 'india';
  const isJobs = channelFilter === 'jobs';

  const indiaArticles = articles.filter(a => a.channelId === 'india');
  const teluguArticles = articles.filter(a => a.channelId === 'telugu');

  // Option A: Root `Latest` defaults to English (`india`) first so non-Telugu Indians read cleanly,
  // with a dedicated regional Telugu shelf below; `/te/` and `/in/` remain dedicated single-language editions.
  const filtered = isJobs
    ? []
    : (isHome
      ? (indiaArticles.length ? indiaArticles : articles)
      : articles.filter(a => a.channelId === channelFilter));
  const regionalTelugu = (isHome && indiaArticles.length && teluguArticles.length)
    ? teluguArticles.slice(0, teluguArticles.length >= 6 ? 6 : 3)
    : [];

  const lang = isTe ? 'te' : 'en';
  const ogLocale = isTe ? 'te_IN' : 'en_IN';
  const pageTitle = isTe
    ? 'EnrootOne తెలుగు — తెలంగాణ, ఆంధ్రప్రదేశ్ తాజా వార్తలు'
    : (isIn ? 'EnrootOne India — National Policy, Economy, Tech & Civic News'
      : (isJobs ? 'EnrootOne Jobs — Upcoming Recruitment & Exam Notifications'
        : 'EnrootOne — India Breaking News, Policy, Tech & Telugu Editions'));
  const pageDesc = isTe
    ? 'తెలంగాణ, ఆంధ్రప్రదేశ్ ప్రభుత్వ పథకాలు, ఉద్యోగ నోటిఫికేషన్లు, మెట్రో, వాతావరణం మరియు ముఖ్య వార్తలు.'
    : (isIn ? 'Concise, verified India news covering economy, public policy, railways, science, and civic alerts.'
      : (isJobs ? 'Dedicated hub for TGPSC, APPSC, DSC, SSC, RRB, and public-sector job alerts, exam schedules, and hall tickets.'
        : 'Verified digital newsroom covering national India updates in English plus dedicated Telangana & Andhra Pradesh reporting in Telugu.'));
  const relSelf = isTe ? 'te/' : (isIn ? 'in/' : (isJobs ? 'jobs/' : ''));
  const activeNav = isTe ? 'te' : (isIn ? 'in' : (isJobs ? 'jobs' : 'home'));

  const lead = filtered[0] || null;
  const briefing = filtered.slice(1, 4);
  const gridStories = isHome ? filtered.slice(4, 16) : filtered.slice(1, 61);

  const regionFull = isTe
    ? 'తెలంగాణ · ఆంధ్రప్రదేశ్'
    : (isIn ? 'National India Edition' : (isJobs ? 'TGPSC · APPSC · SSC · RRB' : 'India Edition · తెలుగు · Jobs'));
  const regionCompact = isTe
    ? 'తెలంగాణ · ఏపీ'
    : (isIn ? 'India Edition' : (isJobs ? 'Jobs & Exams' : 'India · తెలుగు'));

  const editionBarHtml = `<div class="edition-bar">
    <span class="edition-live"><span class="edition-dot"></span><span><span class="edition-full">${escapeHtml(formatEditionBannerDate(lang))}</span><span class="edition-compact">${escapeHtml(formatCompactEditionDate(lang))}</span> &middot; IST</span></span>
    <span class="edition-region"><span class="edition-full">${regionFull}</span><span class="edition-compact">${regionCompact}</span></span>
  </div>`;

  let bodyHtml = '';
  if (!filtered.length) {
    bodyHtml = isJobs
      ? `${editionBarHtml}<section aria-label="Jobs Desk">
      <div class="section-bar">
        <h1 class="section-title">Jobs &amp; Exam Notifications</h1>
        <span class="section-sub">Coming Soon</span>
      </div>
      <div class="empty-state">
        <span class="badge guide">JOBS DESK &middot; LAUNCHING SOON</span>
        <h2>Dedicated Job Notifications Hub</h2>
        <p>Verified recruitment calendars, hall ticket dates, and official exam updates across TGPSC, APPSC, SSC, RRB, and central agencies will appear here soon.</p>
        <div class="social-follow" style="justify-content:center">
          <a class="social-btn" href="${prefix}">Latest News</a>
          <a class="social-btn" href="${prefix}in/">India Edition</a>
          <a class="social-btn" href="${prefix}te/">తెలుగు వార్తలు</a>
        </div>
      </div>
    </section>`
      : `${editionBarHtml}<section class="empty-state">
      <span class="badge">LIVE AUTOMATED NEWSROOM</span>
      <h2>${isTe ? 'తెలుగు వార్తల విభాగం సిద్ధంగా ఉంది' : 'EnrootOne Digital Newsroom Is Live'}</h2>
      <p>${isTe
        ? 'తెలంగాణ మరియు ఆంధ్రప్రదేశ్ తాజా వార్తలు త్వరలోనే ఇక్కడ కనిపిస్తాయి.'
        : 'Every verified story published by our Telugu and India desks automatically appears here with full regional context and video coverage.'}</p>
      <div class="social-follow" style="justify-content:center">
        <a class="social-btn" href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">Facebook Telugu</a>
        <a class="social-btn" href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">Facebook India</a>
        <a class="social-btn" href="${prefix}about.html">About Newsroom</a>
      </div>
    </section>`;
  } else {
    const leadHref = `${prefix}${resolveArticleRelPath(lead)}`;
    const leadIsIn = lead.channelId === 'india';
    const leadExcerpt = lead.metaDescription || lead.paragraphs?.[0] || '';
    const leadCardHtml = `<a class="hero-card" lang="${escapeHtml(lead.lang || 'en')}" href="${leadHref}">
      <div class="hero-media">
        ${renderThumbnailMarkup(lead, true, { prefix })}
      </div>
      <div class="hero-body">
        <div class="meta-row">
          <span class="${leadIsIn ? 'badge india' : 'badge'}">${leadIsIn ? 'INDIA' : 'తెలుగు'}</span>
          ${renderVideoBadge(lead)}
          <span>${escapeHtml(lead.beat || '')}</span>
        </div>
        <h2 class="hero-title">${escapeHtml(lead.headline)}</h2>
        ${leadExcerpt ? `<p class="hero-desc">${escapeHtml(leadExcerpt)}</p>` : ''}
        <div class="hero-foot">
          <span class="hero-foot-meta">${escapeHtml(lead.locationDisplay || '')} &middot; ${escapeHtml(formatReadableIstDate(lead.publishedAt, lead.lang))}</span>
          <span class="read-more">${lead.lang === 'te' ? 'పూర్తి వార్త చదవండి' : 'Read full report'} &rarr;</span>
        </div>
      </div>
    </a>`;

    const frontStageHtml = briefing.length
      ? `<div class="frontpage-grid">
          ${leadCardHtml}
          <aside class="briefing-panel" aria-label="Top Headlines">
            <div class="briefing-head">
              <h2>${isTe ? 'ప్రధాన వార్తలు' : 'Top Briefing'}</h2>
              <span class="section-sub">Fast Read</span>
            </div>
            <div class="briefing-list">
              ${briefing.map(b => renderBriefingItemHtml(b, prefix)).join('\n')}
            </div>
          </aside>
        </div>`
      : `<div style="margin-bottom:28px">${leadCardHtml}</div>`;

    const extraIndiaHtml = gridStories.length >= 3
      ? `<div id="news-grid" class="news-grid">
        ${gridStories.map(a => renderCardHtml(a, prefix)).join('\n')}
      </div>`
      : (gridStories.length > 0
        ? `<div class="recommend-grid">
        ${gridStories.map(item => {
          const isGuide = item.keepForever || item.viralityAngle === 'SAVABLE_GUIDE';
          const mins = estimateReadingMinutes(item);
          return `<a class="rec-card" lang="${escapeHtml(item.lang || 'en')}" href="${prefix}${resolveArticleRelPath(item)}">
            <div class="meta-row">
              <span class="${item.channelId === 'india' ? 'badge india' : 'badge'}">${item.channelId === 'india' ? 'INDIA' : 'తెలుగు'}</span>
              ${isGuide ? '<span class="badge guide">GUIDE</span>' : ''}
              <span>${escapeHtml(item.beat || '')}</span>
            </div>
            <h3>${escapeHtml(item.headline)}</h3>
            <div class="rec-meta">${escapeHtml(item.locationDisplay || '')} &middot; ${mins} min read</div>
          </a>`;
        }).join('\n')}
      </div>`
        : '');

    const regionalTeluguHtml = regionalTelugu.length
      ? `<section class="regional-section" lang="te" aria-label="Telugu Regional News">
        <div class="section-bar">
          <h2 class="section-title">తెలుగు వార్తలు &middot; TS &amp; AP</h2>
          <a class="section-link" href="${prefix}te/">All తెలుగు (${teluguArticles.length}) &rarr;</a>
        </div>
        <div class="news-grid">
          ${regionalTelugu.map(a => renderCardHtml(a, prefix)).join('\n')}
        </div>
      </section>`
      : '';

    const nonLead = filtered.filter(a => a.id !== lead?.id);
    const guideItems = nonLead.filter(a => a.keepForever || a.viralityAngle === 'SAVABLE_GUIDE');
    let recommendedItems = guideItems.slice(0, 4);
    if (recommendedItems.length < 2) {
      const usedIds = new Set(recommendedItems.map(a => a.id));
      const fallbackItems = nonLead.filter(a => !usedIds.has(a.id));
      recommendedItems = [...recommendedItems, ...fallbackItems].slice(0, 4);
    }

    bodyHtml = `${editionBarHtml}<section aria-label="Top Stories">
      <div class="section-bar">
        <h1 class="section-title">${isTe ? 'తెలుగు వార్తలు &middot; TS &amp; AP' : (isIn ? 'India Desk &middot; Top Reports' : 'Latest India &amp; National News')}</h1>
        ${isHome && teluguArticles.length
          ? `<a class="section-link" href="${prefix}te/" lang="te">తెలుగు వార్తలు &rarr;</a>`
          : `<span class="section-sub">${filtered.length} Verified ${filtered.length === 1 ? 'Story' : 'Stories'}</span>`}
      </div>
      ${frontStageHtml}
      ${renderAdSlotHtml(adsenseClient, Boolean(adsenseClient), 'home-top')}
      ${extraIndiaHtml}
      ${regionalTeluguHtml}
      ${renderRecommendationsHtml({
        items: recommendedItems,
        prefix,
        heading: isTe ? 'ముఖ్య గైడ్‌లు & ఎక్స్‌ప్లైనర్లు' : 'Recommended Guides & Explainers',
        sublabel: 'High Utility'
      })}
    </section>`;
  }

  return renderHtmlShell({
    lang,
    title: pageTitle,
    description: pageDesc,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, relSelf),
    ogType: 'website',
    ogImage: resolveWebAssetUrl(lead?.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: pageTitle,
      description: pageDesc,
      url: resolveCanonicalUrl(siteOrigin, relSelf)
    }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: {
      activeNav,
      tagLabel: isTe ? 'తెలుగు వార్తలు' : (isIn ? 'India Edition' : (isJobs ? 'Jobs & Exams' : 'Bilingual Newsroom'))
    },
    mainHtml: bodyHtml
  });
}

function renderArticlePageHtml({
  article,
  relatedArticles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const canonicalUrl = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(article));
  const isIndia = article.channelId === 'india';
  const allowAds = Boolean(adsenseClient) && article.adSenseAllowed !== false && !article.isSensitive;
  const dateText = formatReadableIstDate(article.publishedAt, article.lang);
  const readMins = estimateReadingMinutes(article);
  const deskName = isIndia ? 'EnrootOne India Desk' : 'EnrootOne Telugu Desk';
  const waShareHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${article.headline}\n${canonicalUrl}`)}`;

  const newsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
    headline: article.headline,
    description: article.metaDescription || article.paragraphs?.[0] || article.headline,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt || article.publishedAt,
    inLanguage: article.lang,
    articleSection: article.beat || 'News',
    author: { '@type': 'Organization', name: deskName },
    publisher: { '@type': 'Organization', name: 'EnrootOne' },
    ...(article.imageUrl ? { image: [resolveWebAssetUrl(article.imageUrl, { siteOrigin, absolute: true })] } : {})
  };

  const jsonLdBlocks = [
    newsJsonLd,
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'EnrootOne', item: resolveCanonicalUrl(siteOrigin, '') },
        { '@type': 'ListItem', position: 2, name: isIndia ? 'India' : 'Telugu', item: resolveCanonicalUrl(siteOrigin, `${channelPathSegment(article.channelId)}/`) },
        { '@type': 'ListItem', position: 3, name: article.headline, item: canonicalUrl }
      ]
    }
  ];
  if (Array.isArray(article.faqs) && article.faqs.length) {
    jsonLdBlocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: article.faqs.map(f => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    });
  }

  const igEmbedUrl = !article.youtubeId ? extractInstagramReelEmbedUrl(article.instagramUrl) : '';
  const reelButtonsHtml = article.mode === 'video' && !article.youtubeId && (article.instagramUrl || article.facebookUrl)
    ? `<section class="reel-callout" aria-label="${article.lang === 'te' ? 'వీడియో రీల్' : 'Video Reel'}">
        <div class="reel-callout-head">
          <span class="badge video">REEL</span>
          <span>${article.lang === 'te' ? 'అధికారిక వీడియో రీల్ ఇక్కడ చూడండి' : 'Watch this report on Instagram &amp; Facebook Reels'}</span>
        </div>
        <div class="reel-callout-actions">
          ${igEmbedUrl ? `<button type="button" class="reel-play-btn" id="play-ig-reel-btn" data-embed="${escapeHtml(igEmbedUrl)}" aria-expanded="false">&#9654; ${article.lang === 'te' ? 'వీడియో ఇక్కడే చూడండి' : 'Play Video Clip'}</button>` : ''}
          ${article.instagramUrl ? `<a class="social-btn" href="${escapeHtml(article.instagramUrl)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'Instagram రీల్' : 'Watch on Instagram Reels'} &rarr;</a>` : ''}
          ${article.facebookUrl ? `<a class="social-btn" href="${escapeHtml(article.facebookUrl)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'Facebook రీల్' : 'Watch on Facebook Reels'} &rarr;</a>` : ''}
        </div>
        ${igEmbedUrl ? `<div id="inline-reel-stage" class="reel-stage-wrap" hidden></div>` : ''}
      </section>`
    : '';

  const heroOrVideoHtml = article.youtubeId
    ? `<div class="video-stage">
        <div id="video-loader" class="video-loader" role="status">
          <div class="spinner-ring" aria-hidden="true"></div>
          <span id="video-loader-text">${article.lang === 'te' ? 'వీడియో ప్లేయర్ లోడ్ అవుతోంది…' : 'Loading YouTube Shorts player…'}</span>
        </div>
        <iframe id="article-video-frame" src="https://www.youtube-nocookie.com/embed/${escapeHtml(article.youtubeId)}?rel=0" title="${escapeHtml(article.headline)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
      </div>`
    : `${article.imageUrl ? `<figure class="article-hero">${renderThumbnailMarkup(article, true, { prefix })}</figure>` : ''}${reelButtonsHtml}`;

  const highlightsHtml = Array.isArray(article.highlights) && article.highlights.length
    ? `<section class="highlights-box" aria-label="Key Highlights">
        <h2>${article.lang === 'te' ? 'ముఖ్యాంశాలు' : 'Key Highlights'}</h2>
        <ul>${article.highlights.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
      </section>`
    : '';

  const faqsHtml = Array.isArray(article.faqs) && article.faqs.length
    ? `<section class="faq-box" aria-label="Frequently Asked Questions">
        <h2>${article.lang === 'te' ? 'తరచుగా అడిగే ప్రశ్నలు' : 'Quick Questions & Answers'}</h2>
        ${article.faqs.map(f => `<div class="faq-item"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`).join('')}
      </section>`
    : '';

  const midParaIdx = Math.max(1, Math.floor((article.paragraphs?.length || 0) / 2));
  const proseParts = (article.paragraphs || []).map((p, idx) => {
    const pHtml = `<p>${escapeHtml(p)}</p>`;
    return idx + 1 === midParaIdx ? `${pHtml}\n${renderAdSlotHtml(adsenseClient, allowAds, 'mid-article')}` : pHtml;
  });

  const mainHtml = `<nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="${prefix}">Latest</a>
    <span aria-hidden="true">&rsaquo;</span>
    <a href="${prefix}${channelPathSegment(article.channelId)}/">${isIndia ? 'India' : 'తెలుగు'}</a>
    ${article.beat ? `<span aria-hidden="true">&rsaquo;</span><span>${escapeHtml(article.beat)}</span>` : ''}
  </nav>
  <div class="article-wrap">
    <article class="article-main" data-sensitive="${article.isSensitive ? 'true' : 'false'}">
      <div class="meta-row">
        <span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>
        ${article.kicker ? `<span class="badge">${escapeHtml(article.kicker)}</span>` : ''}
        <span>${escapeHtml(article.beat || '')}</span>
        <span>&middot;</span>
        <span>${readMins} min read</span>
      </div>
      <h1 class="article-headline">${escapeHtml(article.headline)}</h1>
      ${article.metaDescription ? `<p class="article-dek">${escapeHtml(article.metaDescription)}</p>` : ''}
      <div class="byline-bar">
        <span>By <strong>${escapeHtml(deskName)}</strong> &middot; ${escapeHtml(article.locationDisplay || '')}</span>
        <time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(dateText)}</time>
      </div>
      <div class="share-strip" aria-label="Share this story">
        <a class="share-btn" href="${escapeHtml(waShareHref)}" target="_blank" rel="noopener noreferrer">${article.lang === 'te' ? 'WhatsAppలో షేర్ చేయండి' : 'Share on WhatsApp'}</a>
        <button type="button" class="share-btn" id="copy-story-link">${article.lang === 'te' ? 'లింక్ కాపీ' : 'Copy Link'}</button>
      </div>
      ${renderAdSlotHtml(adsenseClient, allowAds, 'top-article')}
      ${heroOrVideoHtml}
      <div class="article-prose">
        ${proseParts.join('\n')}
      </div>
      ${highlightsHtml}
      ${faqsHtml}
      ${renderAdSlotHtml(adsenseClient, allowAds, 'bottom-article')}
      <div class="article-attribution">
        <div>
          <strong>Source:</strong> ${escapeHtml(article.publisher || deskName)}
          ${article.imageCredit ? ` &middot; Visual: ${escapeHtml(article.imageCredit)}` : ''}
          ${article.sourceUrl ? ` &middot; <a href="${escapeHtml(article.sourceUrl)}" target="_blank" rel="nofollow noopener noreferrer">Reference link</a>` : ''}
        </div>
        <div class="social-follow">
          ${article.instagramUrl ? `<a class="social-btn" href="${escapeHtml(article.instagramUrl)}" target="_blank" rel="noopener">Instagram</a>` : ''}
          ${article.facebookUrl ? `<a class="social-btn" href="${escapeHtml(article.facebookUrl)}" target="_blank" rel="noopener">Facebook</a>` : ''}
          ${article.youtubeId ? `<a class="social-btn" href="https://www.youtube.com/shorts/${escapeHtml(article.youtubeId)}" target="_blank" rel="noopener">YouTube Shorts</a>` : ''}
        </div>
      </div>
      ${renderRecommendationsHtml({
        items: relatedArticles.slice(0, 4),
        prefix,
        heading: article.lang === 'te' ? 'తదుపరి చదవండి' : 'Recommended Next Reads',
        sublabel: 'Keep Reading'
      })}
    </article>
    <aside class="sidebar-card" aria-label="Related Stories">
      <h2>${article.lang === 'te' ? 'మరిన్ని వార్తలు' : 'Related Coverage'}</h2>
      <div class="related-list">
        ${relatedArticles.length
          ? relatedArticles.map(r => `<a class="related-item" lang="${escapeHtml(r.lang || 'en')}" href="${prefix}${resolveArticleRelPath(r)}">
              <div class="meta-row"><span>${escapeHtml(r.beat || '')}</span></div>
              <h3>${escapeHtml(r.headline)}</h3>
            </a>`).join('\n')
          : `<p style="font-size:13.5px;color:var(--muted);margin:0;">Browse all recent reports in <a href="${prefix}${channelPathSegment(article.channelId)}/">${isIndia ? 'India Edition' : 'Telugu Edition'}</a>.</p>`}
      </div>
    </aside>
  </div>
  <script>
    (function(){
      var btn=document.getElementById('copy-story-link');
      if(!btn)return;
      var orig=btn.textContent;
      function markCopied(){
        btn.textContent='Copied!';
        if(window.showEnrootToast)window.showEnrootToast('Story link copied');
        setTimeout(function(){btn.textContent=orig;},1800);
      }
      function markFailed(){
        if(window.showEnrootToast)window.showEnrootToast('Could not copy automatically — copy URL from address bar',true);
      }
      btn.addEventListener('click',function(){
        var url=window.location.href;
        if(navigator.clipboard&&navigator.clipboard.writeText){
          navigator.clipboard.writeText(url).then(markCopied,function(){
            try{
              var ta=document.createElement('textarea');
              ta.value=url;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.left='-9999px';
              document.body.appendChild(ta);ta.select();
              var ok=document.execCommand('copy');
              document.body.removeChild(ta);
              if(ok)markCopied();else markFailed();
            }catch(e){markFailed();}
          });
        }else{
          try{
            var ta2=document.createElement('textarea');
            ta2.value=url;ta2.setAttribute('readonly','');ta2.style.position='fixed';ta2.style.left='-9999px';
            document.body.appendChild(ta2);ta2.select();
            var ok2=document.execCommand('copy');
            document.body.removeChild(ta2);
            if(ok2)markCopied();else markFailed();
          }catch(e){markFailed();}
        }
      });
    })();
    (function(){
      var playBtn=document.getElementById('play-ig-reel-btn');
      var stage=document.getElementById('inline-reel-stage');
      if(!playBtn||!stage)return;
      playBtn.addEventListener('click',function(){
        var src=playBtn.getAttribute('data-embed');
        if(!src)return;
        var open=!stage.hasAttribute('hidden');
        if(open){
          stage.setAttribute('hidden','');
          playBtn.setAttribute('aria-expanded','false');
          playBtn.innerHTML='&#9654; ${article.lang === 'te' ? 'వీడియో ఇక్కడే చూడండి' : 'Play Video Clip'}';
          return;
        }
        stage.removeAttribute('hidden');
        playBtn.setAttribute('aria-expanded','true');
        playBtn.textContent='${article.lang === 'te' ? 'వీడియో దాచు' : 'Hide Video Player'}';
        if(!stage.querySelector('iframe')){
          stage.innerHTML='<div class="video-stage"><div class="video-loader" role="status"><div class="spinner-ring" aria-hidden="true"></div><span>Loading Reel player…</span></div><iframe src="'+src.replace(/"/g,'&quot;')+'" title="${escapeHtml(article.headline).replace(/'/g, '')}" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>';
          var fr=stage.querySelector('iframe');
          var ld=stage.querySelector('.video-loader');
          if(fr&&ld){fr.addEventListener('load',function(){ld.setAttribute('hidden','');});}
        }
      });
    })();
  </script>`;

  return renderHtmlShell({
    lang: article.lang,
    title: `${article.seoTitle || article.headline} — EnrootOne`,
    description: article.metaDescription || article.paragraphs?.[0] || article.headline,
    canonicalUrl,
    ogType: 'article',
    ogImage: resolveWebAssetUrl(article.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale: isIndia ? 'en_IN' : 'te_IN',
    prefix,
    buildVersion,
    jsonLdBlocks,
    adsenseClient,
    allowAds,
    ga4Id,
    gscToken,
    includeReadProgress: true,
    headerProps: {
      activeNav: isIndia ? 'in' : 'te',
      tagLabel: isIndia ? 'India Edition' : 'తెలుగు వార్తలు'
    },
    mainHtml
  });
}

function renderNotFoundPageHtml({
  articles = [],
  siteOrigin,
  buildVersion,
  ga4Id = '',
  gscToken = ''
}) {
  const baseHref = resolveWebSiteBasePath(siteOrigin);
  const picks = articles.slice(0, 4);
  const mainHtml = `<section class="empty-state" aria-label="Page Not Found">
    <span class="badge">ERROR 404</span>
    <div class="error-code">404</div>
    <h2>Story or Page Not Found</h2>
    <p>This story URL may have moved, expired after our rolling window, or contains a typo. Explore today&apos;s verified reports across India, Telugu, or Jobs below.</p>
    <div class="social-follow" style="justify-content:center">
      <a class="social-btn" href="${baseHref}">Latest Stories</a>
      <a class="social-btn" href="${baseHref}in/">India Edition</a>
      <a class="social-btn" href="${baseHref}te/">తెలుగు వార్తలు</a>
      <a class="social-btn" href="${baseHref}jobs/">Jobs &amp; Alerts</a>
    </div>
  </section>
  ${renderRecommendationsHtml({
    items: picks,
    prefix: baseHref,
    heading: 'Latest Verified Stories',
    sublabel: 'Continue Reading'
  })}`;

  return renderHtmlShell({
    lang: 'en',
    title: 'Page Not Found (404) — EnrootOne',
    description: 'The requested page could not be found on EnrootOne Newsroom.',
    canonicalUrl: resolveCanonicalUrl(siteOrigin, '404.html'),
    robotsMeta: 'noindex,follow',
    prefix: baseHref,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: {
      activeNav: 'home',
      tagLabel: 'Bilingual Newsroom'
    },
    mainHtml
  });
}

function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSitemapXml({ siteOrigin, articles }) {
  const staticPaths = ['', 'in/', 'te/', 'jobs/', 'about.html', 'editorial-policy.html', 'contact.html', 'terms.html', 'privacy.html', 'data-deletion.html'];
  const urls = [
    ...staticPaths.map(p => ({
      loc: resolveCanonicalUrl(siteOrigin, p),
      lastmod: new Date().toISOString().slice(0, 10)
    })),
    ...articles.map(a => ({
      loc: resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(a)),
      lastmod: String(a.updatedAt || a.publishedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10)
    }))
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${escapeXml(u.lastmod)}</lastmod></url>`).join('\n')}
</urlset>\n`;
}

function buildRssXml({ siteOrigin, articles }) {
  const items = articles.slice(0, 50).map(a => {
    const link = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(a));
    const pubDate = new Date(Date.parse(a.publishedAt || '') || Date.now()).toUTCString();
    return `  <item>
    <title>${escapeXml(a.headline)}</title>
    <link>${escapeXml(link)}</link>
    <guid isPermaLink="true">${escapeXml(link)}</guid>
    <pubDate>${escapeXml(pubDate)}</pubDate>
    <category>${escapeXml(a.beat || 'News')}</category>
    <description>${escapeXml(a.metaDescription || a.paragraphs?.[0] || '')}</description>
  </item>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>EnrootOne — Telugu &amp; India Newsroom</title>
  <link>${escapeXml(resolveCanonicalUrl(siteOrigin, ''))}</link>
  <description>Verified Telangana, Andhra Pradesh &amp; India news updates.</description>
  <language>en-in</language>
${items}
</channel>
</rss>\n`;
}

function injectNoIndexTag(html) {
  if (/name=["']robots["']/i.test(html)) return html;
  return html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="robots" content="noindex,nofollow">');
}

/**
 * Assembles the self-contained static deploy bundle in `_site/` for GitHub Pages.
 */
export async function buildPagesBundle({
  repoRoot = DEFAULT_REPO_ROOT,
  siteDir = '',
  siteOrigin = '',
  adsenseClient = '',
  ga4MeasurementId = '',
  gscVerification = ''
} = {}) {
  const targetDir = siteDir || path.join(repoRoot, '_site');
  const origin = await resolveWebSiteOrigin({ repoRoot, siteOrigin });
  const adInfo = normalizeAdsenseClient(adsenseClient || process.env.ADSENSE_PUB_ID || process.env.ADSENSE_CLIENT_ID || '');
  const activeAdClient = adInfo ? adInfo.client : '';
  const activeGa4Id = normalizeGa4MeasurementId(ga4MeasurementId || process.env.GA4_MEASUREMENT_ID || '');
  const activeGscToken = normalizeGscVerification(gscVerification || process.env.GSC_VERIFICATION || '');
  const buildVersion = Date.now().toString(36);

  await fs.rm(targetDir, { recursive: true, force: true });
  await fs.mkdir(targetDir, { recursive: true });

  await fs.cp(path.join(repoRoot, 'public'), targetDir, { recursive: true });
  await fs.cp(path.join(repoRoot, 'src'), path.join(targetDir, 'src'), { recursive: true });
  await fs.cp(path.join(repoRoot, 'config'), path.join(targetDir, 'config'), { recursive: true });
  try {
    await fs.cp(path.join(repoRoot, 'data'), path.join(targetDir, 'data'), { recursive: true });
  } catch (_) {}

  // Keep Admin & Preview operational while rewriting repo paths and hiding internal pages from search engines
  const entries = await fs.readdir(targetDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const htmlPath = path.join(targetDir, entry.name);
    const raw = await fs.readFile(htmlPath, 'utf8');
    let rewritten = raw
      .replace(/(["'])\.\.\/src\//g, '$1src/')
      .replace(/(["'])\.\.\/config\//g, '$1config/')
      .replace(/(["'])\.\.\/data\//g, '$1data/')
      .replace(/\?v=[^"']+/g, `?v=${buildVersion}`)
      .replace(/styles\/news\.css(?:\?v=[^"']*)?/g, `styles/news.css?v=${buildVersion}`);
    if (entry.name === 'admin.html' || entry.name === 'preview.html') {
      rewritten = injectNoIndexTag(rewritten);
    } else if (/^(?:about|contact|editorial-policy|terms|privacy|data-deletion)\.html$/.test(entry.name)) {
      const navMap = {
        'about.html': 'about',
        'editorial-policy.html': 'policy',
        'contact.html': 'contact',
        'terms.html': 'terms',
        'privacy.html': 'privacy',
        'data-deletion.html': 'data-deletion'
      };
      const tagMap = {
        'about.html': 'News Desk',
        'editorial-policy.html': 'Editorial Standards',
        'contact.html': 'Contact Desk',
        'terms.html': 'Terms of Use',
        'privacy.html': 'Privacy Policy',
        'data-deletion.html': 'Data Deletion'
      };
      const uiScriptRe = /<script\b[^>]*data-enrootone-ui="true"[^>]*>[\s\S]*?<\/script>/i;
      const legacyUiScriptRe = /<script(?:\s+[^>]*)?>\s*\(function\(\)\{[\s\S]*?theme-toggle-btn[\s\S]*?<\/script>/i;
      rewritten = rewritten
        .replace(/<body>/i, () => `<body>\n  ${buildTopChromeHtml({ includeReadProgress: false })}`)
        .replace(/<main(?![^>]*id=)/i, '<main id="main-content"')
        .replace(/<header class="site-header">[\s\S]*?<\/header>/i, () => renderHeaderHtml({ prefix: './', activeNav: navMap[entry.name] || 'home', tagLabel: tagMap[entry.name] || 'Bilingual Newsroom' }))
        .replace(/<footer class="site-footer">[\s\S]*?<\/footer>/i, () => renderFooterHtml({ prefix: './' }))
        .replace(/<\/footer>/i, () => `</footer>\n  ${UI_OVERLAYS_BOTTOM_HTML}`);
      if (uiScriptRe.test(rewritten)) {
        rewritten = rewritten.replace(uiScriptRe, () => UI_CONTROLS_SCRIPT);
      } else {
        rewritten = rewritten.replace(legacyUiScriptRe, () => UI_CONTROLS_SCRIPT);
      }
    }
    await fs.writeFile(htmlPath, rewritten, 'utf8');
  }

  const { articles: loadedArticles } = await loadAllWebArticles({ repoRoot });
  const hasRealArticles = loadedArticles.some(a => !String(a?.id || '').startsWith('demo-'));
  const articles = hasRealArticles
    ? loadedArticles.filter(a => !String(a?.id || '').startsWith('demo-'))
    : loadedArticles;

  // Write unified homepage + dedicated channel hubs
  await fs.writeFile(
    path.join(targetDir, 'index.html'),
    renderFeedPageHtml({
      channelFilter: 'all',
      articles,
      siteOrigin: origin,
      prefix: './',
      buildVersion,
      adsenseClient: activeAdClient,
      ga4Id: activeGa4Id,
      gscToken: activeGscToken
    }),
    'utf8'
  );
  await fs.mkdir(path.join(targetDir, 'te'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'te', 'index.html'),
    renderFeedPageHtml({
      channelFilter: 'telugu',
      articles,
      siteOrigin: origin,
      prefix: '../',
      buildVersion,
      adsenseClient: activeAdClient,
      ga4Id: activeGa4Id,
      gscToken: activeGscToken
    }),
    'utf8'
  );
  await fs.mkdir(path.join(targetDir, 'in'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'in', 'index.html'),
    renderFeedPageHtml({
      channelFilter: 'india',
      articles,
      siteOrigin: origin,
      prefix: '../',
      buildVersion,
      adsenseClient: activeAdClient,
      ga4Id: activeGa4Id,
      gscToken: activeGscToken
    }),
    'utf8'
  );
  await fs.mkdir(path.join(targetDir, 'jobs'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'jobs', 'index.html'),
    renderFeedPageHtml({
      channelFilter: 'jobs',
      articles,
      siteOrigin: origin,
      prefix: '../',
      buildVersion,
      adsenseClient: activeAdClient,
      ga4Id: activeGa4Id,
      gscToken: activeGscToken
    }),
    'utf8'
  );

  // Build static pre-rendered HTML article pages
  for (const article of articles) {
    const seg = channelPathSegment(article.channelId);
    const articleDir = path.join(targetDir, seg, article.slug);
    await fs.mkdir(articleDir, { recursive: true });
    let related = articles
      .filter(a => a.id !== article.id && a.channelId === article.channelId)
      .slice(0, 4);
    if (related.length === 0) {
      related = articles
        .filter(a => a.id !== article.id)
        .slice(0, 4);
    }
    await fs.writeFile(
      path.join(articleDir, 'index.html'),
      renderArticlePageHtml({
        article,
        relatedArticles: related,
        siteOrigin: origin,
        prefix: '../../',
        buildVersion,
        adsenseClient: activeAdClient,
        ga4Id: activeGa4Id,
        gscToken: activeGscToken
      }),
      'utf8'
    );
  }

  // Lightweight feed index & SEO files
  await fs.mkdir(path.join(targetDir, 'data'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'data', 'web-feed.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: articles.length,
      articles: articles.map(a => ({
        id: a.id,
        slug: a.slug,
        url: resolveArticleRelPath(a),
        channelId: a.channelId,
        headline: a.headline,
        beat: a.beat,
        locationDisplay: a.locationDisplay,
        publishedAt: a.publishedAt,
        hasVideo: Boolean(a.youtubeId)
      }))
    }, null, 2),
    'utf8'
  );

  await fs.writeFile(
    path.join(targetDir, '404.html'),
    renderNotFoundPageHtml({
      articles,
      siteOrigin: origin,
      buildVersion,
      ga4Id: activeGa4Id,
      gscToken: activeGscToken
    }),
    'utf8'
  );

  await fs.writeFile(
    path.join(targetDir, 'site.webmanifest'),
    JSON.stringify({
      name: 'EnrootOne Newsroom',
      short_name: 'EnrootOne',
      description: 'Verified Telugu & India bilingual digital newsroom.',
      start_url: resolveWebSiteBasePath(origin),
      scope: resolveWebSiteBasePath(origin),
      display: 'standalone',
      background_color: '#f6f5f0',
      theme_color: '#b42318'
    }, null, 2) + '\n',
    'utf8'
  );

  await fs.writeFile(path.join(targetDir, 'sitemap.xml'), buildSitemapXml({ siteOrigin: origin, articles }), 'utf8');
  await fs.writeFile(path.join(targetDir, 'rss.xml'), buildRssXml({ siteOrigin: origin, articles }), 'utf8');
  await fs.writeFile(
    path.join(targetDir, 'robots.txt'),
    [
      'User-agent: *',
      'Disallow: /admin.html',
      'Disallow: /preview.html',
      'Disallow: /src/',
      'Disallow: /config/',
      'Disallow: /data/state/',
      'Disallow: /data/pending/',
      'Disallow: /data/growth/',
      'Allow: /data/web/media/',
      'Disallow: /data/web/*.json',
      'Allow: /',
      `Sitemap: ${resolveCanonicalUrl(origin, 'sitemap.xml')}`,
      ''
    ].join('\n'),
    'utf8'
  );

  if (adInfo) {
    await fs.writeFile(
      path.join(targetDir, 'ads.txt'),
      `google.com, ${adInfo.pubId}, DIRECT, f08c47fec0942fa0\n`,
      'utf8'
    );
  }

  console.log(`Built static Pages bundle -> ${targetDir} (${articles.length} articles)`);
  return { targetDir, articleCount: articles.length, siteOrigin: origin };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildPagesBundle().catch(err => {
    console.error('build:pages failed:', err.message);
    process.exit(1);
  });
}

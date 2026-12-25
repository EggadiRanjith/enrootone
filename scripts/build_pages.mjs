import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllWebArticles } from '../src/automation/web_publisher.mjs';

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

function channelPathSegment(channelId = 'telugu') {
  return channelId === 'india' ? 'in' : 'te';
}

function resolveArticleRelPath(article) {
  return `${channelPathSegment(article.channelId)}/${article.slug}/`;
}

function resolveCanonicalUrl(siteOrigin, relPath = '') {
  const cleanBase = String(siteOrigin || 'https://enrootone.com').replace(/\/+$/, '');
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  return cleanRel ? `${cleanBase}/${cleanRel}` : `${cleanBase}/`;
}

async function resolveSiteOrigin(repoRoot, explicitOrigin = '') {
  if (explicitOrigin) return explicitOrigin.replace(/\/+$/, '');
  if (process.env.SITE_ORIGIN?.trim()) return process.env.SITE_ORIGIN.trim().replace(/\/+$/, '');
  for (const cnameLoc of [path.join(repoRoot, 'public', 'CNAME'), path.join(repoRoot, 'CNAME')]) {
    try {
      const host = (await fs.readFile(cnameLoc, 'utf8')).trim().split(/\r?\n/)[0].trim();
      if (host && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) {
        return `https://${host}`;
      }
    } catch (_) {}
  }
  const ghRepo = String(process.env.GITHUB_REPOSITORY || '').trim();
  if (ghRepo.includes('/')) {
    const [owner, repo] = ghRepo.split('/');
    if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
      return `https://${owner.toLowerCase()}.github.io`;
    }
    return `https://${owner.toLowerCase()}.github.io/${repo}`;
  }
  return 'https://eggadiranjith.github.io/enrootone';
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

function renderHeaderHtml({ prefix, activeNav = 'home', tagLabel = 'Bilingual Newsroom' }) {
  const cls = key => (activeNav === key ? 'nav-pill active' : 'nav-pill');
  return `<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="${prefix}">
      <span class="brand-mark">E</span>
      <span class="brand-name">EnrootOne</span>
      <span class="brand-tag">${escapeHtml(tagLabel)}</span>
    </a>
    <nav class="nav-links" aria-label="Main Navigation">
      <a class="${cls('home')}" href="${prefix}">Latest</a>
      <a class="${cls('te')}" href="${prefix}te/">తెలుగు</a>
      <a class="${cls('in')}" href="${prefix}in/">India</a>
      <a class="${cls('about')}" href="${prefix}about.html">About</a>
      <a class="${cls('policy')}" href="${prefix}editorial-policy.html">Editorial Policy</a>
      <a class="${cls('contact')}" href="${prefix}contact.html">Contact</a>
    </nav>
  </div>
</header>`;
}

function renderFooterHtml({ prefix }) {
  return `<footer class="site-footer">
  <div class="container footer-inner">
    <span>&copy; 2026 EnrootOne Newsroom. Verified Telangana, Andhra Pradesh &amp; India updates.</span>
    <nav class="footer-links" aria-label="Footer Links">
      <a href="${prefix}about.html">About</a>
      <a href="${prefix}editorial-policy.html">Editorial Policy</a>
      <a href="${prefix}contact.html">Contact</a>
      <a href="${prefix}terms.html">Terms</a>
      <a href="${prefix}privacy.html">Privacy Policy</a>
      <a href="${prefix}data-deletion.html">Data Deletion</a>
      <a href="${prefix}rss.xml">RSS</a>
    </nav>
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
  headerProps = {},
  mainHtml = ''
}) {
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
  <meta name="theme-color" content="#f7f7f5">
  <meta name="robots" content="${escapeHtml(robotsMeta)}">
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
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,500..700;1,6..72,500..700&family=Noto+Sans+Telugu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%2320221f'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='Georgia,serif' font-size='20' font-weight='700' fill='%23f7f7f5'%3EE%3C/text%3E%3C/svg%3E">
  <link rel="alternate" type="application/rss+xml" title="EnrootOne RSS" href="${prefix}rss.xml">
  <link rel="stylesheet" href="${prefix}styles/news.css?v=${escapeHtml(buildVersion)}">
  ${ldHtml}
  ${adsScript}
</head>
<body>
  ${renderHeaderHtml({ prefix, ...headerProps })}
  <main class="news-main">
    <div class="container">
      ${mainHtml}
    </div>
  </main>
  ${renderFooterHtml({ prefix })}
</body>
</html>\n`;
}

function renderThumbnailMarkup(article, eager = false) {
  const safeHeadline = escapeHtml(article.headline);
  const safeFallbackLabel = escapeHtml(article.kicker || article.beat || 'EnrootOne News');
  if (article.imageUrl) {
    return `<img src="${escapeHtml(article.imageUrl)}" alt="${safeHeadline}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">
      <div class="card-thumb-fallback" style="display:none">${safeFallbackLabel}</div>`;
  }
  return `<div class="card-thumb-fallback">${safeFallbackLabel}</div>`;
}

function renderCardHtml(article, prefix) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const isIndia = article.channelId === 'india';
  const langLabel = isIndia ? 'INDIA' : 'తెలుగు';
  const badgeCls = isIndia ? 'badge india' : 'badge';
  const excerpt = article.metaDescription || article.paragraphs?.[0] || '';
  const dateLabel = formatReadableIstDate(article.publishedAt, article.lang);

  return `<a class="news-card" href="${href}" data-channel="${escapeHtml(article.channelId)}" data-beat="${escapeHtml(article.beat)}" data-mode="${escapeHtml(article.mode)}">
  <div class="card-thumb">
    ${renderThumbnailMarkup(article, false)}
  </div>
  <div class="card-content">
    <div class="meta-row">
      <span class="${badgeCls}">${langLabel}</span>
      ${article.youtubeId ? '<span class="badge video">VIDEO</span>' : ''}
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

function renderFeedPageHtml({
  channelFilter = 'all',
  articles = [],
  siteOrigin,
  prefix = './',
  buildVersion,
  adsenseClient = ''
}) {
  const filtered = channelFilter === 'all'
    ? articles
    : articles.filter(a => a.channelId === channelFilter);

  const isTe = channelFilter === 'telugu';
  const isIn = channelFilter === 'india';
  const lang = isTe ? 'te' : 'en';
  const ogLocale = isTe ? 'te_IN' : 'en_IN';
  const pageTitle = isTe
    ? 'EnrootOne తెలుగు — తెలంగాణ, ఆంధ్రప్రదేశ్ తాజా వార్తలు'
    : (isIn ? 'EnrootOne India — National Policy, Economy, Tech & Civic News'
      : 'EnrootOne — Telugu & India Verified Digital Newsroom');
  const pageDesc = isTe
    ? 'తెలంగాణ, ఆంధ్రప్రదేశ్ ప్రభుత్వ పథకాలు, ఉద్యోగ నోటిఫికేషన్లు, మెట్రో, వాతావరణం మరియు ముఖ్య వార్తలు.'
    : (isIn ? 'Concise, verified India news covering economy, public policy, railways, science, and civic alerts.'
      : 'Verified bilingual digital newsroom covering Telangana & Andhra Pradesh in Telugu and national India updates in English.');
  const relSelf = isTe ? 'te/' : (isIn ? 'in/' : '');
  const activeNav = isTe ? 'te' : (isIn ? 'in' : 'home');

  const lead = filtered[0] || null;
  const rest = filtered.slice(1, 61);
  const beats = [...new Set(filtered.map(a => a.beat).filter(Boolean))].slice(0, 7);

  let bodyHtml = '';
  if (!filtered.length) {
    bodyHtml = `<section class="empty-state">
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
    const leadHtml = `<a class="hero-card" href="${leadHref}">
      <div class="hero-media">
        ${renderThumbnailMarkup(lead, true)}
      </div>
      <div class="hero-body">
        <div class="meta-row">
          <span class="${leadIsIn ? 'badge india' : 'badge'}">${leadIsIn ? 'INDIA' : 'తెలుగు'}</span>
          ${lead.youtubeId ? '<span class="badge video">SHORTS</span>' : ''}
          <span>${escapeHtml(lead.beat || '')}</span>
          <span>&middot;</span>
          <span>${escapeHtml(formatReadableIstDate(lead.publishedAt, lead.lang))}</span>
        </div>
        <h2 class="hero-title">${escapeHtml(lead.headline)}</h2>
        ${leadExcerpt ? `<p class="hero-desc">${escapeHtml(leadExcerpt)}</p>` : ''}
        <span class="read-more">${lead.lang === 'te' ? 'పూర్తి వార్త చదవండి' : 'Read full report'} &rarr;</span>
      </div>
    </a>`;

    const chipsHtml = [
      `<button type="button" class="filter-chip active" data-filter="all">All (${filtered.length})</button>`,
      ...beats.map(b => `<button type="button" class="filter-chip" data-filter="${escapeHtml(b)}">${escapeHtml(b)}</button>`)
    ].join('');

    bodyHtml = `<section aria-label="Top Stories">
      <div class="section-bar">
        <h1 class="section-title">${isTe ? 'తెలుగు వార్తలు · TS & AP' : (isIn ? 'India Desk · Top Reports' : 'Latest Across EnrootOne')}</h1>
        <span class="section-sub">${filtered.length} Verified ${filtered.length === 1 ? 'Story' : 'Stories'}</span>
      </div>
      ${leadHtml}
      ${renderAdSlotHtml(adsenseClient, Boolean(adsenseClient), 'home-top')}
      <div class="filter-strip">
        <div class="chip-row" role="group" aria-label="Filter by beat">${chipsHtml}</div>
        <input id="news-search-input" class="search-input" type="search" placeholder="${isTe ? 'వార్తలు వెతకండి…' : 'Search headlines, cities…'}" aria-label="Search articles">
      </div>
      <div id="news-grid" class="news-grid">
        ${rest.map(a => renderCardHtml(a, prefix)).join('\n')}
      </div>
    </section>
    <script>
      (function () {
        var grid = document.getElementById('news-grid');
        var input = document.getElementById('news-search-input');
        var chips = document.querySelectorAll('.filter-chip');
        if (!grid) return;
        var activeBeat = 'all';
        function applyFilter() {
          var q = (input ? input.value : '').trim().toLowerCase();
          var cards = grid.querySelectorAll('.news-card');
          for (var i = 0; i < cards.length; i++) {
            var card = cards[i];
            var beat = card.getAttribute('data-beat') || '';
            var text = (card.textContent || '').toLowerCase();
            var matchBeat = activeBeat === 'all' || beat === activeBeat;
            var matchText = !q || text.indexOf(q) !== -1;
            card.style.display = (matchBeat && matchText) ? '' : 'none';
          }
        }
        for (var c = 0; c < chips.length; c++) {
          chips[c].addEventListener('click', function () {
            for (var j = 0; j < chips.length; j++) chips[j].classList.remove('active');
            this.classList.add('active');
            activeBeat = this.getAttribute('data-filter') || 'all';
            applyFilter();
          });
        }
        if (input) input.addEventListener('input', applyFilter);
      })();
    </script>`;
  }

  return renderHtmlShell({
    lang,
    title: pageTitle,
    description: pageDesc,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, relSelf),
    ogType: 'website',
    ogImage: lead?.imageUrl || '',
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
    headerProps: {
      activeNav,
      tagLabel: isTe ? 'తెలుగు వార్తలు' : (isIn ? 'India Edition' : 'Bilingual Newsroom')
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
  adsenseClient = ''
}) {
  const canonicalUrl = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(article));
  const isIndia = article.channelId === 'india';
  const allowAds = Boolean(adsenseClient) && article.adSenseAllowed !== false && !article.isSensitive;
  const dateText = formatReadableIstDate(article.publishedAt, article.lang);
  const deskName = isIndia ? 'EnrootOne India Desk' : 'EnrootOne Telugu Desk';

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
    ...(article.imageUrl ? { image: [article.imageUrl] } : {})
  };

  const jsonLdBlocks = [newsJsonLd];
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

  const heroOrVideoHtml = article.youtubeId
    ? `<div class="video-stage">
        <iframe src="https://www.youtube-nocookie.com/embed/${escapeHtml(article.youtubeId)}?rel=0" title="${escapeHtml(article.headline)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
      </div>`
    : (article.imageUrl
      ? `<figure class="article-hero">${renderThumbnailMarkup(article, true)}</figure>`
      : '');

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

  const mainHtml = `<div class="article-wrap">
    <article class="article-main" data-sensitive="${article.isSensitive ? 'true' : 'false'}">
      <div class="meta-row">
        <span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>
        ${article.kicker ? `<span class="badge">${escapeHtml(article.kicker)}</span>` : ''}
        <span>${escapeHtml(article.beat || '')}</span>
      </div>
      <h1 class="article-headline">${escapeHtml(article.headline)}</h1>
      ${article.metaDescription ? `<p class="article-dek">${escapeHtml(article.metaDescription)}</p>` : ''}
      <div class="byline-bar">
        <span>By <strong>${escapeHtml(deskName)}</strong> &middot; ${escapeHtml(article.locationDisplay || '')}</span>
        <time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(dateText)}</time>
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
    </article>
    <aside class="sidebar-card" aria-label="Related Stories">
      <h2>${article.lang === 'te' ? 'మరిన్ని వార్తలు' : 'Related Coverage'}</h2>
      <div class="related-list">
        ${relatedArticles.length
          ? relatedArticles.map(r => `<a class="related-item" href="${prefix}${resolveArticleRelPath(r)}">
              <div class="meta-row"><span>${escapeHtml(r.beat || '')}</span></div>
              <h3>${escapeHtml(r.headline)}</h3>
            </a>`).join('\n')
          : `<p style="font-size:13.5px;color:var(--muted);margin:0;">Browse all recent reports in <a href="${prefix}${channelPathSegment(article.channelId)}/">${isIndia ? 'India Edition' : 'Telugu Edition'}</a>.</p>`}
      </div>
    </aside>
  </div>`;

  return renderHtmlShell({
    lang: article.lang,
    title: `${article.seoTitle || article.headline} — EnrootOne`,
    description: article.metaDescription || article.paragraphs?.[0] || article.headline,
    canonicalUrl,
    ogType: 'article',
    ogImage: article.imageUrl || '',
    ogLocale: isIndia ? 'en_IN' : 'te_IN',
    prefix,
    buildVersion,
    jsonLdBlocks,
    adsenseClient,
    allowAds,
    headerProps: {
      activeNav: isIndia ? 'in' : 'te',
      tagLabel: isIndia ? 'India Edition' : 'తెలుగు వార్తలు'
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
  const staticPaths = ['', 'te/', 'in/', 'about.html', 'editorial-policy.html', 'contact.html', 'terms.html', 'privacy.html', 'data-deletion.html'];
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
  adsenseClient = ''
} = {}) {
  const targetDir = siteDir || path.join(repoRoot, '_site');
  const origin = await resolveSiteOrigin(repoRoot, siteOrigin);
  const adInfo = normalizeAdsenseClient(adsenseClient || process.env.ADSENSE_PUB_ID || process.env.ADSENSE_CLIENT_ID || '');
  const activeAdClient = adInfo ? adInfo.client : '';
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
      .replace(/\?v=[^"']+/g, `?v=${buildVersion}`);
    if (entry.name === 'admin.html' || entry.name === 'preview.html') {
      rewritten = injectNoIndexTag(rewritten);
    }
    await fs.writeFile(htmlPath, rewritten, 'utf8');
  }

  const { articles } = await loadAllWebArticles({ repoRoot });

  // Write unified homepage + dedicated channel hubs
  await fs.writeFile(
    path.join(targetDir, 'index.html'),
    renderFeedPageHtml({ channelFilter: 'all', articles, siteOrigin: origin, prefix: './', buildVersion, adsenseClient: activeAdClient }),
    'utf8'
  );
  await fs.mkdir(path.join(targetDir, 'te'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'te', 'index.html'),
    renderFeedPageHtml({ channelFilter: 'telugu', articles, siteOrigin: origin, prefix: '../', buildVersion, adsenseClient: activeAdClient }),
    'utf8'
  );
  await fs.mkdir(path.join(targetDir, 'in'), { recursive: true });
  await fs.writeFile(
    path.join(targetDir, 'in', 'index.html'),
    renderFeedPageHtml({ channelFilter: 'india', articles, siteOrigin: origin, prefix: '../', buildVersion, adsenseClient: activeAdClient }),
    'utf8'
  );

  // Build static pre-rendered HTML article pages (instant loading, SEO/Discover metadata, STRICT_FACTUAL 0-ad guard)
  for (const article of articles) {
    const seg = channelPathSegment(article.channelId);
    const articleDir = path.join(targetDir, seg, article.slug);
    await fs.mkdir(articleDir, { recursive: true });
    const related = articles
      .filter(a => a.id !== article.id && a.channelId === article.channelId)
      .slice(0, 4);
    await fs.writeFile(
      path.join(articleDir, 'index.html'),
      renderArticlePageHtml({
        article,
        relatedArticles: related,
        siteOrigin: origin,
        prefix: '../../',
        buildVersion,
        adsenseClient: activeAdClient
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
      'Disallow: /data/web/',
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

import {
  escapeHtml,
  estimateReadingMinutes,
  formatCompactIstDate,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveWebAssetUrl,
  buildResponsiveImageAttrs
} from './utils.mjs';
import { iconSvg, playIconSvg } from './icons.mjs';

export function resolveCoverTheme(article = {}) {
  const key = `${article.beat || ''} ${article.kicker || ''} ${article.category || ''}`.toLowerCase();
  if (/\b(?:metro|infra|infrastructure|transport|rail|railways|highway|road|bridge|airport)\b/.test(key)) {
    return { cls: 'metro', icon: 'train' };
  }
  if (/\b(?:business|economy|economic|money|market|markets|finance|bank|banking|rbi|tax|refund|budget)\b/.test(key)) {
    return { cls: 'economy', icon: 'trending' };
  }
  if (/\b(?:job|jobs|exam|exams|education|ssc|upsc|recruit|recruitment|career|school|college|student)\b/.test(key)) {
    return { cls: 'jobs', icon: 'graduationCap' };
  }
  if (/\b(?:culture|devotional|tirumala|temple|festival|spiritual|christmas|heritage)\b/.test(key)) {
    return { cls: 'culture', icon: 'sparkles' };
  }
  if (/\b(?:cinema|film|movie|movies|entertainment|music|ott|actor|tollywood|bollywood)\b/.test(key)) {
    return { cls: 'cinema', icon: 'film' };
  }
  if (/\b(?:sport|sports|cricket|football|match|olympics|ipl|badminton|tennis)\b/.test(key)) {
    return { cls: 'sports', icon: 'trophy' };
  }
  if (/\b(?:crime|court|courts|law|safety|legal|police|arrest|scam|fraud)\b/.test(key)) {
    return { cls: 'law', icon: 'shield' };
  }
  if (/\b(?:weather|rain|cyclone|alert|flood|heatwave|storm|monsoon)\b/.test(key)) {
    return { cls: 'weather', icon: 'cloudRain' };
  }
  if (/\b(?:health|medical|hospital|civic|water|power|sanitation)\b/.test(key)) {
    return { cls: 'health', icon: 'heartPulse' };
  }
  if (/\b(?:politics|policy|parliament|government|govt|cabinet|election|minister|cm|pm)\b/.test(key)) {
    return { cls: 'politics', icon: 'landmark' };
  }
  return article.channelId === 'telugu'
    ? { cls: 'telugu', icon: 'newspaper' }
    : { cls: 'brand', icon: 'newspaper' };
}

export function renderVideoBadge(article = {}) {
  const isTe = article?.lang === 'te' || article?.channelId === 'telugu';
  if (article?.youtubeId) return `<span class="badge video">${isTe ? 'షార్ట్స్' : 'SHORTS'}</span>`;
  if (article?.mode === 'video') return `<span class="badge video">${isTe ? 'రీల్' : 'REEL'}</span>`;
  return '';
}

export function renderCardPrimaryPill(article = {}) {
  const videoPill = renderVideoBadge(article);
  if (videoPill) return videoPill;
  const isTe = article?.lang === 'te' || article?.channelId === 'telugu';
  if (article.keepForever || article.viralityAngle === 'SAVABLE_GUIDE') {
    return `<span class="badge guide">${isTe ? 'మార్గదర్శి' : 'GUIDE'}</span>`;
  }
  const isIndia = article.channelId === 'india';
  return `<span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>`;
}

export function renderThumbnailMarkup(article, eager = false, { prefix = './', heroFallback = false } = {}) {
  const safeHeadline = escapeHtml(article.headline);
  const isIndia = article.channelId === 'india';
  const theme = resolveCoverTheme(article);
  const isTe = article?.lang === 'te' || article?.channelId === 'telugu';
  const kickerTag = escapeHtml(article.beat || article.kicker || (article.mode === 'video' ? (isTe ? 'రీల్' : 'REEL') : (isIndia ? 'INDIA' : 'తెలుగు')));
  const locText = escapeHtml(article.locationDisplay || (isIndia ? 'India' : 'తెలంగాణ & ఆంధ్రప్రదేశ్'));
  const fallbackHtml = `<div class="card-thumb-fallback cover-art theme-${theme.cls}${isIndia ? ' is-india' : ''}">
    <div class="cover-art-shape" aria-hidden="true"></div>
    <div class="cover-art-watermark" aria-hidden="true">${iconSvg(theme.icon, 96)}</div>
    <div class="cover-art-icon" aria-hidden="true">${iconSvg(theme.icon, 24)}</div>
    <div class="cover-art-meta">
      <div class="fallback-title">${kickerTag}</div>
      <div class="fallback-foot">${locText}</div>
    </div>
  </div>`;
  const imgSrc = resolveWebAssetUrl(article.imageUrl, { prefix });
  if (imgSrc) {
    const resp = buildResponsiveImageAttrs(imgSrc, { eager });
    const extraAttrs = `${resp.srcset ? ` srcset="${escapeHtml(resp.srcset)}" sizes="${escapeHtml(resp.sizes)}"` : ''}${eager ? ' fetchpriority="high"' : ''}`;
    return `<div class="media-shimmer">
      ${fallbackHtml}
      <img class="media-img" src="${escapeHtml(resp.src)}"${extraAttrs} alt="${safeHeadline}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('is-loaded');" onerror="this.style.display='none';">
    </div>`;
  }
  return fallbackHtml;
}

export function renderBreakingBandHtml(articles = [], prefix = './') {
  const urgent = (articles || []).find(a =>
    a && (/^(?:ALERT|BREAKING)$/i.test(String(a.kicker || '').trim()) || String(a.priority || '').startsWith('1-'))
  );
  if (!urgent) return '';
  const isTe = urgent?.lang === 'te' || urgent?.channelId === 'telugu';
  const isAlert = /^ALERT$/i.test(String(urgent.kicker || '').trim());
  const stamp = isAlert ? (isTe ? 'హెచ్చరిక' : 'ALERT') : (isTe ? 'బ్రేకింగ్' : 'BREAKING');
  return `<div class="breaking-band" role="region" aria-label="${isTe ? 'తాజా బ్రేకింగ్' : 'Breaking Update'}">
  <div class="container breaking-inner">
    <span class="breaking-stamp">${stamp}</span>
    <a class="breaking-link" lang="${escapeHtml(urgent.lang || 'en')}" href="${prefix}${resolveArticleRelPath(urgent)}">
      <span class="breaking-text">${escapeHtml(urgent.headline)}</span>
      <span class="breaking-cta" aria-hidden="true">${isTe ? 'చదవండి' : 'Read'} &rarr;</span>
    </a>
  </div>
</div>`;
}

export function renderBriefingItemHtml(article, prefix, index = 0) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const mins = estimateReadingMinutes(article);
  const idxLabel = String(index + 1).padStart(2, '0');
  const videoTag = article.youtubeId ? ' · SHORTS' : (article.mode === 'video' ? ' · REEL' : '');
  return `<a class="briefing-item" lang="${escapeHtml(article.lang || 'en')}" href="${href}">
  <span class="briefing-num" aria-hidden="true">${idxLabel}</span>
  <div class="briefing-content">
    <div class="meta-row">
      <span class="meta-topic">${escapeHtml(article.beat || (article.channelId === 'india' ? 'India' : 'తెలుగు'))}${videoTag}</span>
    </div>
    <h3 class="briefing-title">${escapeHtml(article.headline)}</h3>
    <div class="briefing-meta">${escapeHtml(article.locationDisplay || '')} &middot; ${mins} min read</div>
  </div>
</a>`;
}

export function renderWireRowHtml(article, prefix) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const excerpt = article.metaDescription || article.paragraphs?.[0] || '';
  const fullDateLabel = formatReadableIstDate(article.publishedAt, article.lang);
  const compactDateLabel = formatCompactIstDate(article.publishedAt, article.lang);
  const timeHtml = fullDateLabel
    ? `<time datetime="${escapeHtml(article.publishedAt)}" title="${escapeHtml(fullDateLabel)}" aria-label="${escapeHtml(fullDateLabel)}">${escapeHtml(compactDateLabel)}</time>`
    : '';
  return `<a class="wire-row" lang="${escapeHtml(article.lang || 'en')}" href="${href}" data-channel="${escapeHtml(article.channelId)}" data-beat="${escapeHtml(article.beat)}" data-mode="${escapeHtml(article.mode)}">
  <div class="wire-body">
    <div class="meta-row">
      ${renderCardPrimaryPill(article)}
      ${article.beat ? `<span class="meta-topic">${escapeHtml(article.beat)}</span>` : ''}
    </div>
    <h3 class="wire-title">${escapeHtml(article.headline)}</h3>
    ${excerpt ? `<p class="wire-excerpt">${escapeHtml(excerpt)}</p>` : ''}
    <div class="wire-meta">${escapeHtml(article.locationDisplay || '')}${article.locationDisplay && timeHtml ? ' &middot; ' : ''}${timeHtml}</div>
  </div>
  <div class="wire-thumb">
    ${renderThumbnailMarkup(article, false, { prefix })}
  </div>
</a>`;
}

export function renderReelsCinemaBandHtml({
  items = [],
  prefix = './',
  heading = 'Watch: India & National Reels',
  sublabel = 'Swipe Reels',
  ctaHref = '',
  ctaText = ''
} = {}) {
  if (!Array.isArray(items) || !items.length) return '';
  return `<section class="reels-cinema-band" aria-label="${escapeHtml(heading)}">
  <div class="container">
    <div class="cinema-head">
      <div class="cinema-title-wrap">
        <span class="cinema-bar" aria-hidden="true"></span>
        <h2 class="cinema-title">${escapeHtml(heading)}</h2>
      </div>
      <div class="cinema-head-right">
        <span class="cinema-sub">${escapeHtml(sublabel)}</span>
        ${ctaHref ? `<a class="cinema-link" href="${ctaHref}">${escapeHtml(ctaText || 'View all')} &rarr;</a>` : ''}
      </div>
    </div>
    <div class="reels-track" role="list">
      ${items.map(item => {
        const isIndia = item.channelId === 'india';
        const isTe = item.lang === 'te' || item.channelId === 'telugu';
        const modeLabel = item.youtubeId ? (isTe ? 'షార్ట్స్' : 'SHORTS') : (isTe ? 'రీల్' : 'REEL');
        const imgSrc = resolveWebAssetUrl(item.imageUrl, { prefix });
        const href = `${prefix}${resolveArticleRelPath(item)}`;
        const theme = resolveCoverTheme(item);
        return `<a class="reel-card${isIndia ? ' is-india' : ''}" role="listitem" lang="${escapeHtml(item.lang || 'en')}" href="${href}">
          <div class="reel-poster${imgSrc ? ' has-img' : ''}">
            ${imgSrc
              ? `<div class="card-thumb-fallback cover-art theme-${theme.cls}"><div class="cover-art-shape" aria-hidden="true"></div><div class="cover-art-icon" aria-hidden="true">${iconSvg(theme.icon, 24)}</div></div><img class="media-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.headline)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('is-loaded');" onerror="this.style.display='none';">`
              : `<div class="card-thumb-fallback cover-art theme-${theme.cls}"><div class="cover-art-shape" aria-hidden="true"></div><div class="cover-art-watermark" aria-hidden="true">${iconSvg(theme.icon, 92)}</div><div class="cover-art-icon" aria-hidden="true">${iconSvg(theme.icon, 26)}</div><div class="cover-art-meta"><div class="fallback-title">${escapeHtml(item.beat || (isIndia ? 'India' : 'తెలుగు'))}</div></div></div>`}
            <div class="reel-poster-scrim" aria-hidden="true"></div>
            <span class="reel-badge-top">${modeLabel}</span>
            <span class="reel-play-glyph" aria-hidden="true">${playIconSvg(14)}</span>
          </div>
          <div class="reel-card-body">
            <h3 class="reel-card-title">${escapeHtml(item.headline)}</h3>
            <span class="reel-card-meta">${escapeHtml(item.locationDisplay || (isIndia ? 'India' : 'తెలంగాణ & ఏపీ'))}</span>
          </div>
        </a>`;
      }).join('\n')}
    </div>
  </div>
</section>`;
}

export function renderCardHtml(article, prefix) {
  const href = `${prefix}${resolveArticleRelPath(article)}`;
  const excerpt = article.metaDescription || article.paragraphs?.[0] || '';
  const dateLabel = formatReadableIstDate(article.publishedAt, article.lang);
  return `<a class="news-card" lang="${escapeHtml(article.lang || 'en')}" href="${href}" data-channel="${escapeHtml(article.channelId)}" data-beat="${escapeHtml(article.beat)}" data-mode="${escapeHtml(article.mode)}">
  <div class="card-thumb">
    ${renderThumbnailMarkup(article, false, { prefix })}
  </div>
  <div class="card-content">
    <div class="meta-row">
      ${renderCardPrimaryPill(article)}
      ${article.beat ? `<span class="meta-topic">${escapeHtml(article.beat)}</span>` : ''}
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

export function renderRecommendationsHtml({ items = [], prefix, heading = 'Recommended Guides & Reads', sublabel = 'Editors Pick', readTimeFmt = '{n} min read' }) {
  if (!items.length) return '';
  const balanced = items.length >= 4 ? items.slice(0, 4) : (items.length === 3 ? items.slice(0, 2) : items);
  return `<section class="recommend-section" aria-label="${escapeHtml(heading)}">
  <div class="section-bar">
    <h2 class="section-title">${escapeHtml(heading)}</h2>
    <span class="section-sub">${escapeHtml(sublabel)}</span>
  </div>
  <div class="recommend-grid">
    ${balanced.map(item => {
      const mins = estimateReadingMinutes(item);
      return `<a class="rec-card" lang="${escapeHtml(item.lang || 'en')}" href="${prefix}${resolveArticleRelPath(item)}">
        <div class="meta-row">
          ${renderCardPrimaryPill(item)}
          ${item.beat ? `<span class="meta-topic">${escapeHtml(item.beat)}</span>` : ''}
        </div>
        <h3>${escapeHtml(item.headline)}</h3>
        <div class="rec-meta">${escapeHtml(item.locationDisplay || '')} &middot; ${escapeHtml(readTimeFmt.replace('{n}', String(mins)))}</div>
      </a>`;
    }).join('\n')}
  </div>
</section>`;
}

export function renderAdSlotHtml(adsenseClient, allowAds, slotKind = 'in-article') {
  if (!allowAds) return '<!-- AdSense suppressed on STRICT_FACTUAL story -->';
  if (!adsenseClient) return '';
  return `<div class="ad-slot" data-ad-slot="${escapeHtml(slotKind)}" aria-label="Advertisement">
  <ins class="adsbygoogle" style="display:block" data-ad-client="${escapeHtml(adsenseClient)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>`;
}

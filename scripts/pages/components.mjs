import {
  escapeHtml,
  estimateReadingMinutes,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveWebAssetUrl
} from './utils.mjs';

export function renderVideoBadge(article = {}) {
  if (article?.youtubeId) return '<span class="badge video">SHORTS</span>';
  if (article?.mode === 'video') return '<span class="badge video">REEL</span>';
  return '';
}

export function renderCardPrimaryPill(article = {}) {
  const videoPill = renderVideoBadge(article);
  if (videoPill) return videoPill;
  if (article.keepForever || article.viralityAngle === 'SAVABLE_GUIDE') {
    return '<span class="badge guide">GUIDE</span>';
  }
  const isIndia = article.channelId === 'india';
  return `<span class="${isIndia ? 'badge india' : 'badge'}">${isIndia ? 'INDIA' : 'తెలుగు'}</span>`;
}

export function renderThumbnailMarkup(article, eager = false, { prefix = './', heroFallback = false } = {}) {
  const safeHeadline = escapeHtml(article.headline);
  const isIndia = article.channelId === 'india';
  const editionTag = isIndia ? 'INDIA DESK' : 'TELUGU DESK';
  const kickerTag = escapeHtml(article.kicker || (article.mode === 'video' ? 'REEL' : 'BRIEFING'));
  const deskLabel = escapeHtml(isIndia ? 'National Report' : 'తెలుగు నివేదిక');
  const locText = escapeHtml(article.locationDisplay || (isIndia ? 'India' : 'Telangana & AP'));
  const fallbackHtml = `<div class="card-thumb-fallback${isIndia ? ' is-india' : ''}">
    <div class="fallback-top"><span>ENROOTONE &middot; ${editionTag}</span><span>${kickerTag}</span></div>
    <div class="fallback-title">${deskLabel}</div>
    <div class="fallback-foot">${locText}</div>
  </div>`;
  const imgSrc = resolveWebAssetUrl(article.imageUrl, { prefix });
  if (imgSrc) {
    return `<div class="media-shimmer">
      ${fallbackHtml}
      <img class="media-img" src="${escapeHtml(imgSrc)}" alt="${safeHeadline}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';">
    </div>`;
  }
  if (heroFallback) {
    return `<div class="card-thumb-fallback hero-desk-strip${isIndia ? ' is-india' : ''}">
    <div class="fallback-top"><span>ENROOTONE &middot; ${editionTag}</span><span>${kickerTag}</span></div>
    <div class="fallback-foot">${locText}</div>
  </div>`;
  }
  return fallbackHtml;
}

export function renderBreakingBandHtml(articles = [], prefix = './') {
  const urgent = (articles || []).find(a =>
    a && (/^(?:ALERT|BREAKING)$/i.test(String(a.kicker || '').trim()) || String(a.priority || '').startsWith('1-'))
  );
  if (!urgent) return '';
  const stamp = /^ALERT$/i.test(String(urgent.kicker || '').trim()) ? 'ALERT' : 'BREAKING';
  return `<div class="breaking-band" role="region" aria-label="Breaking Update">
  <div class="container breaking-inner">
    <span class="breaking-stamp">${stamp}</span>
    <a class="breaking-link" lang="${escapeHtml(urgent.lang || 'en')}" href="${prefix}${resolveArticleRelPath(urgent)}">
      <span class="breaking-text">${escapeHtml(urgent.headline)}</span>
      <span class="breaking-cta" aria-hidden="true">Read &rarr;</span>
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
  const dateLabel = formatReadableIstDate(article.publishedAt, article.lang);
  return `<a class="wire-row" lang="${escapeHtml(article.lang || 'en')}" href="${href}" data-channel="${escapeHtml(article.channelId)}" data-beat="${escapeHtml(article.beat)}" data-mode="${escapeHtml(article.mode)}">
  <div class="wire-body">
    <div class="meta-row">
      ${renderCardPrimaryPill(article)}
      ${article.beat ? `<span class="meta-topic">${escapeHtml(article.beat)}</span>` : ''}
    </div>
    <h3 class="wire-title">${escapeHtml(article.headline)}</h3>
    ${excerpt ? `<p class="wire-excerpt">${escapeHtml(excerpt)}</p>` : ''}
    <div class="wire-meta">${escapeHtml(article.locationDisplay || '')} &middot; ${escapeHtml(dateLabel)}</div>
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
        const modeLabel = item.youtubeId ? 'SHORTS' : 'REEL';
        const imgSrc = resolveWebAssetUrl(item.imageUrl, { prefix });
        const href = `${prefix}${resolveArticleRelPath(item)}`;
        return `<a class="reel-card${isIndia ? ' is-india' : ''}" role="listitem" lang="${escapeHtml(item.lang || 'en')}" href="${href}">
          <div class="reel-poster${imgSrc ? ' has-img' : ''}">
            ${imgSrc
              ? `<img class="media-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.headline)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
              : `<div class="reel-poster-typographic"><span class="reel-poster-kicker">${escapeHtml(item.kicker || item.beat || 'VIDEO')}</span><span class="reel-poster-beat">${escapeHtml(item.beat || (isIndia ? 'India' : 'Telugu'))}</span></div>`}
            <div class="reel-poster-scrim" aria-hidden="true"></div>
            <span class="reel-badge-top">${modeLabel}</span>
            <span class="reel-play-glyph" aria-hidden="true">&#9654;</span>
          </div>
          <div class="reel-card-body">
            <h3 class="reel-card-title">${escapeHtml(item.headline)}</h3>
            <span class="reel-card-meta">${escapeHtml(item.locationDisplay || (isIndia ? 'India' : 'TS & AP'))}</span>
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

export function renderRecommendationsHtml({ items = [], prefix, heading = 'Recommended Guides & Reads', sublabel = 'Editors Pick' }) {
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
        <div class="rec-meta">${escapeHtml(item.locationDisplay || '')} &middot; ${mins} min read</div>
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

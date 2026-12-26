import {
  escapeHtml,
  estimateReadingMinutes,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl
} from './utils.mjs';
import { getEditionById } from './editions.mjs';
import { iconSvg } from './icons.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderCardPrimaryPill,
  renderThumbnailMarkup
} from './components.mjs';

// Swiper: STRICTLY image / carousel news only — ZERO video stories!
export function renderSwiperPageHtml({
  edition = null,
  articles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const nonVideo = articles.filter(a => a.mode !== 'video' && !a.youtubeId);
  const deck = [
    ...nonVideo.filter(a => Boolean(String(a.imageUrl || '').trim())),
    ...nonVideo.filter(a => !String(a.imageUrl || '').trim())
  ].slice(0, 20);

  const cardsHtml = deck.map((a, idx) => {
    const href = `${prefix}${resolveArticleRelPath(a)}`;
    const summary = a.metaDescription || a.paragraphs?.[0] || '';
    const extra = a.paragraphs?.[1] || '';
    return `<article class="swiper-card" data-swiper-card="1"${idx > 0 ? ' hidden' : ''} lang="${escapeHtml(a.lang || ed.lang)}">
      <div class="swiper-media">${renderThumbnailMarkup(a, idx === 0, { prefix })}</div>
      <div class="swiper-body">
        <div class="meta-row">${renderCardPrimaryPill(a)}${a.beat ? `<span class="meta-topic">${escapeHtml(a.beat)}</span>` : ''}</div>
        <h2 class="swiper-title">${escapeHtml(a.headline)}</h2>
        ${summary ? `<p class="swiper-summary">${escapeHtml(summary)}</p>` : ''}
        ${extra ? `<p class="swiper-extra" hidden>${escapeHtml(extra)}</p>` : ''}
        <div style="display:flex;align-items:center;gap:14px;margin-top:12px;">
          ${extra ? `<button type="button" class="section-link" data-swiper-expand="1">Read more</button>` : ''}
          <a class="section-link" style="color:var(--ink);" href="${href}">${escapeHtml(labels.readReport)} ${iconSvg('arrowUpRight', 13)}</a>
        </div>
        <div class="swiper-foot">
          <span>${escapeHtml(a.locationDisplay || '')} &middot; ${estimateReadingMinutes(a)} min</span>
          <div class="swiper-actions">
            ${!a.isSensitive ? `<button type="button" class="swiper-icon-btn" data-like-id="${escapeHtml(a.id)}" aria-label="Like story">${iconSvg('heart', 17)}</button>` : ''}
            <button type="button" class="swiper-icon-btn" data-bookmark-id="${escapeHtml(a.id)}" data-bookmark-title="${escapeHtml(a.headline)}" data-bookmark-url="${href}" aria-label="Save story">${iconSvg('bookmark', 17)}</button>
            <button type="button" class="swiper-icon-btn" data-share-url="${href}" aria-label="Copy story link">${iconSvg('share', 17)}</button>
          </div>
        </div>
      </div>
    </article>`;
  }).join('\n');

  const mainHtml = `<div class="swiper-stage" data-swiper-stage="1">
    <div class="swiper-top-bar">
      <span class="eyebrow-red" style="margin:0;">${escapeHtml(labels.swiperTitle)}</span>
      <span class="section-sub" data-swiper-counter="1">${deck.length ? `1 / ${deck.length}` : '0 / 0'}</span>
    </div>
    ${deck.length ? cardsHtml : `<div class="empty-state"><h2>No image news cards yet.</h2><p>Photo and carousel news reports appear here. Check <a href="${edBase}reels/">${escapeHtml(labels.reels)}</a> for video updates.</p></div>`}
    ${deck.length > 1 ? `<div class="swiper-hints">
      <button type="button" class="swiper-hint-btn" data-swiper-prev="1">&larr; Revert</button>
      <button type="button" class="swiper-hint-btn is-next" data-swiper-next="1">Skip &rarr;</button>
    </div>` : ''}
  </div>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.swiperTitle} — EnrootOne`,
    description: `Swipe through concise, verified ${ed.shortLabel} image briefing cards.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/swiper/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'swiper', edition: ed, editionPrefix: edBase },
    mainHtml,
    fullBleed: true,
    hideFooter: true
  });
}

// Reels: vertical scroll-snap viewport.
// Any story with a YouTube ID plays inline (Telugu today, India automatically when YT is added).
// Stories without YouTube open cleanly on Instagram / Facebook Reels.
export function renderReelsHubPageHtml({
  edition = null,
  articles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const videos = articles.filter(a => a.mode === 'video' || a.youtubeId);

  const slidesHtml = videos.map(item => {
    const href = `${prefix}${resolveArticleRelPath(item)}`;
    const imgSrc = resolveWebAssetUrl(item.imageUrl, { prefix });
    const modeLabel = item.youtubeId ? 'SHORTS' : 'REEL';
    const summary = item.metaDescription || item.paragraphs?.[0] || '';
    const ytEmbedUrl = item.youtubeId
      ? `https://www.youtube-nocookie.com/embed/${escapeHtml(item.youtubeId)}?rel=0&playsinline=1&autoplay=1`
      : '';
    const externalUrl = item.instagramUrl || item.facebookUrl || '';

    if (ytEmbedUrl) {
      // Pure clean YouTube Shorts embed directly in the frame — zero extra Play button / Now Playing bar clutter!
      return `<section class="reel-snap-slide" lang="${escapeHtml(item.lang || ed.lang)}">
        <div class="reel-snap-frame">
          <iframe class="reel-pure-iframe" src="https://www.youtube-nocookie.com/embed/${escapeHtml(item.youtubeId)}?rel=0&playsinline=1" title="${escapeHtml(item.headline)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
        </div>
      </section>`;
    }

    return `<section class="reel-snap-slide" lang="${escapeHtml(item.lang || ed.lang)}">
      <div class="reel-snap-frame">
        ${imgSrc
          ? `<img class="media-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.headline)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('is-loaded');" onerror="this.style.display='none';">`
          : renderThumbnailMarkup(item, false, { prefix })}
        ${externalUrl ? `<a class="reel-center-play" href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener" aria-label="Watch on Instagram Reels">&#9654;</a>` : ''}
        <div class="reel-snap-scrim">
          <div class="reel-snap-copy">
            <div class="meta-row" style="margin:0 0 6px;">
              <span class="badge video" style="background:var(--accent-fill);color:#fff;">${modeLabel}</span>
              <span style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:rgba(255,255,255,0.85);">${escapeHtml(item.beat || ed.shortLabel)}</span>
            </div>
            <h2 class="reel-snap-title">${escapeHtml(item.headline)}</h2>
            ${summary ? `<p class="reel-snap-desc">${escapeHtml(summary)}</p>` : ''}
            <div class="reel-snap-ctas">
              ${item.instagramUrl ? `<a class="btn-sharp btn-sharp-primary" style="min-height:36px;padding:0 14px;font-size:12px;" href="${escapeHtml(item.instagramUrl)}" target="_blank" rel="noopener">&#9654; Watch on Instagram</a>` : ''}
              ${item.facebookUrl ? `<a class="btn-sharp" style="min-height:36px;padding:0 12px;font-size:12px;background:rgba(0,0,0,0.62);border-color:rgba(255,255,255,0.34);color:#fff;" href="${escapeHtml(item.facebookUrl)}" target="_blank" rel="noopener">Facebook</a>` : ''}
              <a class="btn-sharp" style="min-height:36px;padding:0 12px;font-size:12px;background:rgba(0,0,0,0.62);border-color:rgba(255,255,255,0.34);color:#fff;" href="${href}">${escapeHtml(labels.readReport)}</a>
            </div>
          </div>
          <div class="reel-snap-rail">
            ${!item.isSensitive ? `<button type="button" class="reel-rail-btn" data-like-id="${escapeHtml(item.id)}" aria-label="Like">${iconSvg('heart', 20)}</button>` : ''}
            <button type="button" class="reel-rail-btn" data-bookmark-id="${escapeHtml(item.id)}" data-bookmark-title="${escapeHtml(item.headline)}" data-bookmark-url="${href}" aria-label="Save">${iconSvg('bookmark', 20)}</button>
            <a class="reel-rail-btn" href="${href}" aria-label="Read full report">${iconSvg('fileText', 20)}</a>
          </div>
        </div>
      </div>
    </section>`;
  }).join('\n');

  const mainHtml = videos.length
    ? `<div class="reels-snap-stage" aria-label="${escapeHtml(labels.reelsTitle)}">${slidesHtml}</div>`
    : `<div class="container"><div class="empty-state" style="margin-top:40px;"><h2>No video reels yet.</h2><p>${escapeHtml(labels.emptyEdition)}</p></div></div>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.reelsTitle} — EnrootOne`,
    description: `Watch short-form EnrootOne ${ed.shortLabel} vertical video coverage directly inside the page.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/reels/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'reels', edition: ed, editionPrefix: edBase },
    mainHtml,
    fullBleed: true,
    hideFooter: true
  });
}

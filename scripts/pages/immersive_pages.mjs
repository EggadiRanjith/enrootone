import {
  escapeHtml,
  estimateReadingMinutes,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl,
  sanitizeSafeHref
} from './utils.mjs';
import { getEditionById } from './editions.mjs';
import { iconSvg, playIconSvg } from './icons.mjs';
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
        <div style="display:flex;align-items:center;gap:14px;margin-top:14px;">
          <a class="section-link" href="${href}">${escapeHtml(labels.readReport)} ${iconSvg('arrowUpRight', 13)}</a>
        </div>
        <div class="swiper-foot">
          <span class="swiper-foot-meta">${escapeHtml(a.locationDisplay || '')}${a.locationDisplay ? ' &middot; ' : ''}<span class="nowrap-meta" aria-label="${escapeHtml(labels.readTimeAriaFmt.replace('{n}', String(estimateReadingMinutes(a))))}">${escapeHtml(labels.readTimeShortFmt.replace('{n}', String(estimateReadingMinutes(a))))}</span></span>
          <div class="swiper-actions">
            ${!a.isSensitive ? `<button type="button" class="swiper-icon-btn" data-like-id="${escapeHtml(a.id)}" aria-label="${escapeHtml(labels.likeStory)}">${iconSvg('heart', 17)}</button>` : ''}
            <button type="button" class="swiper-icon-btn" data-bookmark-id="${escapeHtml(a.id)}" data-bookmark-title="${escapeHtml(a.headline)}" data-bookmark-url="${href}" aria-label="${escapeHtml(labels.saveStory)}">${iconSvg('bookmark', 17)}</button>
            <button type="button" class="swiper-icon-btn" data-share-url="${href}" aria-label="${escapeHtml(labels.copyStoryLink)}">${iconSvg('share', 17)}</button>
          </div>
        </div>
      </div>
    </article>`;
  }).join('\n');

  const mainHtml = `<div class="swiper-stage" data-swiper-stage="1">
    <div class="swiper-top-bar">
      <h1 class="eyebrow-red" style="margin:0;">${escapeHtml(labels.swiperTitle)}</h1>
      <span class="section-sub" data-swiper-counter="1">${deck.length ? `1 / ${deck.length}` : '0 / 0'}</span>
    </div>
    ${deck.length ? cardsHtml : `<div class="empty-state"><h2>${escapeHtml(labels.noImageCards)}</h2><p>${escapeHtml(labels.noImageCardsDesc)} <a href="${edBase}reels/">${escapeHtml(labels.reels)}</a></p></div>`}
    ${deck.length > 1 ? `<div class="swiper-hints">
      <button type="button" class="swiper-hint-btn" data-swiper-prev="1">&larr; ${escapeHtml(labels.prev)}</button>
      <button type="button" class="swiper-hint-btn is-next" data-swiper-next="1">${escapeHtml(labels.next)} &rarr;</button>
    </div>` : ''}
  </div>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.swiperTitle} — ${ed.lang === 'te' ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne'}`,
    description: ed.lang === 'te' ? 'తెలుగు క్విక్ వార్తా కార్డులను సులభంగా స్వైప్ చేసి చదవండి.' : `Swipe through concise, verified ${ed.shortLabel} image briefing cards.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/swiper/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'swiper', edition: ed, editionPrefix: edBase },
    mainHtml,
    fullBleed: true,
    hideFooter: true,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(mainHtml)
  });
}

// Reels: vertical scroll-snap viewport with split poster + dark info tray.
// Redirects directly to YouTube Shorts / Instagram / Facebook Reels (zero inline iframes).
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

  const isTe = ed.lang === 'te';
  const slidesHtml = videos.map((item, idx) => {
    const href = `${prefix}${resolveArticleRelPath(item)}`;
    const modeLabel = item.youtubeId ? (isTe ? 'షార్ట్స్' : 'SHORTS') : (isTe ? 'రీల్' : 'REEL');
    const summary = item.metaDescription || item.paragraphs?.[0] || '';
    const safeIgUrl = sanitizeSafeHref(item.instagramUrl);
    const safeFbUrl = sanitizeSafeHref(item.facebookUrl);
    const youtubeUrl = item.youtubeId
      ? `https://www.youtube.com/shorts/${encodeURIComponent(item.youtubeId)}`
      : '';
    const externalUrl = youtubeUrl || safeIgUrl || safeFbUrl || '';
    const playLabel = youtubeUrl ? labels.watchYtShortsAria : labels.watchIgReelsAria;

    return `<section class="reel-snap-slide" lang="${escapeHtml(item.lang || ed.lang)}">
      <div class="reel-snap-frame">
        <div class="reel-snap-media">
          ${renderThumbnailMarkup(item, idx === 0, { prefix })}
          ${externalUrl ? `<a class="reel-center-play" href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(playLabel)}">${playIconSvg(26)}</a>` : ''}
        </div>
        <div class="reel-snap-tray">
          <div class="reel-snap-copy">
            <div class="meta-row" style="margin:0 0 6px;">
              <span class="badge video" style="background:var(--accent-fill);color:#fff;">${modeLabel}</span>
              <span style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:rgba(255,255,255,0.78);">${escapeHtml(item.beat || ed.shortLabel)}</span>
            </div>
            <h2 class="reel-snap-title">${escapeHtml(item.headline)}</h2>
            ${summary ? `<p class="reel-snap-desc">${escapeHtml(summary)}</p>` : ''}
            <div class="reel-snap-ctas">
              ${youtubeUrl ? `<a class="btn-sharp btn-sharp-primary" style="min-height:36px;padding:0 14px;font-size:12px;" href="${escapeHtml(youtubeUrl)}" target="_blank" rel="noopener noreferrer">${playIconSvg(12)} ${escapeHtml(labels.watchYt)}</a>` : ''}
              ${!youtubeUrl && safeIgUrl ? `<a class="btn-sharp btn-sharp-primary" style="min-height:36px;padding:0 14px;font-size:12px;" href="${escapeHtml(safeIgUrl)}" target="_blank" rel="noopener noreferrer">${playIconSvg(12)} ${escapeHtml(labels.watchOnIgBtn)}</a>` : ''}
              ${youtubeUrl && safeIgUrl ? `<a class="btn-sharp" style="min-height:36px;padding:0 12px;font-size:12px;background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.22);color:#fff;" href="${escapeHtml(safeIgUrl)}" target="_blank" rel="noopener noreferrer">${isTe ? 'ఇన్‌స్టాగ్రామ్' : 'Instagram'}</a>` : ''}
              ${safeFbUrl ? `<a class="btn-sharp" style="min-height:36px;padding:0 12px;font-size:12px;background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.22);color:#fff;" href="${escapeHtml(safeFbUrl)}" target="_blank" rel="noopener noreferrer">${isTe ? 'ఫేస్‌బుక్' : 'Facebook'}</a>` : ''}
              <a class="btn-sharp" style="min-height:36px;padding:0 12px;font-size:12px;background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.22);color:#fff;" href="${href}">${escapeHtml(labels.readReport)}</a>
            </div>
          </div>
          <div class="reel-snap-rail">
            ${!item.isSensitive ? `<button type="button" class="reel-rail-btn" data-like-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(labels.likeStory)}">${iconSvg('heart', 19)}</button>` : ''}
            <button type="button" class="reel-rail-btn" data-bookmark-id="${escapeHtml(item.id)}" data-bookmark-title="${escapeHtml(item.headline)}" data-bookmark-url="${href}" aria-label="${escapeHtml(labels.saveStory)}">${iconSvg('bookmark', 19)}</button>
            <a class="reel-rail-btn" href="${href}" aria-label="${escapeHtml(labels.readFullReport)}">${iconSvg('fileText', 19)}</a>
          </div>
        </div>
      </div>
    </section>`;
  }).join('\n');

  const mainHtml = videos.length
    ? `<h1 class="sr-only">${escapeHtml(labels.reelsTitle)}</h1><div class="reels-snap-stage" aria-label="${escapeHtml(labels.reelsTitle)}">${slidesHtml}</div>`
    : `<div class="container"><div class="empty-state" style="margin-top:40px;"><h1>${escapeHtml(labels.reelsTitle)}</h1><p>${escapeHtml(labels.emptyEdition)}</p></div></div>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.reelsTitle} — ${ed.lang === 'te' ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne'}`,
    description: ed.lang === 'te' ? 'ఎన్‌రూట్‌వన్ తెలుగు షార్ట్స్ & వీడియో వార్తలను చూడండి.' : `Watch short-form EnrootOne ${ed.shortLabel} vertical video coverage directly inside the page.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/reels/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'reels', edition: ed, editionPrefix: edBase },
    mainHtml,
    fullBleed: true,
    hideFooter: true,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(mainHtml)
  });
}

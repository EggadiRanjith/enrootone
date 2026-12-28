import {
  escapeHtml,
  estimateReadingMinutes,
  formatCompactEditionDate,
  formatCompactIstDate,
  formatIstTime,
  formatReadableIstDate,
  groupArticlesByIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl
} from './utils.mjs';
import { getEditionById } from './editions.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderCardPrimaryPill,
  renderThumbnailMarkup,
  renderWireRowHtml
} from './components.mjs';

export function renderHeadlinesPageHtml({
  edition = null,
  articles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const uniqueBeats = [...new Set(articles.map(a => String(a.beat || '').trim()).filter(Boolean))].slice(0, 8);
  const dateGroups = groupArticlesByIstDate(articles, ed.lang);
  const important = articles.slice(0, 5);
  const catButtons = [
    `<button type="button" class="hl-cat-btn active" data-hl-cat="all">${escapeHtml(labels.allFilter)}</button>`,
    ...uniqueBeats.map(b => `<button type="button" class="hl-cat-btn" data-hl-cat="${escapeHtml(b.toLowerCase())}">${escapeHtml(b)}</button>`)
  ].join('\n');

  const dateTiles = dateGroups.map((g, i) => `<button type="button" class="date-tile${i === 0 ? ' active' : ''}" data-date-tile="${escapeHtml(g.key)}">
    <span class="date-tile-day">${escapeHtml(g.day)}</span>
    <span class="date-tile-mon">${escapeHtml(g.mon)}</span>
  </button>`).join('\n');

  const groupHtml = dateGroups.map(g => `<div data-date-group="${escapeHtml(g.key)}" style="margin-bottom:24px;">
    <div class="section-bar" style="border-bottom:1px solid var(--line);padding-bottom:8px;">
      <h3 class="wire-heading">${escapeHtml(g.label)}</h3>
      <span class="section-sub">${g.items.length} ${escapeHtml(g.items.length === 1 ? labels.storySingular : labels.storyPlural)}</span>
    </div>
    <div class="wire-list">
      ${g.items.map(a => `<div data-hl-item="1" data-hl-cat="${escapeHtml(String(a.beat || '').toLowerCase())}">${renderWireRowHtml(a, prefix)}</div>`).join('\n')}
    </div>
    <div class="empty-state" data-hl-empty="1" hidden style="padding:24px 12px;margin:0;">
      <p style="margin:0;">${escapeHtml(labels.noStoriesMatchDateFmt.replace('{date}', g.label))}</p>
    </div>
  </div>`).join('\n');

  const mainHtml = `<section class="section-block section-block-tight" data-headlines-root="1">
    <div class="edition-masthead" style="margin-bottom:18px;">
      <div>
        <p class="eyebrow-red">${escapeHtml(ed.shortLabel)} &middot; ${escapeHtml(labels.editorialIndex)}</p>
        <h1 class="section-title">${escapeHtml(labels.headlinesTitle)}</h1>
      </div>
      <div class="edition-masthead-time">
        <span class="edition-masthead-date">${escapeHtml(formatCompactEditionDate(ed.lang))}</span>
        <span class="edition-masthead-ist">${escapeHtml(formatIstTime(articles[0]?.publishedAt || '', ed.lang))}</span>
      </div>
    </div>

    ${uniqueBeats.length ? `<div style="margin-bottom:24px;">
      <p class="drawer-section-label">${escapeHtml(labels.filterBySection)}</p>
      <div class="hl-cat-grid" role="group" aria-label="${escapeHtml(labels.filterBySection)}">${catButtons}</div>
    </div>` : ''}

    ${important.length ? `<div style="margin-bottom:28px;">
      <div class="section-bar">
        <h2 class="wire-heading">${escapeHtml(labels.importantStories)}</h2>
        <span class="section-sub">${escapeHtml(labels.topCountFmt.replace('{n}', String(important.length)))}</span>
      </div>
      <div class="briefing-list" style="border-top:2px solid var(--ink);">
        ${important.map((item, idx) => `<a class="briefing-item" lang="${escapeHtml(item.lang || ed.lang)}" href="${prefix}${resolveArticleRelPath(item)}">
          <span class="briefing-num" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
          <div class="briefing-content">
            <div class="meta-row">${renderCardPrimaryPill(item)}${item.beat ? `<span class="meta-topic">${escapeHtml(item.beat)}</span>` : ''}</div>
            <h3 class="briefing-title">${escapeHtml(item.headline)}</h3>
            <div class="briefing-meta">${escapeHtml(item.locationDisplay || '')} &middot; ${escapeHtml(labels.readTimeFmt.replace('{n}', String(estimateReadingMinutes(item))))}</div>
          </div>
        </a>`).join('\n')}
      </div>
    </div>` : ''}

    <div>
      <div class="section-bar">
        <h2 class="wire-heading">${escapeHtml(labels.recentCoverage)}</h2>
        <span class="section-sub">${dateGroups.length} ${escapeHtml(dateGroups.length === 1 ? labels.daySingular : labels.dayPlural)}</span>
      </div>
      <div class="date-tile-grid" role="group" aria-label="${escapeHtml(labels.selectDateAria)}">${dateTiles}</div>
      ${groupHtml}
      <button type="button" class="load-more-btn" data-load-prev-days="1">${escapeHtml(labels.loadPrevDays)}</button>
    </div>
  </section>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.headlinesTitle} — ${ed.lang === 'te' ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne'}`,
    description: ed.lang === 'te' ? 'విభాగం మరియు తేదీ వారీగా ప్రధాన తెలుగు వార్తలు.' : `Browse important ${ed.shortLabel} headlines sorted by section and verified publication date.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/headlines/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${labels.headlinesTitle} — EnrootOne`, url: resolveCanonicalUrl(siteOrigin, `${ed.route}/headlines/`) }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'headlines', edition: ed, editionPrefix: edBase },
    mainHtml,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(mainHtml)
  });
}

export function renderLatestWirePageHtml({
  edition = null,
  articles = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const rowsHtml = articles.map(a => {
    const excerpt = a.metaDescription || a.paragraphs?.[0] || '';
    const fullDate = formatReadableIstDate(a.publishedAt, a.lang);
    const compactDate = formatCompactIstDate(a.publishedAt, a.lang);
    const timeEl = fullDate ? `<time datetime="${escapeHtml(a.publishedAt)}" title="${escapeHtml(fullDate)}" aria-label="${escapeHtml(fullDate)}">${escapeHtml(compactDate)}</time>` : '';
    return `<div data-wire-item="1" class="wire-row">
      <a href="${prefix}${resolveArticleRelPath(a)}" lang="${escapeHtml(a.lang || ed.lang)}" style="text-decoration:none;display:block;min-width:0;">
        <div class="meta-row">${renderCardPrimaryPill(a)}${a.beat ? `<span class="meta-topic">${escapeHtml(a.beat)}</span>` : ''}</div>
        <h2 class="wire-title">${escapeHtml(a.headline)}</h2>
        ${excerpt ? `<p class="wire-excerpt" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(excerpt)}</p>` : ''}
        <div class="wire-meta">${escapeHtml(a.locationDisplay || '')}${a.locationDisplay && timeEl ? ' &middot; ' : ''}${timeEl}</div>
      </a>
      <a href="${prefix}${resolveArticleRelPath(a)}" class="wire-thumb" aria-hidden="true" tabindex="-1">${renderThumbnailMarkup(a, false, { prefix })}</a>
    </div>`;
  }).join('\n');

  const mainHtml = `<section class="section-block section-block-tight">
    <div class="edition-masthead" style="margin-bottom:14px;">
      <div>
        <p class="eyebrow-red">${escapeHtml(ed.shortLabel)} &middot; ${escapeHtml(labels.chronologicalWire)}</p>
        <h1 class="section-title">${escapeHtml(labels.latestTitle)}</h1>
      </div>
      <span class="section-sub">${articles.length} ${escapeHtml(articles.length === 1 ? labels.reportSingular : labels.reportPlural)}</span>
    </div>
    ${articles.length
      ? `<div class="wire-list is-single">${rowsHtml}</div>
         <button type="button" class="load-more-btn load-more-solid" data-reveal-list="[data-wire-item]" data-reveal-step="8">${escapeHtml(labels.loadMoreStories)}</button>`
      : `<div class="empty-state"><h2>${escapeHtml(labels.noStoriesFound)}</h2><p>${escapeHtml(labels.emptyEdition)}</p></div>`}
  </section>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.latestTitle} — ${ed.lang === 'te' ? 'ఎన్‌రూట్‌వన్' : 'EnrootOne'}`,
    description: ed.lang === 'te' ? 'తాజా తెలుగు వార్తల సమయానుసార ప్రవాహం.' : `Chronological stream of the latest verified EnrootOne ${ed.shortLabel} reports.`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/latest/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${labels.latestTitle} — EnrootOne`, url: resolveCanonicalUrl(siteOrigin, `${ed.route}/latest/`) }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'latest', edition: ed, editionPrefix: edBase },
    mainHtml,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(mainHtml)
  });
}

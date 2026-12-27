import {
  escapeHtml,
  estimateReadingMinutes,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl
} from './utils.mjs';
import { getEditionById } from './editions.mjs';
import { iconSvg } from './icons.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderCardPrimaryPill,
  renderThumbnailMarkup,
  renderWireRowHtml
} from './components.mjs';

export function renderDiscoverPageHtml({
  edition = null,
  categoryGroups = [],
  siteOrigin,
  prefix = '../../',
  buildVersion,
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const regional = categoryGroups.filter(g => g.slug === 'telangana' || g.slug === 'andhra-pradesh');
  const topics = categoryGroups.filter(g => g.slug !== 'telangana' && g.slug !== 'andhra-pradesh');
  const leadTopics = topics.slice(0, 4);
  const moreTopics = topics.slice(4);

  const mainHtml = `<section class="section-block section-block-tight">
    <p class="eyebrow-red">${escapeHtml(ed.shortLabel)} &middot; ${escapeHtml(labels.discover)}</p>
    <h1 class="section-title" style="font-size:clamp(1.75rem,7vw,2.4rem);margin-bottom:8px;">${escapeHtml(labels.exploreTitle)}</h1>
    <p style="margin:0 0 16px;font-size:14.5px;color:var(--muted);max-width:48ch;">${escapeHtml(labels.exploreSub)}</p>

    <div style="margin-bottom:24px;">
      <input type="search" class="search-input" style="width:100%;" data-discover-search="1" placeholder="Find a topic, state or category…" aria-label="Filter topics">
    </div>

    ${regional.length ? `<div style="margin-bottom:26px;">
      <h2 class="wire-heading" style="margin-bottom:12px;">${escapeHtml(labels.regionalHeading)}</h2>
      <div class="discover-grid-2">
        ${regional.map(r => `<a class="discover-tile" data-discover-item="1" href="${edBase}category/${escapeHtml(r.slug)}/">
          ${iconSvg('pin', 19)}
          <h3>${escapeHtml(r.label)}</h3>
          <p>${r.count} ${r.count === 1 ? 'report' : 'reports'} &middot; ${r.slug === 'telangana' ? 'Hyderabad &amp; TS' : 'Amaravati &amp; AP'}</p>
        </a>`).join('\n')}
      </div>
    </div>` : ''}

    ${leadTopics.length ? `<div style="margin-bottom:26px;">
      <h2 class="wire-heading" style="margin-bottom:12px;">${escapeHtml(labels.coreBeats)}</h2>
      <div class="discover-list">
        ${leadTopics.map(t => `<a class="discover-row" data-discover-item="1" href="${edBase}category/${escapeHtml(t.slug)}/">
          <span>${escapeHtml(t.label)} <span style="font-size:11.5px;font-weight:500;color:var(--muted);margin-left:6px;">(${t.count})</span></span>
          <span style="color:var(--muted);">&rsaquo;</span>
        </a>`).join('\n')}
      </div>
    </div>` : ''}

    ${moreTopics.length ? `<div style="margin-bottom:26px;">
      <h2 class="wire-heading" style="margin-bottom:12px;">${escapeHtml(labels.publicInterest)}</h2>
      <div class="discover-grid-2">
        ${moreTopics.map(t => `<a class="discover-tile" data-discover-item="1" href="${edBase}category/${escapeHtml(t.slug)}/">
          ${iconSvg('newspaper', 18)}
          <h3>${escapeHtml(t.label)}</h3>
          <p>${t.count} ${t.count === 1 ? 'story' : 'stories'}</p>
        </a>`).join('\n')}
      </div>
    </div>` : ''}

    <div>
      <h2 class="wire-heading" style="margin-bottom:12px;">Quick Formats</h2>
      <div class="discover-grid-2">
        <a class="discover-tile" data-discover-item="1" href="${edBase}headlines/">${iconSvg('newspaper', 18)}<h3>${escapeHtml(labels.headlines)}</h3><p>Daily digest &amp; date picker</p></a>
        <a class="discover-tile" data-discover-item="1" href="${edBase}latest/">${iconSvg('clock', 18)}<h3>${escapeHtml(labels.latest)}</h3><p>Chronological stream</p></a>
        <a class="discover-tile" data-discover-item="1" href="${edBase}swiper/">${iconSvg('swiper', 18)}<h3>${escapeHtml(labels.swiper)}</h3><p>Quick swipe briefings</p></a>
        <a class="discover-tile" data-discover-item="1" href="${edBase}reels/">${iconSvg('reels', 18)}<h3>${escapeHtml(labels.reels)}</h3><p>Vertical video news</p></a>
      </div>
    </div>
  </section>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${labels.discover} ${ed.shortLabel} — EnrootOne`,
    description: labels.exploreSub,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/explore/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${labels.discover} ${ed.shortLabel} — EnrootOne`, url: resolveCanonicalUrl(siteOrigin, `${ed.route}/explore/`) }],
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'explore', edition: ed, editionPrefix: edBase },
    mainHtml
  });
}

export function renderCategoryPageHtml({
  edition = null,
  group,
  siteOrigin,
  prefix = '../../../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const ed = edition || getEditionById('india');
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;

  const lead = group.items[0] || null;
  const rest = group.items.slice(1);
  const subTabs = [...new Set(group.items.map(a => String(a.city || a.state || '').trim()).filter(Boolean))].slice(0, 6);

  const mainHtml = `<section class="section-block section-block-tight" data-tab-feed="1" data-page-size="8">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="${edBase}">${escapeHtml(ed.shortLabel)}</a><span>&rsaquo;</span><a href="${edBase}explore/">${escapeHtml(labels.discover)}</a><span>&rsaquo;</span><span>${escapeHtml(group.label)}</span></nav>
    <p class="eyebrow-red">${escapeHtml(ed.badgeLabel)} &middot; ${escapeHtml(group.eyebrow || 'SECTION')}</p>
    <h1 class="section-title" style="font-size:clamp(1.7rem,6.5vw,2.3rem);margin-bottom:8px;">${escapeHtml(group.label)}</h1>
    <p style="margin:0 0 18px;font-size:14.5px;color:var(--muted);max-width:52ch;">${escapeHtml(group.description || '')}</p>

    ${subTabs.length > 1 ? `<div class="cat-tabs" role="tablist" aria-label="Filter ${escapeHtml(group.label)}">
      <button type="button" class="cat-tab active" data-cat-tab="all" role="tab">All</button>
      ${subTabs.map(t => `<button type="button" class="cat-tab" data-cat-tab="${escapeHtml(t.toLowerCase())}" role="tab">${escapeHtml(t)}</button>`).join('\n')}
    </div>` : ''}

    ${lead ? `<div style="margin-bottom:18px;">
      <div class="section-bar"><h2 class="wire-heading">${escapeHtml(labels.featuredStory)}</h2><span class="section-sub">Editors Pick</span></div>
      <a class="featured-wide-card" href="${prefix}${resolveArticleRelPath(lead)}" lang="${escapeHtml(lead.lang || ed.lang)}">
        <div class="featured-wide-media">${renderThumbnailMarkup(lead, true, { prefix })}</div>
        <div class="meta-row">${renderCardPrimaryPill(lead)}${lead.beat ? `<span class="meta-topic">${escapeHtml(lead.beat)}</span>` : ''}</div>
        <h3 class="featured-wide-title">${escapeHtml(lead.headline)}</h3>
        <p class="featured-wide-desc">${escapeHtml(lead.metaDescription || lead.paragraphs?.[0] || '')}</p>
        <div class="wire-meta">${escapeHtml(formatReadableIstDate(lead.publishedAt, lead.lang))} &middot; ${estimateReadingMinutes(lead)} min read</div>
      </a>
    </div>` : ''}

    ${rest.length ? `<div>
      <div class="section-bar"><h2 class="wire-heading">${escapeHtml(labels.latestCoverage)}</h2><span class="section-sub">Newest First</span></div>
      <div class="wire-list">
        ${rest.map(a => `<div data-cat-item="1" data-cat="${escapeHtml(`${a.city || ''} ${a.state || ''}`.toLowerCase())}">${renderWireRowHtml(a, prefix)}</div>`).join('\n')}
      </div>
      <button type="button" class="load-more-btn load-more-solid" data-load-more="1" hidden>${escapeHtml(labels.loadMoreStories)}</button>
    </div>` : ''}
  </section>`;

  return renderHtmlShell({
    lang: ed.lang,
    title: `${group.label} (${ed.shortLabel}) — EnrootOne`,
    description: `${ed.nativeLabel}: ${group.description || `Latest verified reports in ${group.label}.`}`,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/category/${group.slug}/`),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${group.label} (${ed.shortLabel}) — EnrootOne`, url: resolveCanonicalUrl(siteOrigin, `${ed.route}/category/${group.slug}/`) }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'explore', edition: ed, editionPrefix: edBase },
    mainHtml
  });
}

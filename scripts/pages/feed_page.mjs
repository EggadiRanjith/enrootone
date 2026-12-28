import {
  escapeHtml,
  estimateReadingMinutes,
  formatCompactEditionDate,
  formatCompactIstDate,
  formatIstTime,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl
} from './utils.mjs';
import { EDITIONS, getEditionById } from './editions.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderAdSlotHtml,
  renderCardPrimaryPill,
  renderThumbnailMarkup,
  renderWireRowHtml
} from './components.mjs';

export function renderFeedPageHtml({
  channelFilter = 'india',
  edition = null,
  articles = [],
  siteOrigin,
  prefix = '../',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  if (channelFilter === 'jobs') {
    const jobsHtml = `<div class="container"><section aria-label="Jobs Desk" class="section-block">
      <div class="section-bar jobs-section-bar"><div><p class="eyebrow-red">Careers &amp; Exams</p><h1 class="section-title">Jobs &amp; Exam Notifications</h1></div><span class="section-sub">Coming Soon</span></div>
      <div class="jobs-board-strip" role="list" aria-label="Upcoming exam boards">
        <span class="jobs-board-chip" role="listitem">TGPSC</span>
        <span class="jobs-board-chip" role="listitem">APPSC</span>
        <span class="jobs-board-chip" role="listitem">DSC &amp; TET</span>
        <span class="jobs-board-chip" role="listitem">SSC</span>
        <span class="jobs-board-chip" role="listitem">RRB Railways</span>
        <span class="jobs-board-chip" role="listitem">Banking &amp; IBPS</span>
        <span class="jobs-board-chip" role="listitem">Defence</span>
      </div>
      <div class="jobs-table-shell">
        <div class="jobs-table-head"><span>Notification</span><span>Board</span><span>Qualification</span><span>Status</span></div>
        <div class="jobs-empty-panel">
          <span class="badge guide">JOBS DESK &middot; COMING SOON</span>
          <h2>Dedicated Job Notifications Hub</h2>
          <p>Verified recruitment calendars, hall ticket dates, and official exam updates across TGPSC, APPSC, SSC, RRB, and central agencies will appear here soon.</p>
          <div class="social-follow" style="justify-content:center">
            <a class="btn-sharp btn-sharp-primary" href="${prefix}">All Editions</a>
            ${EDITIONS.map(ed => `<a class="btn-sharp" href="${prefix}${ed.route}/"${ed.lang !== 'en' ? ` lang="${escapeHtml(ed.lang)}"` : ''}>${escapeHtml(ed.shortLabel)}</a>`).join('\n            ')}
          </div>
        </div>
      </div>
    </section></div>`;

    return renderHtmlShell({
      lang: 'en',
      title: 'EnrootOne Jobs — Upcoming Recruitment & Exam Notifications',
      description: 'Dedicated hub for TGPSC, APPSC, DSC, SSC, RRB, and public-sector job alerts, exam schedules, and hall tickets.',
      canonicalUrl: resolveCanonicalUrl(siteOrigin, 'jobs/'),
      prefix,
      buildVersion,
      jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'EnrootOne Jobs', url: resolveCanonicalUrl(siteOrigin, 'jobs/') }],
      adsenseClient,
      allowAds: Boolean(adsenseClient),
      ga4Id,
      gscToken,
      headerProps: { activeNav: 'jobs', edition: null },
      mainHtml: jobsHtml,
      fullBleed: true,
      teChromeOnly: true
    });
  }

  const ed = edition || getEditionById(channelFilter);
  const edBase = `${prefix}${ed.route}/`;
  const labels = ed.labels;
  const filtered = articles.filter(a => a.channelId === ed.id);
  const lead = filtered[0] || null;
  const topLead = filtered[1] || null;
  const topRows = filtered.slice(2, 4);
  const latestFeatured = filtered[4] || filtered[1] || null;
  const latestRows = filtered.slice(1).filter(a => a.id !== latestFeatured?.id);
  const uniqueBeats = [...new Set(latestRows.map(a => String(a.beat || '').trim()).filter(Boolean))].slice(0, 5);

  let bodyHtml = '';
  if (!filtered.length) {
    bodyHtml = `<div class="container"><section class="empty-state section-block">
      <span class="badge">${escapeHtml(ed.badgeLabel)}</span>
      <h2>${escapeHtml(ed.pageHeading)}</h2>
      <p>${escapeHtml(labels.emptyEdition)}</p>
      <div class="social-follow" style="justify-content:center">
        ${ed.socialLinks.map(s => `<a class="btn-sharp btn-sharp-primary" href="${escapeHtml(s.href)}" target="_blank" rel="noopener">${escapeHtml(s.label)}</a>`).join('\n        ')}
      </div>
    </section></div>`;
  } else {
    const leadExcerpt = lead.metaDescription || lead.paragraphs?.[0] || '';
    const leadMins = estimateReadingMinutes(lead);

    // Exact ChatGPT HomePage structure:
    // 1. Edition Masthead (INDIA / తెలుగు + date + IST)
    // 2. Full-bleed Hero (THE BIG STORY)
    // 3. Top Headlines (Lead tinted card + 2 compact rows)
    // 4. Latest News (Underline category tabs + 16:9 featured card + flat rows + LOAD MORE NEWS)
    const heroHtml = `<div class="hero-cover-wrap"><a class="hero-card" lang="${escapeHtml(lead.lang || ed.lang)}" href="${prefix}${resolveArticleRelPath(lead)}">
      <div class="hero-media">${renderThumbnailMarkup(lead, true, { prefix })}</div>
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="hero-body">
        <div class="meta-row"><span class="badge">${escapeHtml(labels.bigStory)}</span>${lead.beat ? `<span class="meta-topic">${escapeHtml(lead.beat)}</span>` : ''}</div>
        <h2 class="hero-title">${escapeHtml(lead.headline)}</h2>
        ${leadExcerpt ? `<p class="hero-desc">${escapeHtml(leadExcerpt)}</p>` : ''}
        <div class="hero-foot">
          <span class="hero-foot-meta">${escapeHtml(lead.locationDisplay || ed.shortLabel)} &middot; <span class="nowrap-meta" aria-label="${escapeHtml(labels.readTimeAriaFmt.replace('{n}', String(leadMins)))}"><span class="hero-read-full">${escapeHtml(labels.readTimeFmt.replace('{n}', String(leadMins)))}</span><span class="hero-read-short">${escapeHtml(labels.readTimeShortFmt.replace('{n}', String(leadMins)))}</span></span></span>
          <span class="btn-sharp-inline">${escapeHtml(labels.readReport)} &rarr;</span>
        </div>
      </div>
    </a></div>`;

    const topLeadFullDate = formatReadableIstDate(topLead?.publishedAt, topLead?.lang);
    const topLeadCompactDate = formatCompactIstDate(topLead?.publishedAt, topLead?.lang);
    const topLeadTimeHtml = topLead?.publishedAt
      ? `<time datetime="${escapeHtml(topLead.publishedAt)}" aria-label="${escapeHtml(topLeadFullDate)}" title="${escapeHtml(topLeadFullDate)}">${escapeHtml(topLeadCompactDate)}</time>`
      : '';
    const topHeadlinesHtml = topLead ? `<section class="section-block" aria-label="${escapeHtml(labels.topHeadlines)}">
      <div class="section-bar">
        <div>
          <p class="eyebrow-red">${escapeHtml(labels.theLatest)}</p>
          <h2 class="section-title">${escapeHtml(labels.topHeadlines)}</h2>
        </div>
        <a class="section-link" href="${edBase}headlines/">${escapeHtml(labels.viewAll)} &rarr;</a>
      </div>
      <div class="frontpage-grid">
        <a class="hl-lead-card" href="${prefix}${resolveArticleRelPath(topLead)}" lang="${escapeHtml(topLead.lang || ed.lang)}">
          <div class="meta-row">${renderCardPrimaryPill(topLead)}${topLead.beat ? `<span class="meta-topic">${escapeHtml(topLead.beat)}</span>` : ''}</div>
          <h3>${escapeHtml(topLead.headline)}</h3>
          ${(topLead.metaDescription || topLead.paragraphs?.[0]) ? `<p class="hl-lead-excerpt">${escapeHtml(topLead.metaDescription || topLead.paragraphs?.[0])}</p>` : ''}
          <div class="hl-lead-foot">
            <span class="hl-lead-meta">${topLead.locationDisplay ? `${escapeHtml(topLead.locationDisplay)} &middot; ` : ''}${topLeadTimeHtml}</span>
            <span class="hl-lead-cta">${escapeHtml(labels.readReport)} &rarr;</span>
          </div>
        </a>
        <div class="wire-list is-single">
          ${topRows.map(r => renderWireRowHtml(r, prefix)).join('\n')}
        </div>
      </div>
    </section>` : '';

    const tabsHtml = uniqueBeats.length
      ? `<div class="cat-tabs" role="tablist" aria-label="${escapeHtml(labels.filterBySection)}">
          <button type="button" class="cat-tab active" data-cat-tab="all" role="tab">${escapeHtml(labels.allFilter)}</button>
          ${uniqueBeats.map(b => `<button type="button" class="cat-tab" data-cat-tab="${escapeHtml(b.toLowerCase())}" role="tab">${escapeHtml(b)}</button>`).join('\n')}
        </div>`
      : '';

    const latestNewsHtml = `<section class="section-block" style="border-top:1px solid var(--line);" data-tab-feed="1" data-page-size="4" aria-label="${escapeHtml(labels.latestNews)}">
      <div class="section-bar">
        <div>
          <p class="eyebrow-red">${escapeHtml(labels.latestUpdates)}</p>
          <h2 class="section-title">${escapeHtml(labels.latestNews)}</h2>
        </div>
        <a class="section-link" href="${edBase}latest/">${escapeHtml(labels.viewAll)} &rarr;</a>
      </div>
      ${tabsHtml}
      ${latestFeatured ? `<a class="featured-wide-card" href="${prefix}${resolveArticleRelPath(latestFeatured)}" lang="${escapeHtml(latestFeatured.lang || ed.lang)}">
        <div class="featured-wide-media">${renderThumbnailMarkup(latestFeatured, false, { prefix })}</div>
        <div class="featured-wide-body">
          <div class="meta-row">${renderCardPrimaryPill(latestFeatured)}${latestFeatured.beat ? `<span class="meta-topic">${escapeHtml(latestFeatured.beat)}</span>` : ''}</div>
          <h3 class="featured-wide-title">${escapeHtml(latestFeatured.headline)}</h3>
          <p class="featured-wide-desc">${escapeHtml(latestFeatured.metaDescription || latestFeatured.paragraphs?.[0] || '')}</p>
          <div class="wire-meta">${escapeHtml(latestFeatured.locationDisplay || '')} &middot; ${escapeHtml(formatReadableIstDate(latestFeatured.publishedAt, latestFeatured.lang))}</div>
        </div>
      </a>` : ''}
      <div class="wire-list">
        ${latestRows.map(a => `<div data-cat-item="1" data-cat="${escapeHtml(String(a.beat || '').toLowerCase())}">${renderWireRowHtml(a, prefix)}</div>`).join('\n')}
      </div>
      <button type="button" class="load-more-btn" data-load-more="1" data-more-label="${escapeHtml(labels.loadMoreFmt)}" hidden><span class="load-more-text">${escapeHtml(labels.loadMore)}</span></button>
    </section>`;

    bodyHtml = `<div class="container">
      <div class="edition-masthead">
        <div>
          <h1 class="edition-masthead-title">${escapeHtml(ed.shortLabel.toUpperCase())}</h1>
          <p class="edition-masthead-sub">${escapeHtml(ed.pageSub)}</p>
        </div>
        <div class="edition-masthead-time">
          <span class="edition-masthead-date">${escapeHtml(formatCompactEditionDate(ed.lang))}</span>
          <span class="edition-masthead-ist">${escapeHtml(formatIstTime(lead.publishedAt, ed.lang))}</span>
        </div>
      </div>
      ${heroHtml}
      ${renderAdSlotHtml(adsenseClient, Boolean(adsenseClient), 'home-top')}
      ${topHeadlinesHtml}
      ${latestNewsHtml}
    </div>`;
  }

  return renderHtmlShell({
    lang: ed.lang,
    title: ed.homeTitle,
    description: ed.homeDesc,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, `${ed.route}/`),
    ogType: 'website',
    ogImage: resolveWebAssetUrl(lead?.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale: ed.locale,
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: ed.homeTitle, description: ed.homeDesc, url: resolveCanonicalUrl(siteOrigin, `${ed.route}/`) }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'edition-home', edition: ed, editionPrefix: edBase },
    mainHtml: bodyHtml,
    fullBleed: true,
    teChromeOnly: ed.lang === 'en' && !/[\u0C00-\u0C7F]/.test(bodyHtml)
  });
}

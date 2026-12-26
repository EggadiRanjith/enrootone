import {
  escapeHtml,
  formatCompactEditionDate,
  formatReadableIstDate,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl
} from './utils.mjs';
import { renderHtmlShell } from './chrome.mjs';
import {
  renderAdSlotHtml,
  renderBreakingBandHtml,
  renderBriefingItemHtml,
  renderCardHtml,
  renderCardPrimaryPill,
  renderRecommendationsHtml,
  renderReelsCinemaBandHtml,
  renderThumbnailMarkup,
  renderWireRowHtml
} from './components.mjs';

export function renderFeedPageHtml({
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
  const filtered = isJobs ? [] : (isHome ? (indiaArticles.length ? indiaArticles : articles) : articles.filter(a => a.channelId === channelFilter));
  const regionalTelugu = (isHome && indiaArticles.length && teluguArticles.length) ? teluguArticles.slice(0, teluguArticles.length >= 6 ? 6 : 3) : [];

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
  const briefing = filtered.slice(1, 5);
  const videoPool = filtered.filter(a => a.mode === 'video' || a.youtubeId);
  const writtenPool = filtered.filter(a => a.id !== lead?.id && a.mode !== 'video' && !a.youtubeId);
  const gridStories = writtenPool.length ? writtenPool.slice(0, 12) : filtered.slice(1, 13).filter(a => !briefing.some(b => b.id === a.id));
  const breakingBandHtml = !isJobs ? renderBreakingBandHtml(filtered, prefix) : '';

  let bodyHtml = '';
  if (!filtered.length) {
    bodyHtml = isJobs
      ? `<div class="container"><section aria-label="Jobs Desk" class="section-block">
      <div class="section-bar"><h1 class="section-title">Jobs &amp; Exam Notifications</h1><span class="section-sub">Coming Soon</span></div>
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
            <a class="btn-sharp btn-sharp-primary" href="${prefix}">Latest News</a>
            <a class="btn-sharp" href="${prefix}in/">India Edition</a>
            <a class="btn-sharp" href="${prefix}te/">తెలుగు వార్తలు</a>
          </div>
        </div>
      </div>
    </section></div>`
      : `<div class="container"><section class="empty-state section-block">
      <span class="badge">LIVE AUTOMATED NEWSROOM</span>
      <h2>${isTe ? 'తెలుగు వార్తల విభాగం సిద్ధంగా ఉంది' : 'EnrootOne Digital Newsroom Is Live'}</h2>
      <p>${isTe ? 'తెలంగాణ మరియు ఆంధ్రప్రదేశ్ తాజా వార్తలు త్వరలోనే ఇక్కడ కనిపిస్తాయి.' : 'Every verified story published by our Telugu and India desks automatically appears here.'}</p>
      <div class="social-follow" style="justify-content:center">
        <a class="btn-sharp btn-sharp-primary" href="https://www.facebook.com/1340993485760400" target="_blank" rel="noopener">Facebook Telugu</a>
        <a class="btn-sharp" href="https://www.facebook.com/1298533613339134" target="_blank" rel="noopener">Facebook India</a>
        <a class="btn-sharp" href="${prefix}about.html">About Newsroom</a>
      </div>
    </section></div>`;
  } else {
    const leadHasImg = Boolean(resolveWebAssetUrl(lead.imageUrl, { prefix }));
    const leadExcerpt = lead.metaDescription || lead.paragraphs?.[0] || '';
    const leadCardHtml = `<a class="hero-card${leadHasImg ? '' : ' has-fallback'}" lang="${escapeHtml(lead.lang || 'en')}" href="${prefix}${resolveArticleRelPath(lead)}">
      <div class="hero-media">${renderThumbnailMarkup(lead, true, { prefix, heroFallback: true })}</div>
      <div class="hero-body">
        <div class="meta-row">${renderCardPrimaryPill(lead)}${lead.beat ? `<span class="meta-topic">${escapeHtml(lead.beat)}</span>` : ''}</div>
        <h2 class="hero-title">${escapeHtml(lead.headline)}</h2>
        ${leadExcerpt ? `<p class="hero-desc">${escapeHtml(leadExcerpt)}</p>` : ''}
        <div class="hero-foot">
          <span class="hero-foot-meta">${escapeHtml(lead.locationDisplay || '')} &middot; ${escapeHtml(formatReadableIstDate(lead.publishedAt, lead.lang))}</span>
          <span class="btn-sharp-inline">${lead.lang === 'te' ? 'పూర్తి వార్త' : 'Read report'} &rarr;</span>
        </div>
      </div>
    </a>`;

    const frontStageHtml = briefing.length
      ? `<div class="frontpage-grid">${leadCardHtml}<aside class="briefing-panel" aria-label="Top Headlines"><div class="briefing-head"><h2><span class="edition-dot" aria-hidden="true"></span>${isTe ? 'ప్రధాన వార్తలు' : 'Top Briefing'}</h2><span class="section-sub">Latest</span></div><div class="briefing-list">${briefing.map((b, i) => renderBriefingItemHtml(b, prefix, i)).join('\n')}</div></aside></div>`
      : leadCardHtml;

    const wireSectionHtml = gridStories.length
      ? `<div class="wire-section"><div class="wire-head"><h2 class="wire-heading">${isTe ? 'తాజా తెలుగు నివేదికలు' : 'Top Reports &amp; Explainers'}</h2><span class="section-sub">${gridStories.length} ${gridStories.length === 1 ? 'Report' : 'Reports'}</span></div><div class="wire-list${gridStories.length === 1 ? ' is-single' : ''}">${gridStories.map(a => renderWireRowHtml(a, prefix)).join('\n')}</div></div>`
      : '';

    const cinemaBandHtml = videoPool.length
      ? renderReelsCinemaBandHtml({
          items: videoPool.slice(0, 10),
          prefix,
          heading: isTe ? 'తెలుగు షార్ట్స్ & వీడియోలు' : (isIn ? 'Watch: India Reels' : 'Watch: India & National Reels'),
          sublabel: isTe ? 'YouTube Shorts' : 'Instagram · Facebook',
          ctaHref: isHome ? `${prefix}in/` : '',
          ctaText: isHome ? 'All India' : ''
        })
      : '';

    const regionalTeluguHtml = regionalTelugu.length
      ? `<div class="container"><section class="telugu-shelf-section" lang="te" aria-label="Telugu Regional News">
        <div class="section-bar"><div><span class="telugu-chip">తెలుగు &middot; TS &amp; AP</span><h2 class="section-title">తెలుగు వార్తలు</h2></div><a class="section-link" href="${prefix}te/">All తెలుగు (${teluguArticles.length}) &rarr;</a></div>
        <div class="news-grid news-grid-telugu">${regionalTelugu.map(a => renderCardHtml(a, prefix)).join('\n')}</div>
      </section></div>`
      : '';

    const nonLead = filtered.filter(a => a.id !== lead?.id);
    const guideItems = nonLead.filter(a => a.keepForever || a.viralityAngle === 'SAVABLE_GUIDE');
    let recommendedItems = guideItems.slice(0, 4);
    if (recommendedItems.length < 2) {
      const used = new Set(recommendedItems.map(a => a.id));
      recommendedItems = [...recommendedItems, ...nonLead.filter(a => !used.has(a.id))].slice(0, 4);
    }
    const guidesBandHtml = recommendedItems.length
      ? `<div class="guides-band"><div class="container">${renderRecommendationsHtml({ items: recommendedItems, prefix, heading: isTe ? 'ముఖ్య గైడ్‌లు & ఎక్స్‌ప్లైనర్లు' : 'Recommended Guides & Explainers', sublabel: 'High Utility' })}</div></div>`
      : '';

    bodyHtml = `${breakingBandHtml}
    <div class="container"><section aria-label="Top Stories" class="section-block">
      <div class="section-bar">
        <div>
          <div class="section-eyebrow"><span class="edition-dot" aria-hidden="true"></span><span>${escapeHtml(formatCompactEditionDate(lang))} &middot; IST</span></div>
          <h1 class="section-title">${isTe ? 'తెలుగు వార్తలు &middot; TS &amp; AP' : (isIn ? 'India Desk &middot; Top Reports' : 'Latest India &amp; National News')}</h1>
        </div>
        ${isHome && teluguArticles.length ? `<a class="section-link" href="${prefix}te/" lang="te">తెలుగు వార్తలు &rarr;</a>` : `<span class="section-sub">${filtered.length} ${filtered.length === 1 ? 'Story' : 'Stories'}</span>`}
      </div>
      ${frontStageHtml}
      ${renderAdSlotHtml(adsenseClient, Boolean(adsenseClient), 'home-top')}
      ${wireSectionHtml}
    </section></div>
    ${cinemaBandHtml}
    ${regionalTeluguHtml}
    ${guidesBandHtml}`;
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
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: pageTitle, description: pageDesc, url: resolveCanonicalUrl(siteOrigin, relSelf) }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav },
    mainHtml: bodyHtml,
    fullBleed: true
  });
}

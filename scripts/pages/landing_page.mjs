import {
  escapeHtml,
  formatCompactEditionDate,
  resolveArticleRelPath,
  resolveCanonicalUrl,
  resolveWebAssetUrl
} from './utils.mjs';
import { EDITIONS } from './editions.mjs';
import { iconSvg } from './icons.mjs';
import { renderHtmlShell } from './chrome.mjs';
import { renderWireRowHtml } from './components.mjs';

export function renderLandingPageHtml({
  articles = [],
  siteOrigin,
  prefix = './',
  buildVersion,
  adsenseClient = '',
  ga4Id = '',
  gscToken = ''
}) {
  const byEdition = new Map();
  for (const ed of EDITIONS) {
    byEdition.set(ed.id, articles.filter(a => a.channelId === ed.id));
  }

  const latestAcrossEditions = EDITIONS
    .map(ed => (byEdition.get(ed.id) || [])[0] || null)
    .filter(Boolean);
  const ogLead = latestAcrossEditions[0] || null;

  const editionCardsHtml = EDITIONS.map(ed => {
    const items = byEdition.get(ed.id) || [];
    const latest = items[0] || null;
    return `<a class="edition-portal-card" href="${prefix}${ed.route}/"${ed.lang !== 'en' ? ` lang="${escapeHtml(ed.lang)}"` : ''}>
      <div class="edition-portal-top">
        <span class="edition-portal-code">${escapeHtml(ed.code)}</span>
        <span class="edition-portal-count">${items.length} ${items.length === 1 ? 'report' : 'reports'}</span>
      </div>
      <h2 class="edition-portal-name">${escapeHtml(ed.nativeLabel)}</h2>
      <p class="edition-portal-sub">${escapeHtml(ed.subtitle)}</p>
      ${latest ? `<p class="edition-portal-latest">${escapeHtml(latest.headline)}</p>` : ''}
      <span class="edition-portal-cta">${escapeHtml(ed.lang === 'te' ? 'తెలుగు ఎడిషన్ తెరవండి' : `Open ${ed.shortLabel} Edition`)} ${iconSvg('arrowUpRight', 14)}</span>
    </a>`;
  }).join('\n');

  const mainHtml = `<div class="container">
    <section class="portal-hero" aria-label="EnrootOne Editions">
      <div class="edition-masthead" style="border-bottom:0;padding:0 0 8px;">
        <p class="eyebrow-red" style="margin:0;">EnrootOne Media</p>
        <span class="section-sub">${escapeHtml(formatCompactEditionDate('en'))} &middot; IST</span>
      </div>
      <h1 class="portal-title">India, beyond the headlines.</h1>
      <p class="portal-copy">Independent newsrooms operating dedicated editions with their own headlines, categories, reels, and search — united under one shared editorial standard.</p>
      <div class="edition-portal-grid">${editionCardsHtml}</div>
    </section>

    ${latestAcrossEditions.length ? `<section class="section-block" aria-label="Top Story From Each Edition">
      <div class="section-bar">
        <div>
          <p class="eyebrow-red">Across Editions</p>
          <h2 class="section-title">Latest Lead Stories</h2>
        </div>
      </div>
      <div class="wire-list">${latestAcrossEditions.map(a => renderWireRowHtml(a, prefix)).join('\n')}</div>
    </section>` : ''}

    <section class="section-block" style="border-top:1px solid var(--line);" aria-label="Shared Hubs &amp; Standards">
      <div class="section-bar">
        <div>
          <p class="eyebrow-red">Shared Across Editions</p>
          <h2 class="section-title">Global Hubs &amp; Standards</h2>
        </div>
      </div>
      <div class="portal-hub-strip">
        <a class="discover-tile" href="${prefix}jobs/">${iconSvg('briefcase', 18)}<h3>Jobs &amp; Exams</h3><p>Shared recruitment hub</p></a>
        <a class="discover-tile" href="${prefix}about.html">${iconSvg('landmark', 18)}<h3>About EnrootOne</h3><p>Our mission &amp; desks</p></a>
        <a class="discover-tile" href="${prefix}editorial-policy.html">${iconSvg('fileText', 18)}<h3>Editorial Policy</h3><p>Verification standards</p></a>
        <a class="discover-tile" href="${prefix}corrections.html">${iconSvg('search', 18)}<h3>Corrections</h3><p>Fact-checks &amp; review</p></a>
      </div>
    </section>
  </div>`;

  const pageTitle = 'EnrootOne — India & Telugu Digital Newsrooms';
  const pageDesc = 'Independent digital newsroom with dedicated India (English) and Telugu (Telangana & AP) editions plus shared Jobs and Editorial Standards.';

  return renderHtmlShell({
    lang: 'en',
    title: pageTitle,
    description: pageDesc,
    canonicalUrl: resolveCanonicalUrl(siteOrigin, ''),
    ogType: 'website',
    ogImage: resolveWebAssetUrl(ogLead?.imageUrl || '', { siteOrigin, absolute: true }),
    ogLocale: 'en_IN',
    prefix,
    buildVersion,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: pageTitle, description: pageDesc, url: resolveCanonicalUrl(siteOrigin, '') }],
    adsenseClient,
    allowAds: Boolean(adsenseClient),
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'home', edition: null },
    mainHtml,
    fullBleed: true
  });
}

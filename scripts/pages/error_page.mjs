import { resolveWebSiteBasePath } from '../../src/automation/web_publisher.mjs';
import { EDITIONS } from './editions.mjs';
import { escapeHtml, resolveCanonicalUrl } from './utils.mjs';
import { renderHtmlShell } from './chrome.mjs';
import { renderRecommendationsHtml } from './components.mjs';

export function renderNotFoundPageHtml({ articles = [], siteOrigin, buildVersion, ga4Id = '', gscToken = '' }) {
  const baseHref = resolveWebSiteBasePath(siteOrigin);
  const mainHtml = `<section class="empty-state" aria-label="Page Not Found">
    <span class="badge">ERROR 404</span>
    <div class="error-code">404</div>
    <h1>Story or Page Not Found</h1>
    <p>This page doesn&apos;t exist or may have been moved. Choose an edition or explore today&apos;s verified reports below.</p>
    <div class="social-follow" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:300px;margin:0 auto;">
      <a class="btn-sharp btn-sharp-primary" href="${baseHref}">All Editions</a>
      ${EDITIONS.map(ed => `<a class="btn-sharp" href="${baseHref}${ed.route}/"${ed.lang !== 'en' ? ` lang="${escapeHtml(ed.lang)}"` : ''}>${escapeHtml(ed.shortLabel)}</a>`).join('\n      ')}
      <a class="btn-sharp" href="${baseHref}jobs/">Jobs</a>
    </div>
  </section>
  ${renderRecommendationsHtml({ items: articles.slice(0, 4), prefix: baseHref, heading: 'Latest Verified Stories', sublabel: 'Continue Reading' })}`;

  return renderHtmlShell({
    lang: 'en',
    title: 'Page Not Found (404) — EnrootOne',
    description: 'The requested page could not be found on EnrootOne Newsroom.',
    canonicalUrl: resolveCanonicalUrl(siteOrigin, '404.html'),
    robotsMeta: 'noindex,follow',
    prefix: baseHref,
    buildVersion,
    ga4Id,
    gscToken,
    headerProps: { activeNav: 'home', edition: null },
    mainHtml
  });
}

export function renderRedirectHtml({ targetUrl, label = 'EnrootOne' }) {
  const safeUrl = escapeHtml(targetUrl);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="robots" content="noindex,follow">
  <link rel="canonical" href="${safeUrl}">
  <meta http-equiv="refresh" content="0; url=${safeUrl}">
  <title>Redirecting to ${escapeHtml(label)}…</title>
</head>
<body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;">
  <p>Redirecting to <a href="${safeUrl}">${escapeHtml(label)}</a>…</p>
</body>
</html>\n`;
}

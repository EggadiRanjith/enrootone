import { resolveWebSiteBasePath } from '../../src/automation/web_publisher.mjs';
import { resolveCanonicalUrl } from './utils.mjs';
import { renderHtmlShell } from './chrome.mjs';
import { renderRecommendationsHtml } from './components.mjs';

export function renderNotFoundPageHtml({ articles = [], siteOrigin, buildVersion, ga4Id = '', gscToken = '' }) {
  const baseHref = resolveWebSiteBasePath(siteOrigin);
  const mainHtml = `<section class="empty-state" aria-label="Page Not Found">
    <span class="badge">ERROR 404</span>
    <div class="error-code">404</div>
    <h2>Story or Page Not Found</h2>
    <p>This story URL may have moved or expired. Explore today&apos;s verified reports across India, Telugu, or Jobs below.</p>
    <div class="social-follow" style="justify-content:center">
      <a class="social-btn" href="${baseHref}">Latest</a>
      <a class="social-btn" href="${baseHref}in/">India</a>
      <a class="social-btn" href="${baseHref}te/">తెలుగు</a>
      <a class="social-btn" href="${baseHref}jobs/">Jobs</a>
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
    headerProps: { activeNav: 'home' },
    mainHtml
  });
}

import { EDITIONS } from './editions.mjs';
import {
  escapeXml,
  resolveArticleRelPath,
  resolveCanonicalUrl
} from './utils.mjs';

export function buildSitemapXml({ siteOrigin, articles, extraPaths = [] }) {
  const editionRoots = EDITIONS.flatMap(ed => [
    `${ed.route}/`,
    `${ed.route}/headlines/`,
    `${ed.route}/latest/`,
    `${ed.route}/explore/`,
    `${ed.route}/swiper/`,
    `${ed.route}/reels/`
  ]);
  const staticPaths = [
    '',
    ...editionRoots,
    'jobs/',
    'about.html', 'editorial-policy.html', 'corrections.html', 'contact.html', 'terms.html', 'privacy.html', 'data-deletion.html',
    ...extraPaths
  ];
  const uniquePaths = [...new Set(staticPaths)];
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    ...uniquePaths.map(p => ({ loc: resolveCanonicalUrl(siteOrigin, p), lastmod: today })),
    ...articles.map(a => ({ loc: resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(a)), lastmod: String(a.updatedAt || a.publishedAt || '').slice(0, 10) || today }))
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${escapeXml(u.lastmod)}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

export function buildRssXml({ siteOrigin, articles, title = 'EnrootOne — Telugu & India Newsroom', description = 'Verified Telangana, Andhra Pradesh & India news updates.', language = 'en-in', selfPath = '' }) {
  const items = articles.slice(0, 50).map(a => {
    const link = resolveCanonicalUrl(siteOrigin, resolveArticleRelPath(a));
    const pubDate = new Date(Date.parse(a.publishedAt || '') || Date.now()).toUTCString();
    return `  <item>\n    <title>${escapeXml(a.headline)}</title>\n    <link>${escapeXml(link)}</link>\n    <guid isPermaLink="true">${escapeXml(link)}</guid>\n    <pubDate>${escapeXml(pubDate)}</pubDate>\n    <category>${escapeXml(a.beat || 'News')}</category>\n    <description>${escapeXml(a.metaDescription || a.paragraphs?.[0] || '')}</description>\n  </item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>${escapeXml(title)}</title>\n  <link>${escapeXml(resolveCanonicalUrl(siteOrigin, selfPath))}</link>\n  <description>${escapeXml(description)}</description>\n  <language>${escapeXml(language)}</language>\n${items}\n</channel>\n</rss>\n`;
}

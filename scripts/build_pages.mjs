import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllWebArticles, resolveWebSiteBasePath, resolveWebSiteOrigin } from '../src/automation/web_publisher.mjs';
import {
  cleanLocationDisplay,
  collectCategoryGroups,
  injectNoIndexTag,
  normalizeAdsenseClient,
  normalizeGa4MeasurementId,
  normalizeGscVerification,
  resolveArticleRelPath,
  resolveCanonicalUrl
} from './pages/utils.mjs';
import {
  buildRssXml,
  buildSitemapXml,
  EDITIONS,
  renderArticlePageHtml,
  renderCategoryPageHtml,
  renderDiscoverPageHtml,
  renderFeedPageHtml,
  renderHeadlinesPageHtml,
  renderLandingPageHtml,
  renderLatestWirePageHtml,
  renderNotFoundPageHtml,
  renderRedirectHtml,
  renderReelsHubPageHtml,
  renderSwiperPageHtml,
  renderTrustPageHtml
} from './pages/templates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');

const POLICY_PAGES = [
  ['about.html', 'about', 'About EnrootOne'],
  ['editorial-policy.html', 'policy', 'Editorial Policy'],
  ['corrections.html', 'corrections', 'Corrections'],
  ['contact.html', 'contact', 'Contact Desk'],
  ['privacy.html', 'privacy', 'Privacy Policy'],
  ['terms.html', 'terms', 'Terms of Use'],
  ['data-deletion.html', 'data-deletion', 'Data Deletion']
];

function serializeFeedItem(a) {
  return {
    id: a.id,
    slug: a.slug,
    url: resolveArticleRelPath(a),
    channelId: a.channelId,
    lang: a.lang || 'en',
    headline: a.headline,
    beat: a.beat,
    excerpt: a.metaDescription || a.paragraphs?.[0] || '',
    locationDisplay: a.locationDisplay,
    imageUrl: a.imageUrl || '',
    isSensitive: Boolean(a.isSensitive),
    publishedAt: a.publishedAt,
    hasVideo: Boolean(a.youtubeId || a.mode === 'video')
  };
}

export async function bundleStylesheet(repoRoot, targetDir, manifestName = 'news.css') {
  const stylesDir = path.join(repoRoot, 'public', 'styles');
  const manifestPath = path.join(stylesDir, manifestName);
  const manifest = await fs.readFile(manifestPath, 'utf8');
  const imports = [...manifest.matchAll(/@import\s+url\(['"]?\.\/([^'")]+)['"]?\);/gi)].map(m => m[1]);
  if (!imports.length) return;
  const parts = await Promise.all(imports.map(async file => {
    const partPath = path.join(stylesDir, file);
    let css;
    try {
      css = await fs.readFile(partPath, 'utf8');
    } catch (err) {
      throw new Error(`Missing CSS partial "${file}" imported by "${manifestName}": ${err.message}`);
    }
    return `/* --- ${file} --- */\n${css.trim()}`;
  }));
  await fs.writeFile(path.join(targetDir, 'styles', manifestName), parts.join('\n\n') + '\n', 'utf8');
}

export function rewriteStaticHtml(raw, fileName, buildVersion) {
  const out = raw
    .replace(/(["'])\.\.\/src\//g, '$1src/')
    .replace(/(["'])\.\.\/config\//g, '$1config/')
    .replace(/(["'])\.\.\/data\//g, '$1data/')
    .replace(/\b(href|src)=(["'])(\.\/)?((?:styles\/(?:news|dashboard|tokens|panel-fonts)\.css)|(?:src\/(?:web|engine)\/[a-z0-9_-]+\.js))(?:\?v=[^"']*)?\2/gi, (_, attr, q, dotSlash = '', assetPath) => `${attr}=${q}${dotSlash}${assetPath}?v=${buildVersion}${q}`);

  return (fileName === 'admin.html' || fileName === 'preview.html') ? injectNoIndexTag(out) : out;
}

async function writeHtml(filePath, html) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, html, 'utf8');
}

/**
 * Assembles the self-contained static deploy bundle in `_site/` for GitHub Pages.
 * Structure:
 *   /                -> Universal landing portal
 *   /{edition.route}/ -> Independent newsroom sub-site per active edition (zero template duplication)
 *   /jobs/, /*.html  -> Shared global pages
 */
export async function buildPagesBundle({
  repoRoot = DEFAULT_REPO_ROOT,
  siteDir = '',
  siteOrigin = '',
  adsenseClient = '',
  ga4MeasurementId = '',
  gscVerification = ''
} = {}) {
  const targetDir = siteDir || path.join(repoRoot, '_site');
  const origin = await resolveWebSiteOrigin({ repoRoot, siteOrigin });
  const adInfo = normalizeAdsenseClient(adsenseClient || process.env.ADSENSE_PUB_ID || process.env.ADSENSE_CLIENT_ID || '');
  const activeAdClient = adInfo ? adInfo.client : '';
  const activeGa4Id = normalizeGa4MeasurementId(ga4MeasurementId || process.env.GA4_MEASUREMENT_ID || '');
  const activeGscToken = normalizeGscVerification(gscVerification || process.env.GSC_VERIFICATION || '');
  const buildVersion = Date.now().toString(36);

  try {
    await fs.rm(targetDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 120 });
  } catch (_) {
    const existing = await fs.readdir(targetDir, { withFileTypes: true }).catch(() => []);
    for (const item of existing) {
      await fs.rm(path.join(targetDir, item.name), { recursive: true, force: true, maxRetries: 4, retryDelay: 120 }).catch(() => {});
    }
  }
  await fs.mkdir(targetDir, { recursive: true });

  await fs.cp(path.join(repoRoot, 'public'), targetDir, { recursive: true });
  await fs.cp(path.join(repoRoot, 'src', 'web'), path.join(targetDir, 'src', 'web'), { recursive: true }).catch(() => {});
  await fs.cp(path.join(repoRoot, 'src', 'engine'), path.join(targetDir, 'src', 'engine'), { recursive: true }).catch(() => {});
  await fs.cp(path.join(repoRoot, 'data', 'web', 'media'), path.join(targetDir, 'data', 'web', 'media'), { recursive: true }).catch(() => {});

  // Inline modular CSS manifests into single fast requests
  await bundleStylesheet(repoRoot, targetDir, 'news.css');
  await bundleStylesheet(repoRoot, targetDir, 'dashboard.css');

  for (const staticFile of ['admin.html', 'preview.html']) {
    const htmlPath = path.join(targetDir, staticFile);
    try {
      const raw = await fs.readFile(htmlPath, 'utf8');
      await fs.writeFile(htmlPath, rewriteStaticHtml(raw, staticFile, buildVersion), 'utf8');
    } catch (_) {}
  }

  const { articles: loadedArticles } = await loadAllWebArticles({ repoRoot });
  const hasReal = loadedArticles.some(a => !String(a?.id || '').startsWith('demo-'));
  const rawArticles = hasReal ? loadedArticles.filter(a => !String(a?.id || '').startsWith('demo-')) : loadedArticles;
  const articles = rawArticles.map(a => a?.locationDisplay ? { ...a, locationDisplay: cleanLocationDisplay(a.locationDisplay) } : a);

  const sharedBase = { siteOrigin: origin, buildVersion, adsenseClient: activeAdClient, ga4Id: activeGa4Id, gscToken: activeGscToken };
  const generatedAt = new Date().toISOString();

  // 1. Universal landing portal (/)
  await writeHtml(path.join(targetDir, 'index.html'), renderLandingPageHtml({ ...sharedBase, articles, prefix: './' }));

  // 2. Shared global Jobs hub (/jobs/)
  await writeHtml(path.join(targetDir, 'jobs', 'index.html'), renderFeedPageHtml({ ...sharedBase, channelFilter: 'jobs', articles: [], prefix: '../' }));

  // 3. Shared global Editorial & Trust pages (rendered once at root)
  for (const [file, key] of POLICY_PAGES) {
    await writeHtml(path.join(targetDir, file), renderTrustPageHtml({ pageKey: key, siteOrigin: origin, prefix: './', buildVersion, ga4Id: activeGa4Id, gscToken: activeGscToken }));
  }

  // 4. Independent newsroom sub-sites (single loop for all active editions)
  const categorySitemapPaths = [];
  let totalCategories = 0;

  for (const edition of EDITIONS) {
    const edArticles = articles.filter(a => a.channelId === edition.id);
    const edCategories = collectCategoryGroups(edArticles);
    const edDir = path.join(targetDir, edition.route);
    const edShared = { ...sharedBase, edition, articles: edArticles };
    totalCategories += edCategories.length;

    await writeHtml(path.join(edDir, 'index.html'), renderFeedPageHtml({ ...edShared, channelFilter: edition.id, prefix: '../' }));
    await writeHtml(path.join(edDir, 'headlines', 'index.html'), renderHeadlinesPageHtml({ ...edShared, prefix: '../../' }));
    await writeHtml(path.join(edDir, 'latest', 'index.html'), renderLatestWirePageHtml({ ...edShared, prefix: '../../' }));
    await writeHtml(path.join(edDir, 'explore', 'index.html'), renderDiscoverPageHtml({ ...edShared, categoryGroups: edCategories, prefix: '../../' }));
    await writeHtml(path.join(edDir, 'swiper', 'index.html'), renderSwiperPageHtml({ ...edShared, prefix: '../../' }));
    await writeHtml(path.join(edDir, 'reels', 'index.html'), renderReelsHubPageHtml({ ...edShared, prefix: '../../' }));

    for (const group of edCategories) {
      await writeHtml(path.join(edDir, 'category', group.slug, 'index.html'), renderCategoryPageHtml({ ...edShared, group, prefix: '../../../' }));
      categorySitemapPaths.push(`${edition.route}/category/${group.slug}/`);
    }

    for (const article of edArticles) {
      const related = edArticles.filter(a => a.id !== article.id).slice(0, 4);
      await writeHtml(
        path.join(edDir, article.slug, 'index.html'),
        renderArticlePageHtml({ ...sharedBase, edition, article, relatedArticles: related, prefix: '../../' })
      );
    }

    // Edition-scoped search JSON & RSS feed
    await writeHtml(path.join(edDir, 'data', 'feed.json'), JSON.stringify({
      generatedAt,
      edition: edition.id,
      count: edArticles.length,
      articles: edArticles.map(serializeFeedItem)
    }, null, 2));
    await writeHtml(path.join(edDir, 'rss.xml'), buildRssXml({
      siteOrigin: origin,
      articles: edArticles,
      title: `EnrootOne ${edition.shortLabel}`,
      description: edition.homeDesc,
      language: edition.locale.toLowerCase().replace('_', '-'),
      selfPath: `${edition.route}/`
    }));

    // Friendly alias redirect stubs (e.g., /india/ -> /in/, /telugu/ -> /te/)
    for (const alias of edition.aliases || []) {
      if (alias && alias !== edition.route) {
        await writeHtml(
          path.join(targetDir, alias, 'index.html'),
          renderRedirectHtml({ targetUrl: resolveCanonicalUrl(origin, `${edition.route}/`), label: edition.nativeLabel })
        );
      }
    }
  }

  // 5. Combined global Search feed, 404, manifest, sitemap, RSS & robots.txt
  await writeHtml(path.join(targetDir, 'data', 'web-feed.json'), JSON.stringify({
    generatedAt,
    count: articles.length,
    editions: EDITIONS.map(e => ({ id: e.id, route: e.route, label: e.nativeLabel })),
    articles: articles.map(serializeFeedItem)
  }, null, 2));

  await writeHtml(path.join(targetDir, '404.html'), renderNotFoundPageHtml({ ...sharedBase, articles }));
  await fs.writeFile(path.join(targetDir, 'site.webmanifest'), JSON.stringify({
    name: 'EnrootOne Newsroom', short_name: 'EnrootOne', description: 'Verified Telugu & India bilingual digital newsroom.',
    start_url: resolveWebSiteBasePath(origin), scope: resolveWebSiteBasePath(origin),
    display: 'standalone', background_color: '#ffffff', theme_color: '#d52b32',
    icons: [
      { src: `${resolveWebSiteBasePath(origin)}assets/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: `${resolveWebSiteBasePath(origin)}assets/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  }, null, 2) + '\n', 'utf8');
  await fs.writeFile(path.join(targetDir, 'sitemap.xml'), buildSitemapXml({ siteOrigin: origin, articles, extraPaths: categorySitemapPaths }), 'utf8');
  await fs.writeFile(path.join(targetDir, 'rss.xml'), buildRssXml({ siteOrigin: origin, articles }), 'utf8');
  await fs.writeFile(path.join(targetDir, 'robots.txt'), [
    'User-agent: *', 'Disallow: /admin.html', 'Disallow: /preview.html', 'Disallow: /src/', 'Disallow: /config/',
    'Disallow: /data/state/', 'Disallow: /data/pending/', 'Disallow: /data/growth/',
    'Allow: /data/web/media/', 'Disallow: /data/web/*.json', 'Allow: /',
    `Sitemap: ${resolveCanonicalUrl(origin, 'sitemap.xml')}`, ''
  ].join('\n'), 'utf8');

  if (adInfo) {
    await fs.writeFile(path.join(targetDir, 'ads.txt'), `google.com, ${adInfo.pubId}, DIRECT, f08c47fec0942fa0\n`, 'utf8');
  }

  console.log(`Built static Pages bundle -> ${targetDir} (${EDITIONS.length} editions, ${articles.length} articles, ${totalCategories} scoped categories)`);
  return { targetDir, editionCount: EDITIONS.length, articleCount: articles.length, categoryCount: totalCategories, siteOrigin: origin };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildPagesBundle().catch(err => {
    console.error('build:pages failed:', err.message);
    process.exit(1);
  });
}

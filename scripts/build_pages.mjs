import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAllWebArticles, resolveWebSiteBasePath, resolveWebSiteOrigin } from '../src/automation/web_publisher.mjs';
import {
  channelPathSegment,
  injectNoIndexTag,
  normalizeAdsenseClient,
  normalizeGa4MeasurementId,
  normalizeGscVerification,
  resolveArticleRelPath,
  resolveCanonicalUrl
} from './pages/utils.mjs';
import {
  buildTopChromeHtml,
  renderFooterHtml,
  renderHeaderHtml,
  UI_CONTROLS_SCRIPT,
  UI_OVERLAYS_BOTTOM_HTML
} from './pages/chrome.mjs';
import {
  buildRssXml,
  buildSitemapXml,
  renderArticlePageHtml,
  renderFeedPageHtml,
  renderNotFoundPageHtml
} from './pages/templates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');

const POLICY_PAGES = [
  ['about.html', 'about', 'About Newsroom'],
  ['editorial-policy.html', 'policy', 'Editorial Policy'],
  ['contact.html', 'contact', 'Contact Desk'],
  ['terms.html', 'terms', 'Terms of Use'],
  ['privacy.html', 'privacy', 'Privacy Policy'],
  ['data-deletion.html', 'data-deletion', 'Data Deletion']
];

function findElementBounds(html, tagName, openTagRegex) {
  const match = openTagRegex.exec(html);
  if (!match) return null;
  const start = match.index;
  const contentStart = start + match[0].length;
  const tokenRe = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'gi');
  tokenRe.lastIndex = contentStart;
  let depth = 1;
  let token;
  while ((token = tokenRe.exec(html))) {
    if (token[1]) {
      depth -= 1;
      if (depth === 0) {
        return { start, contentStart, innerEnd: token.index, outerEnd: token.index + token[0].length };
      }
    } else if (!token[0].endsWith('/>')) {
      depth += 1;
    }
  }
  return null;
}

function stripElementBlock(html, tagName, openTagRegex) {
  let out = html;
  let bounds;
  while ((bounds = findElementBounds(out, tagName, openTagRegex))) {
    let tail = bounds.outerEnd;
    while (tail < out.length && (out[tail] === ' ' || out[tail] === '\t')) tail += 1;
    if (out.slice(tail, tail + 2) === '\r\n') tail += 2;
    else if (out[tail] === '\n') tail += 1;
    out = out.slice(0, bounds.start) + out.slice(tail);
  }
  return out;
}

function unwrapElementBlock(html, tagName, openTagRegex) {
  let out = html;
  let bounds;
  while ((bounds = findElementBounds(out, tagName, openTagRegex))) {
    const inner = out.slice(bounds.contentStart, bounds.innerEnd).trim();
    out = out.slice(0, bounds.start) + inner + out.slice(bounds.outerEnd);
  }
  return out;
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
  let out = raw
    .replace(/(["'])\.\.\/src\//g, '$1src/')
    .replace(/(["'])\.\.\/config\//g, '$1config/')
    .replace(/(["'])\.\.\/data\//g, '$1data/')
    .replace(/\b(href|src)=(["'])(\.\/)?((?:styles\/(?:news|site|dashboard|tokens|panel-fonts)\.css)|(?:src\/(?:web|engine)\/[a-z0-9_-]+\.js))(?:\?v=[^"']*)?\2/gi, (_, attr, q, dotSlash = '', assetPath) => `${attr}=${q}${dotSlash}${assetPath}?v=${buildVersion}${q}`);

  if (fileName === 'admin.html' || fileName === 'preview.html') return injectNoIndexTag(out);

  const policyMeta = POLICY_PAGES.find(([file]) => file === fileName);
  if (!policyMeta) return out;

  const [, activeNav] = policyMeta;
  const policyNavHtml = `<aside class="policy-nav" aria-label="Newsroom &amp; Policy Navigation"><h3>Newsroom &amp; Policy</h3>${POLICY_PAGES.map(([file, , label]) => `<a class="policy-nav-link${fileName === file ? ' active' : ''}" href="./${file}">${label}</a>`).join('\n')}</aside>`;

  // Strip any pre-existing chrome/overlays/wrappers before injecting canonical ones (idempotent)
  out = stripElementBlock(out, 'a', /<a\b[^>]*\bclass=["'][^"']*\bskip-link\b[^"']*["'][^>]*>/i);
  out = stripElementBlock(out, 'div', /<div\b[^>]*\bid=["']nav-progress-bar["'][^>]*>/i);
  out = stripElementBlock(out, 'div', /<div\b[^>]*\bid=["']offline-banner["'][^>]*>/i);
  out = stripElementBlock(out, 'nav', /<nav\b[^>]*\bclass=["'][^"']*\bnav-mobile-tabs\b[^"']*["'][^>]*>/i);
  out = stripElementBlock(out, 'button', /<button\b[^>]*\bid=["']back-to-top["'][^>]*>/i);
  out = stripElementBlock(out, 'div', /<div\b[^>]*\bid=["']ui-toast["'][^>]*>/i);
  out = stripElementBlock(out, 'aside', /<aside\b[^>]*\bclass=["'][^"']*\bpolicy-nav\b[^"']*["'][^>]*>/i);
  out = unwrapElementBlock(out, 'div', /<div\b[^>]*\bclass=["'][^"']*\bpolicy-shell\b[^"']*["'][^>]*>/i);

  out = out
    .replace(/<meta name="viewport" content="[^"]*">/i, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
    .replace(/<meta name="theme-color" content="[^"]*">/i, '<meta name="theme-color" content="#f5f5f7">')
    .replace(/'#101110'/g, "'#09090b'")
    .replace(/<body([^>]*)>\s*/i, (_, attrs) => `<body${attrs}>\n  ${buildTopChromeHtml({ includeReadProgress: false })}\n  `)
    .replace(/<main(?![^>]*\bid=)/i, '<main id="main-content"')
    .replace(/<header\b[^>]*\bclass=["'][^"']*\bsite-header\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i, () => renderHeaderHtml({ prefix: './', activeNav }))
    .replace(/<article\b[^>]*\bclass=["'][^"']*\bprose-card\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/i, (_, inner) => `<div class="policy-shell">${policyNavHtml}<article class="prose-card">${inner}</article></div>`)
    .replace(/<footer\b[^>]*\bclass=["'][^"']*\bsite-footer\b[^"']*["'][^>]*>[\s\S]*?<\/footer>\s*/i, () => `${renderFooterHtml({ prefix: './' })}\n  ${UI_OVERLAYS_BOTTOM_HTML}\n  `);

  const uiScriptRe = /<script\b[^>]*data-enrootone-ui="true"[^>]*>[\s\S]*?<\/script>/i;
  const legacyUiRe = /<script(?:\s+[^>]*)?>\s*\(function\(\)\{[\s\S]*?theme-toggle-btn[\s\S]*?<\/script>/i;
  if (uiScriptRe.test(out)) return out.replace(uiScriptRe, () => UI_CONTROLS_SCRIPT);
  if (legacyUiRe.test(out)) return out.replace(legacyUiRe, () => UI_CONTROLS_SCRIPT);
  return out.replace(/<\/body>/i, () => `${UI_CONTROLS_SCRIPT}\n</body>`);
}

/**
 * Assembles the self-contained static deploy bundle in `_site/` for GitHub Pages.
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
  await fs.cp(path.join(repoRoot, 'src'), path.join(targetDir, 'src'), { recursive: true });
  await fs.cp(path.join(repoRoot, 'config'), path.join(targetDir, 'config'), { recursive: true });
  await fs.cp(path.join(repoRoot, 'data'), path.join(targetDir, 'data'), { recursive: true }).catch(() => {});

  // Inline modular CSS manifests into single requests for fast mobile 4G loading (throws if any partial is missing)
  await bundleStylesheet(repoRoot, targetDir, 'news.css');
  await bundleStylesheet(repoRoot, targetDir, 'dashboard.css');

  const entries = await fs.readdir(targetDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const htmlPath = path.join(targetDir, entry.name);
    const rewritten = rewriteStaticHtml(await fs.readFile(htmlPath, 'utf8'), entry.name, buildVersion);
    await fs.writeFile(htmlPath, rewritten, 'utf8');
  }

  const { articles: loadedArticles } = await loadAllWebArticles({ repoRoot });
  const hasReal = loadedArticles.some(a => !String(a?.id || '').startsWith('demo-'));
  const articles = hasReal ? loadedArticles.filter(a => !String(a?.id || '').startsWith('demo-')) : loadedArticles;

  const shared = { articles, siteOrigin: origin, buildVersion, adsenseClient: activeAdClient, ga4Id: activeGa4Id, gscToken: activeGscToken };
  await fs.writeFile(path.join(targetDir, 'index.html'), renderFeedPageHtml({ ...shared, channelFilter: 'all', prefix: './' }), 'utf8');
  for (const [dir, filter] of [['te', 'telugu'], ['in', 'india'], ['jobs', 'jobs']]) {
    await fs.mkdir(path.join(targetDir, dir), { recursive: true });
    await fs.writeFile(path.join(targetDir, dir, 'index.html'), renderFeedPageHtml({ ...shared, channelFilter: filter, prefix: '../' }), 'utf8');
  }

  for (const article of articles) {
    const dir = path.join(targetDir, channelPathSegment(article.channelId), article.slug);
    await fs.mkdir(dir, { recursive: true });
    let related = articles.filter(a => a.id !== article.id && a.channelId === article.channelId).slice(0, 4);
    if (!related.length) related = articles.filter(a => a.id !== article.id).slice(0, 4);
    await fs.writeFile(path.join(dir, 'index.html'), renderArticlePageHtml({ ...shared, article, relatedArticles: related, prefix: '../../' }), 'utf8');
  }

  await fs.mkdir(path.join(targetDir, 'data'), { recursive: true });
  await fs.writeFile(path.join(targetDir, 'data', 'web-feed.json'), JSON.stringify({
    generatedAt: new Date().toISOString(),
    count: articles.length,
    articles: articles.map(a => ({ id: a.id, slug: a.slug, url: resolveArticleRelPath(a), channelId: a.channelId, headline: a.headline, beat: a.beat, locationDisplay: a.locationDisplay, publishedAt: a.publishedAt, hasVideo: Boolean(a.youtubeId) }))
  }, null, 2), 'utf8');

  await fs.writeFile(path.join(targetDir, '404.html'), renderNotFoundPageHtml(shared), 'utf8');
  await fs.writeFile(path.join(targetDir, 'site.webmanifest'), JSON.stringify({
    name: 'EnrootOne Newsroom', short_name: 'EnrootOne', description: 'Verified Telugu & India bilingual digital newsroom.',
    start_url: resolveWebSiteBasePath(origin), scope: resolveWebSiteBasePath(origin),
    display: 'standalone', background_color: '#f5f5f7', theme_color: '#0066cc'
  }, null, 2) + '\n', 'utf8');
  await fs.writeFile(path.join(targetDir, 'sitemap.xml'), buildSitemapXml({ siteOrigin: origin, articles }), 'utf8');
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

  console.log(`Built static Pages bundle -> ${targetDir} (${articles.length} articles)`);
  return { targetDir, articleCount: articles.length, siteOrigin: origin };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildPagesBundle().catch(err => {
    console.error('build:pages failed:', err.message);
    process.exit(1);
  });
}

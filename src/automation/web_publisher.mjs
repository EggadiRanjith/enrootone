import fs from 'node:fs/promises';
import path from 'node:path';
import {
  hashString,
  isValidArticleImage,
  normalizeChannelId,
  normalizeGoogleDriveImageUrl
} from './sheet_collector.mjs';

export const DEFAULT_WEB_ORIGIN = 'https://enrootone.podu.dev';
export const DEFAULT_WEB_RETENTION_DAYS = 365;
export const MIN_WEB_ARTICLE_CHARS = 420;
export const WEB_REL_DIR = path.join('data', 'web');
const WEB_SHARD_RE = /^(\d{4}-\d{2}-\d{2})\.([a-z0-9-]+)\.json$/i;
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Formats an epoch timestamp as IST calendar date YYYY-MM-DD.
 */
export function formatIstDateString(tsMs = Date.now()) {
  const safeMs = Number.isFinite(tsMs) ? tsMs : Date.now();
  return new Date(safeMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Extracts a canonical 11-character YouTube video/Shorts ID from a raw ID or URL.
 */
export function normalizeYoutubeId(youtubeIdOrUrl = '') {
  const raw = String(youtubeIdOrUrl || '').trim();
  if (!raw) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const m = raw.match(/(?:youtube\.com\/(?:shorts|watch|embed)\/(?:\?v=)?|youtu\.be\/|[?&]v=)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : '';
}

/**
 * Produces a lightweight discover-friendly cover URL without relying on deleted temp assets.
 */
export function optimizeWebImageUrl(rawUrl = '', youtubeId = '', ...extraCandidates) {
  const ytId = normalizeYoutubeId(youtubeId);
  const candidates = [rawUrl, ...extraCandidates];
  for (const item of candidates) {
    const raw = String(item || '').trim();
    if (!raw || /^data:/i.test(raw)) continue;
    if (/^data\/web\/media\/[A-Za-z0-9._-]+$/i.test(raw)) {
      return { url: raw, isDriveHosted: false };
    }
    const candidate = normalizeGoogleDriveImageUrl(raw);
    const driveMatch = candidate.match(/^(https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+)(?:=[a-zA-Z0-9_-]+)?$/i);
    if (driveMatch) {
      return { url: `${driveMatch[1]}=w1200`, isDriveHosted: true };
    }
    if (candidate && isValidArticleImage(candidate) && !/res\.cloudinary\.com\/[^/]+\/video\//i.test(candidate)) {
      return { url: candidate, isDriveHosted: false };
    }
  }
  if (ytId) {
    return { url: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`, isDriveHosted: false };
  }
  return { url: '', isDriveHosted: false };
}

/**
 * Builds a permanent lowercase URL-safe ASCII slug cleanly supporting Telugu & English headlines.
 */
export function buildWebSlug(story = {}, id = '') {
  const explicit = String(story?.slug || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 84);
  if (explicit.length >= 4) return explicit;

  const baseSource = String(story?.seoTitle || story?.ytTitle || story?.title || '')
    .replace(/#shorts\b/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 68);
  const suffix = hashString(id || story?.link || story?.title || String(Date.now())).slice(0, 7);
  if (baseSource.length >= 12) return `${baseSource}-${suffix}`;
  if (baseSource.length >= 3) return `${baseSource}-news-${suffix}`;
  return `story-${suffix}`;
}

/**
 * Resolves the canonical public website origin from explicit override, SITE_ORIGIN, CNAME, or GitHub Pages repo.
 */
export async function resolveWebSiteOrigin({ repoRoot = '', siteOrigin = '', env = process.env } = {}) {
  if (siteOrigin) return String(siteOrigin).trim().replace(/\/+$/, '');
  if (env?.SITE_ORIGIN?.trim()) return env.SITE_ORIGIN.trim().replace(/\/+$/, '');
  if (repoRoot) {
    for (const cnameLoc of [path.join(repoRoot, 'public', 'CNAME'), path.join(repoRoot, 'CNAME')]) {
      try {
        const host = (await fs.readFile(cnameLoc, 'utf8')).trim().split(/\r?\n/)[0].trim();
        if (host && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) {
          return `https://${host}`;
        }
      } catch (_) {}
    }
  }
  const ghRepo = String(env?.GITHUB_REPOSITORY || '').trim();
  if (ghRepo.includes('/')) {
    const [owner, repo] = ghRepo.split('/');
    if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
      return `https://${owner.toLowerCase()}.github.io`;
    }
    return `https://${owner.toLowerCase()}.github.io/${repo}`;
  }
  return DEFAULT_WEB_ORIGIN;
}

export function resolveWebSiteBasePath(siteOrigin = DEFAULT_WEB_ORIGIN) {
  try {
    const pathname = new URL(String(siteOrigin || DEFAULT_WEB_ORIGIN).trim()).pathname || '/';
    return pathname.endsWith('/') ? pathname : `${pathname}/`;
  } catch (_) {
    return '/';
  }
}

/**
 * Computes the live article permalink (or safe channel edition hub if the story will not generate an article page).
 */
export function buildWebArticleUrl({ story = {}, channel = null, siteOrigin = DEFAULT_WEB_ORIGIN } = {}) {
  const cleanOrigin = String(siteOrigin || DEFAULT_WEB_ORIGIN).trim().replace(/\/+$/, '');
  const channelId = normalizeChannelId(channel?.id || (story?.regionHint === 'india' ? 'india' : 'telugu'));
  const seg = channelId === 'india' ? 'in' : 'te';
  const hubUrl = `${cleanOrigin}/${seg}/`;
  const gate = shouldPublishStoryToWeb(story);
  if (!gate.eligible) {
    return { url: hubUrl, hubUrl, isDirectArticle: false, channelId };
  }
  const id = String(story?.id || hashString(story?.link || story?.title || '')).trim();
  const slug = buildWebSlug(story, id);
  return {
    url: `${hubUrl}${slug}/`,
    hubUrl,
    isDirectArticle: true,
    channelId
  };
}

/**
 * Builds safe website links for Facebook First Comment and YouTube Description without adding URLs to IG captions.
 */
export function buildSocialWebLinks({
  story = {},
  channel = null,
  youtubeDescription = '',
  firstComment = '',
  toneMode = '',
  siteOrigin = DEFAULT_WEB_ORIGIN
} = {}) {
  const target = buildWebArticleUrl({ story, channel, siteOrigin });
  const isIndia = target.channelId === 'india';
  const isSensitive = toneMode === 'STRICT_FACTUAL' || String(story?.viralityAngle || '').toUpperCase() === 'STRICT_FACTUAL';
  const cleanComment = String(firstComment || '').trim();

  let fbLinkLine = '';
  if (isSensitive) {
    if (target.isDirectArticle) {
      fbLinkLine = isIndia ? `Verified report: ${target.url}` : `పూర్తి వివరాలు: ${target.url}`;
    }
  } else {
    fbLinkLine = isIndia
      ? (target.isDirectArticle ? `Read full report: ${target.url}` : `More verified updates: ${target.url}`)
      : (target.isDirectArticle ? `పూర్తి వార్త చదవండి: ${target.url}` : `మరిన్ని వార్తలు: ${target.url}`);
  }

  const fbFirstComment = [cleanComment, fbLinkLine].filter(Boolean).join('\n\n').trim();
  const ytBase = String(youtubeDescription || '').trim();
  let nextYoutubeDescription = ytBase;
  if (ytBase && !ytBase.includes(target.url)) {
    const ytLine = isSensitive
      ? (target.isDirectArticle ? (isIndia ? `Verified report: ${target.url}` : `పూర్తి వివరాలు: ${target.url}`) : '')
      : (isIndia
        ? (target.isDirectArticle ? `Read full report: ${target.url}` : `More India news: ${target.url}`)
        : (target.isDirectArticle ? `పూర్తి కథనం చదవండి: ${target.url}` : `మరిన్ని తెలుగు వార్తలు: ${target.url}`));
    if (ytLine) {
      nextYoutubeDescription = `${ytBase}\n\n${ytLine}`.slice(0, 4800).trim();
    }
  }

  return {
    articleUrl: target.url,
    isDirectArticle: target.isDirectArticle,
    igFirstComment: cleanComment,
    fbFirstComment,
    youtubeDescription: nextYoutubeDescription
  };
}

/**
 * Parses full article paragraphs, bullet highlights, and FAQ pairs for structured HTML + JSON-LD.
 */
export function parseWebBodyContent(story = {}, cardData = null) {
  const seen = new Set();
  const paragraphs = [];
  const highlights = [];
  const faqs = [];

  const pushPara = raw => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 24) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    paragraphs.push(clean);
  };

  if (Array.isArray(story?.rssParagraphs) && story.rssParagraphs.length) {
    for (const p of story.rssParagraphs) pushPara(p);
  } else if (story?.snippet) {
    for (const p of String(story.snippet).split(/\n+/)) pushPara(p);
  }

  if (cardData && paragraphs.length === 0) {
    if (cardData.summary) pushPara(cardData.summary);
    for (const slide of cardData.slides || []) {
      if (slide?.body) pushPara(slide.body);
    }
  }

  const extraLines = String(story?.webHighlights || '')
    .split(/\r?\n+/)
    .map(l => l.trim())
    .filter(Boolean);

  let pendingQuestion = '';
  for (const line of extraLines) {
    const qMatch = line.match(/^(?:Q\d*|ప్రశ్న)\s*[:：\-]\s*(.+)$/i);
    if (qMatch) {
      pendingQuestion = qMatch[1].trim();
      continue;
    }
    const aMatch = line.match(/^(?:A\d*|జవాబు)\s*[:：\-]\s*(.+)$/i);
    if (aMatch && pendingQuestion) {
      faqs.push({ q: pendingQuestion, a: aMatch[1].trim() });
      pendingQuestion = '';
      continue;
    }
    const bulletMatch = line.match(/^(?:[-•*✅📌🔹▸]|\d{1,2}[.)])\s+(.+)$/);
    if (bulletMatch) {
      const point = bulletMatch[1].trim();
      if (point.length >= 12) highlights.push(point);
      pendingQuestion = '';
      continue;
    }
    pendingQuestion = '';
    pushPara(line);
  }

  return { paragraphs, highlights, faqs };
}

/**
 * Enforces AdSense originality & thin-content protections before saving any story for web.
 */
export function shouldPublishStoryToWeb(story = {}) {
  if (!story || typeof story !== 'object') {
    return { eligible: false, reason: 'Missing story payload' };
  }
  if (story.sourceType !== 'sheet_curator') {
    return { eligible: false, reason: 'Only curated Sheet stories qualify for AdSense website pages' };
  }
  const webStatus = String(story.webStatus || '').trim().toUpperCase();
  if (/^(?:SKIP|OFF|NO|NONE|N\/A|DRAFT|DISABLED|FALSE)$/.test(webStatus)) {
    return { eligible: false, reason: `Explicitly excluded via web_status=${webStatus}` };
  }
  const combinedLen = [
    ...(Array.isArray(story.rssParagraphs) ? story.rssParagraphs : []),
    story.snippet || '',
    story.webHighlights || ''
  ].join(' ').replace(/\s+/g, ' ').trim().length;
  if (combinedLen < MIN_WEB_ARTICLE_CHARS) {
    return {
      eligible: false,
      reason: `Article text too short for AdSense web page (${combinedLen} < ${MIN_WEB_ARTICLE_CHARS} chars)`
    };
  }
  return { eligible: true, reason: 'Eligible curated story' };
}

/**
 * Builds a complete self-contained article JSON record for rolling daily storage.
 */
export function buildWebArticleRecord({
  story,
  cardData = null,
  polished = null,
  pubRes = null,
  channel = null,
  mode = 'carousel',
  nowMs = Date.now()
} = {}) {
  const gate = shouldPublishStoryToWeb(story);
  if (!gate.eligible) {
    return { eligible: false, reason: gate.reason, record: null };
  }

  const channelId = normalizeChannelId(channel?.id || (story?.regionHint === 'india' ? 'india' : 'telugu'));
  const lang = channelId === 'india' ? 'en' : 'te';
  const id = String(story.id || hashString(story.link || story.title)).trim();
  const slug = buildWebSlug(story, id);

  const rawPubMs = story.publishedAt ? Date.parse(story.publishedAt) : NaN;
  const useStoryTs = Number.isFinite(rawPubMs)
    && rawPubMs <= nowMs + 15 * 60 * 1000
    && (nowMs - rawPubMs) <= 30 * DAY_MS;
  const effectiveMs = useStoryTs ? rawPubMs : nowMs;
  const publishedAt = new Date(effectiveMs).toISOString();
  const istDate = formatIstDateString(effectiveMs);

  const youtubeId = normalizeYoutubeId(pubRes?.youtubeId || pubRes?.youtubeUrl || '');
  const instagramUrl = String(pubRes?.instagramPermalink || '').trim();
  const fbRaw = String(pubRes?.facebookPermalink || '').trim();
  const facebookUrl = fbRaw
    ? (fbRaw.startsWith('http') ? fbRaw : `https://www.facebook.com${fbRaw}`)
    : ((pubRes?.facebookPostId || pubRes?.facebookId)
      ? `https://www.facebook.com/${encodeURIComponent(String(pubRes.facebookPostId || pubRes.facebookId))}`
      : '');

  const localPoster = String(pubRes?.webPosterPath || '').trim();
  const primaryImg = optimizeWebImageUrl(
    localPoster,
    youtubeId,
    polished?.media?.resolvedImageUrl || '',
    story.imageUrl || '',
    cardData?.imageUrl || ''
  );
  const { paragraphs, highlights, faqs } = parseWebBodyContent(story, cardData);
  const headline = String(cardData?.headline || story.title || '').trim();
  const seoTitle = String(story.seoTitle || story.ytTitle || headline).replace(/\s*#shorts\b/gi, '').trim().slice(0, 100) || headline;
  const fallbackMeta = String(paragraphs[0] || cardData?.summary || headline).replace(/\s+/g, ' ').trim().slice(0, 160);
  const metaDescription = String(story.metaDescription || '').trim() || fallbackMeta;

  const toneMode = String(polished?.toneMode || (story.viralityAngle === 'STRICT_FACTUAL' ? 'STRICT_FACTUAL' : '')).trim();
  const viralityAngle = String(story.viralityAngle || toneMode || '').trim().toUpperCase();
  const isSensitive = toneMode === 'STRICT_FACTUAL' || viralityAngle === 'STRICT_FACTUAL';

  const sig = polished?.locationSignals || null;
  const beat = String(story.beat || sig?.beatEn || cardData?.category || (channelId === 'india' ? 'India News' : 'Telugu News')).trim();
  const kicker = String(story.category || cardData?.kickerTitle || '').trim();
  const city = String(sig?.city || '').trim();
  const state = String(sig?.state || '').trim();
  const locationDisplay = String(sig?.locationDisplay || story.sheetLocation || (channelId === 'india' ? 'India' : 'Telangana & AP')).trim();

  const keywords = Array.isArray(story.customKeywords) ? story.customKeywords.slice(0, 12) : [];
  const tags = Array.isArray(story.customHashtags) ? story.customHashtags.slice(0, 8) : [];

  return {
    eligible: true,
    reason: gate.reason,
    record: {
      id,
      slug,
      channelId,
      lang,
      mode: mode === 'video' ? 'video' : 'carousel',
      istDate,
      publishedAt,
      updatedAt: new Date(nowMs).toISOString(),
      headline,
      seoTitle,
      metaDescription,
      kicker,
      beat,
      locationDisplay,
      city,
      state,
      paragraphs,
      highlights,
      faqs,
      imageUrl: primaryImg.url,
      isDriveHosted: primaryImg.isDriveHosted,
      imageCredit: String(cardData?.imageCredit || '').trim(),
      youtubeId,
      instagramUrl,
      facebookUrl,
      publisher: String(story.publisher || (channelId === 'india' ? 'EnrootOne India Desk' : 'EnrootOne Telugu Desk')).trim(),
      sourceUrl: /^https?:\/\//i.test(String(story.link || '')) ? String(story.link).trim() : '',
      viralityAngle,
      isSensitive,
      adSenseAllowed: !isSensitive,
      keepForever: viralityAngle === 'SAVABLE_GUIDE',
      keywords,
      tags
    }
  };
}

/**
 * Appends or updates an article record inside its IST daily shard (`data/web/YYYY-MM-DD.<channel>.json`).
 */
export async function appendStoryToWebArchive({ repoRoot, record }) {
  if (!record || !record.istDate || !record.channelId) {
    throw new Error('appendStoryToWebArchive requires valid record.istDate and record.channelId');
  }
  const webDir = path.join(repoRoot, WEB_REL_DIR);
  await fs.mkdir(webDir, { recursive: true });
  const fileName = `${record.istDate}.${record.channelId}.json`;
  const filePath = path.join(webDir, fileName);

  let shard = { schemaVersion: 1, date: record.istDate, channelId: record.channelId, articles: [] };
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.articles)) {
      shard = { ...shard, ...parsed };
    }
  } catch (_) {}

  const idx = shard.articles.findIndex(a => a?.id === record.id || a?.slug === record.slug);
  if (idx >= 0) {
    const prev = shard.articles[idx];
    shard.articles[idx] = {
      ...prev,
      ...record,
      youtubeId: record.youtubeId || prev.youtubeId || '',
      instagramUrl: record.instagramUrl || prev.instagramUrl || '',
      facebookUrl: record.facebookUrl || prev.facebookUrl || '',
      imageUrl: record.imageUrl || prev.imageUrl || ''
    };
  } else {
    shard.articles.unshift(record);
  }

  shard.articles.sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0));
  await fs.writeFile(filePath, `${JSON.stringify(shard, null, 2)}\n`, 'utf8');
  return { filePath, fileName, count: shard.articles.length };
}

/**
 * Saves an article's fallback binary image (data URI or local buffer) to `data/web/media/<id>.<ext>`.
 */
export async function saveWebArticlePosterFile({ repoRoot, storyId, imageBuffer = null, dataUrl = '', ext = 'jpg' } = {}) {
  const safeId = String(storyId || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!repoRoot || !safeId) return '';
  let buf = Buffer.isBuffer(imageBuffer) ? imageBuffer : null;
  let finalExt = ext;
  if ((!buf || !buf.length) && /^data:image\/(jpe?g|png|webp);base64,/i.test(String(dataUrl || ''))) {
    const m = String(dataUrl).match(/^data:image\/(jpe?g|png|webp);base64,(.+)$/i);
    if (m) {
      finalExt = m[1].toLowerCase() === 'png' ? 'png' : (m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg');
      buf = Buffer.from(m[2], 'base64');
    }
  }
  if (!buf || buf.length < 4096) return '';
  const relPath = `data/web/media/${safeId}.${finalExt}`;
  const absPath = path.join(repoRoot, 'data', 'web', 'media', `${safeId}.${finalExt}`);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, buf);
  return relPath;
}

/**
 * Convenience pipeline helper called after social publishing completes.
 */
export async function publishStoryToWebArchive({
  repoRoot,
  story,
  cardData = null,
  polished = null,
  pubRes = null,
  channel = null,
  mode = 'carousel',
  nowMs = Date.now()
} = {}) {
  const built = buildWebArticleRecord({ story, cardData, polished, pubRes, channel, mode, nowMs });
  if (!built.eligible || !built.record) {
    return { written: false, reason: built.reason, filePath: '', record: null };
  }
  const saved = await appendStoryToWebArchive({ repoRoot, record: built.record });
  return { written: true, reason: built.reason, filePath: saved.filePath, fileName: saved.fileName, record: built.record };
}

/**
 * Deletes expired daily shards older than `maxAgeDays` (default 365 days) while preserving SAVABLE_GUIDE items.
 */
export async function pruneExpiredWebShards({
  repoRoot,
  maxAgeDays = DEFAULT_WEB_RETENTION_DAYS,
  keepGuides = true,
  nowMs = Date.now()
} = {}) {
  const webDir = path.join(repoRoot, WEB_REL_DIR);
  const cutoffDateStr = formatIstDateString(nowMs - Math.max(1, Number(maxAgeDays) || DEFAULT_WEB_RETENTION_DAYS) * DAY_MS);
  const removedFiles = [];
  let preservedGuides = 0;

  let entries = [];
  try {
    entries = await fs.readdir(webDir, { withFileTypes: true });
  } catch (_) {
    return { cutoffDateStr, removedFiles, preservedGuides };
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = entry.name.match(WEB_SHARD_RE);
    if (!match) continue;
    const [, dateStr, channelId] = match;
    if (dateStr >= cutoffDateStr) continue;

    const shardPath = path.join(webDir, entry.name);
    if (keepGuides) {
      try {
        const parsed = JSON.parse(await fs.readFile(shardPath, 'utf8'));
        const guides = (parsed?.articles || []).filter(a => a?.keepForever === true || String(a?.viralityAngle || '').toUpperCase() === 'SAVABLE_GUIDE');
        if (guides.length) {
          const evPath = path.join(webDir, `evergreen.${channelId}.json`);
          let ev = { schemaVersion: 1, date: 'evergreen', channelId, articles: [] };
          try {
            const evParsed = JSON.parse(await fs.readFile(evPath, 'utf8'));
            if (Array.isArray(evParsed?.articles)) ev = { ...ev, ...evParsed };
          } catch (_) {}
          for (const g of guides) {
            if (!ev.articles.some(x => x?.id === g.id || x?.slug === g.slug)) {
              ev.articles.push({ ...g, keepForever: true });
              preservedGuides += 1;
            }
          }
          ev.articles.sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0));
          await fs.writeFile(evPath, `${JSON.stringify(ev, null, 2)}\n`, 'utf8');
        }
      } catch (_) {}
    }

    await fs.unlink(shardPath);
    removedFiles.push(entry.name);
  }

  // Prune orphaned local poster images in data/web/media/ no longer referenced by any remaining shard
  if (removedFiles.length) {
    const { articles: remaining } = await loadAllWebArticles({ repoRoot });
    const referencedMedia = new Set(remaining.map(a => String(a?.imageUrl || '').replace(/\\/g, '/')));
    const mediaDir = path.join(webDir, 'media');
    try {
      const mediaEntries = await fs.readdir(mediaDir, { withFileTypes: true });
      for (const mEntry of mediaEntries) {
        if (!mEntry.isFile()) continue;
        const rel = `data/web/media/${mEntry.name}`;
        if (!referencedMedia.has(rel)) {
          await fs.unlink(path.join(mediaDir, mEntry.name)).catch(() => {});
        }
      }
    } catch (_) {}
  }

  return { cutoffDateStr, removedFiles, preservedGuides };
}

/**
 * Loads all active daily & evergreen website shards sorted newest-first without duplicates.
 */
export async function loadAllWebArticles({ repoRoot } = {}) {
  const webDir = path.join(repoRoot, WEB_REL_DIR);
  const byId = new Map();
  let shardCount = 0;

  let entries = [];
  try {
    entries = await fs.readdir(webDir, { withFileTypes: true });
  } catch (_) {
    return { articles: [], shardCount: 0 };
  }

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(await fs.readFile(path.join(webDir, entry.name), 'utf8'));
      const list = Array.isArray(parsed?.articles) ? parsed.articles : [];
      shardCount += 1;
      for (const item of list) {
        if (!item?.id || !item?.slug || !item?.headline) continue;
        const existing = byId.get(item.id);
        const itemTs = Date.parse(item.updatedAt || item.publishedAt || '') || 0;
        const prevTs = existing ? (Date.parse(existing.updatedAt || existing.publishedAt || '') || 0) : -1;
        if (!existing || itemTs >= prevTs) {
          byId.set(item.id, item);
        }
      }
    } catch (_) {}
  }

  const articles = [...byId.values()].sort(
    (a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0)
  );
  return { articles, shardCount };
}

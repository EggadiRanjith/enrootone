import fs from 'node:fs/promises';
import path from 'node:path';

export const FEEDS = [
  { id: 'abp-ts', regionHint: 'telangana', publisher: 'ABP Desam', rssUrl: 'https://telugu.abplive.com/news/telangana/feed' },
  { id: '10tv-ts', regionHint: 'telangana', publisher: '10TV Telugu', rssUrl: 'https://10tv.in/telangana/feed' },
  { id: 'ntnews-ts', regionHint: 'telangana', publisher: 'Namasthe Telangana', rssUrl: 'https://www.ntnews.com/feed' },
  { id: 'abp-ap', regionHint: 'andhra-pradesh', publisher: 'ABP Desam', rssUrl: 'https://telugu.abplive.com/news/andhra-pradesh/feed' },
  { id: '10tv-ap', regionHint: 'andhra-pradesh', publisher: '10TV Telugu', rssUrl: 'https://10tv.in/andhra-pradesh/feed' },
  { id: 'telangana-official', regionHint: 'telangana', publisher: 'Government of Telangana', sourceType: 'official_government_release', rssUrl: 'https://www.telangana.gov.in/category/press-releases/feed/' }
];

const BAD_IMAGE_RE = /(?:favicon|logo|avatar|icon|placeholder|sprite|pixel|1x1|default[-_]?thumb|default[-_]?image|no[-_]?image|blank\.|social[-_]?card|share[-_]?img|promo|banner|newsletter|watermark|fallback|\.(?:svg|gif)(?:\?|$))/i;
const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/xml, text/xml, */*'
};

export function canonicalizeStoryUrl(rawUrl) {
  const trimmed = String(rawUrl || '').split('#')[0].trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    for (const k of [...u.searchParams.keys()]) {
      if (/^(?:utm_|fbclid|gclid|igshid|mc_cid|mc_eid|ref|ref_src)/i.test(k)) {
        u.searchParams.delete(k);
      }
    }
    return u.toString();
  } catch (_) {
    return trimmed;
  }
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `s_${(h >>> 0).toString(16)}`;
}

export function isValidArticleImage(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  return /^https?:\/\//i.test(clean) && !BAD_IMAGE_RE.test(clean) && !/news\.google\.com/i.test(clean);
}

export function decodeHtmlEntities(str) {
  const named = {
    '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'",
    '&nbsp;': ' ', '&ndash;': '–', '&mdash;': '—', '&rsquo;': '’',
    '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”', '&hellip;': '…',
    '&zwnj;': '\u200c', '&zwj;': '\u200d', '&amp;': '&'
  };
  let out = String(str || '');
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out
      .replace(/&#(\d+);/g, (_, d) => {
        const code = Number(d);
        return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const code = parseInt(hex, 16);
        return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
      .replace(/&(?:lt|gt|quot|#39|apos|nbsp|ndash|mdash|rsquo|lsquo|ldquo|rdquo|hellip|zwnj|zwj|amp);/gi, m => named[m.toLowerCase()] ?? m);
    if (out === prev) break;
  }
  return out;
}

export function extractHtmlTextAndMedia(rawMarkup) {
  if (!rawMarkup) return { text: '', imgs: [], paragraphs: [] };
  const unwrapped = decodeHtmlEntities(String(rawMarkup).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1'));

  const imgs = [];
  for (const m of unwrapped.matchAll(/<img[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi)) {
    const candidate = m[1].trim();
    if (isValidArticleImage(candidate) && !imgs.includes(candidate)) imgs.push(candidate);
  }

  const pMatches = [...unwrapped.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)].map(m => m[1]);
  const cleanLine = frag => decodeHtmlEntities(frag)
    .replace(/<\/?[a-z!][^>]*>/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawParas = pMatches.length
    ? pMatches.map(cleanLine)
    : cleanLine(unwrapped).split(/\n+/).map(s => s.trim());

  const paragraphs = rawParas
    .filter(t => t.length >= 35 && !/^the post\b/i.test(t) && !/appeared first on/i.test(t) && !/subscribe|follow us|also read|ఇది కూడా చదవండి/i.test(t))
    .slice(0, 10);

  const rawText = cleanLine(unwrapped).split('The post ')[0].trim();
  return { text: rawText, imgs, paragraphs };
}

export function parseFeedTimestamp(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  let candidate = val;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(val)) {
    candidate = val.replace(' ', 'T') + 'Z';
  }
  const ms = Date.parse(candidate);
  if (!Number.isFinite(ms)) return '';
  if (ms > Date.now() + 24 * 3600 * 1000) return '';
  return new Date(ms).toISOString();
}

export function comparePublishedDesc(a, b) {
  const ta = a?.publishedAt ? Date.parse(a.publishedAt) : NaN;
  const tb = b?.publishedAt ? Date.parse(b.publishedAt) : NaN;
  const va = Number.isFinite(ta);
  const vb = Number.isFinite(tb);
  if (va && vb) return tb - ta;
  if (vb) return 1;
  if (va) return -1;
  return 0;
}

function extractTagValue(block, tagNames) {
  for (const name of tagNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const m = block.match(re);
    if (m && m[1]) {
      return m[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1').trim();
    }
  }
  return '';
}

export function parseRssXmlString(xmlText, feedMeta) {
  const out = [];
  const itemBlocks = [...String(xmlText || '').matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 12);
  for (const match of itemBlocks) {
    const block = match[1];
    const title = decodeHtmlEntities(extractTagValue(block, ['title'])).replace(/\s+/g, ' ').trim();
    const linkRaw = decodeHtmlEntities(extractTagValue(block, ['link'])).replace(/\s+/g, '').trim();
    const link = canonicalizeStoryUrl(linkRaw);
    if (!title || !link) continue;

    const pubDate = extractTagValue(block, ['pubDate', 'dc:date', 'published']);
    const sourceRaw = extractTagValue(block, ['source']);
    const publisher = feedMeta.publisher || decodeHtmlEntities(sourceRaw).trim();

    const encoded = extractTagValue(block, ['content:encoded']);
    const desc = extractTagValue(block, ['description']);
    const preview = extractHtmlTextAndMedia(encoded || desc);
    const descFallback = encoded ? extractHtmlTextAndMedia(desc) : preview;

    const mediaUrls = [];
    for (const m of block.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b[^>]+url=["']([^"']+)["']/gi)) {
      if (isValidArticleImage(m[1])) mediaUrls.push(m[1]);
    }
    const allImages = [...mediaUrls, ...preview.imgs, ...descFallback.imgs].filter(isValidArticleImage);
    const pickedImage = allImages[0] || '';
    const secondaryImage = allImages.find(u => u !== pickedImage) || '';

    const paras = preview.paragraphs.length ? preview.paragraphs : descFallback.paragraphs;
    const fullText = preview.text.length >= descFallback.text.length ? preview.text : descFallback.text;

    out.push({
      id: hashString(link),
      title,
      link,
      publisher,
      publishedAt: parseFeedTimestamp(pubDate),
      snippet: fullText.slice(0, 1800),
      rssParagraphs: paras,
      imageUrl: pickedImage,
      secondaryImageUrl: secondaryImage,
      regionHint: feedMeta.regionHint,
      sourceType: feedMeta.sourceType || 'news_rss'
    });
  }
  return out;
}

function tokenSet(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2)
  );
}

export function isSimilarTitle(a, b) {
  const sa = tokenSet(a);
  const sb = tokenSet(b);
  if (sa.size < 3 || sb.size < 3) return false;
  let common = 0;
  for (const w of sa) if (sb.has(w)) common += 1;
  return common >= 3 && (common / Math.min(sa.size, sb.size) >= 0.78);
}

const ARTICLE_BOILERPLATE_RE = /(?:cookie|subscribe|subscription|sign up|sign in|log in|newsletter|copyright|all rights reserved|terms of use|privacy policy|read more|also read|related articles?|trending stories|advertisement|sponsored|follow us on|download the app|enable javascript|javascript is required|browser extension|blocking the video|video player|disable it on this site|watch this content|ad ?blocker|ఇది కూడా చదవండి|appeared first on)/i;

export function extractArticleFromHtml(htmlText) {
  const raw = String(htmlText || '');
  if (!raw) return { paragraphs: [], ogImage: '' };

  const ogMatch = raw.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
    || raw.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
  const ogImage = ogMatch && isValidArticleImage(ogMatch[1]) ? decodeHtmlEntities(ogMatch[1].trim()) : '';

  const strippedChrome = raw
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, ' ');
  const articleMatch = strippedChrome.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
    || strippedChrome.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = articleMatch ? articleMatch[1] : strippedChrome;

  const pMatches = [...scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => m[1]);
  const paragraphs = [];
  for (const frag of pMatches) {
    const clean = decodeHtmlEntities(frag)
      .replace(/<\/?[a-z!][^>]*>/gi, ' ')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length < 45) continue;
    if (ARTICLE_BOILERPLATE_RE.test(clean)) continue;
    if (!paragraphs.includes(clean)) paragraphs.push(clean);
    if (paragraphs.length >= 12) break;
  }
  return { paragraphs, ogImage };
}

export async function enrichStoryFromArticlePage(story) {
  const existingChars = (story.rssParagraphs || []).join(' ').length;
  if (existingChars >= 700 && (story.rssParagraphs || []).length >= 3 && isValidArticleImage(story.imageUrl)) {
    return story;
  }
  if (!story?.link || !/^https?:\/\//i.test(story.link)) return story;

  try {
    const res = await fetch(story.link, {
      headers: {
        ...FETCH_HEADERS,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return story;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('html')) return story;
    const html = await res.text();
    const { paragraphs, ogImage } = extractArticleFromHtml(html);

    const mergedParas = [...(story.rssParagraphs || [])];
    for (const p of paragraphs) {
      if (!mergedParas.some(m => m === p || (m.length > 30 && (m.includes(p) || p.includes(m))))) {
        mergedParas.push(p);
      }
      if (mergedParas.length >= 12) break;
    }

    const enrichedSnippet = mergedParas.join(' ').slice(0, 2400) || story.snippet;
    const pickedImg = isValidArticleImage(story.imageUrl) ? story.imageUrl : ogImage;
    const secondaryImg = story.secondaryImageUrl
      || (ogImage && ogImage !== pickedImg ? ogImage : '');

    return {
      ...story,
      rssParagraphs: mergedParas,
      snippet: enrichedSnippet,
      imageUrl: pickedImg || '',
      secondaryImageUrl: secondaryImg || ''
    };
  } catch (_) {
    return story;
  }
}

export function getImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  // PNG IHDR width/height at bytes 16..23
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG SOF0/SOF1/SOF2 markers
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (len < 2) break;
      i += 2 + len;
    }
  }
  // WebP VP8X / VP8
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    const chunk = buf.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8X' && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h };
    }
  }
  return null;
}

async function fetchImageAsDataUrl(url) {
  if (!url) return '';
  const candidates = [
    url,
    `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1200&output=jpg`
  ];
  for (const target of candidates) {
    try {
      const res = await fetch(target, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(12000) });
      if (!res.ok) continue;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.startsWith('image/')) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 12000) continue; // ignore stubs / tiny thumbnails
      const dims = getImageDimensions(buf);
      if (dims) {
        if (dims.width < 400 || dims.height < 220) continue;
        const ratio = dims.width / Math.max(1, dims.height);
        if (ratio > 2.5 || ratio < 0.48) continue;
      }
      return `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`;
    } catch (_) {}
  }
  return '';
}

export async function resolveStoryMediaNode(story) {
  if (isValidArticleImage(story.imageUrl)) {
    const dataUrl = await fetchImageAsDataUrl(story.imageUrl);
    if (dataUrl) {
      let secondaryDataUrl = '';
      if (isValidArticleImage(story.secondaryImageUrl) && story.secondaryImageUrl !== story.imageUrl) {
        secondaryDataUrl = await fetchImageAsDataUrl(story.secondaryImageUrl);
      }
      return {
        imageUrl: dataUrl,
        secondaryImageUrl: secondaryDataUrl,
        sourceKind: 'news_image',
        credit: `News photo (${story.publisher || 'Publisher'})`
      };
    }
  }
  return {
    imageUrl: '',
    secondaryImageUrl: '',
    sourceKind: 'backdrop_only',
    credit: 'Editorial colored backdrop'
  };
}

export async function loadState(statePath, retentionHours = 48) {
  try {
    const raw = await fs.readFile(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    const cutoff = Date.now() - retentionHours * 3600 * 1000;
    const publishedCutoff = Date.now() - Math.max(retentionHours, 72) * 3600 * 1000;
    const keptSeen = {};
    for (const [k, ts] of Object.entries(parsed.seen || {})) {
      if ((ts || 0) >= cutoff && Object.keys(keptSeen).length < 300) keptSeen[k] = ts;
    }
    const keptPublished = Array.isArray(parsed.published)
      ? parsed.published.filter(p => (p.at || 0) >= publishedCutoff).slice(0, 120)
      : [];
    const keptFailed = Array.isArray(parsed.failed)
      ? parsed.failed.filter(f => (f.at || 0) >= cutoff).slice(0, 60)
      : [];
    const keptBlocked = Array.isArray(parsed.blocked)
      ? parsed.blocked.filter(b => (b.at || 0) >= cutoff).slice(0, 60)
      : [];
    return { seen: keptSeen, published: keptPublished, failed: keptFailed, blocked: keptBlocked };
  } catch (_) {
    return { seen: {}, published: [], failed: [], blocked: [] };
  }
}

export async function saveState(statePath, state) {
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  await fs.writeFile(statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

const PROMO_JUNK_RE = /\b(?:horoscope|rashiphalalu|rasi phalalu|bigg boss|amazon deal|flipkart deal|sponsored|advertorial|promo code|zodiac)\b|రాశి\s*ఫలాలు|బిగ్\s*బాస్/i;

export function filterFreshCandidates(rawItems, {
  seen = {},
  recentPublished = [],
  pendingItems = [],
  skipIds = new Set(),
  maxAgeHours = 36
} = {}) {
  const sorted = [...rawItems].sort(comparePublishedDesc);
  const priorTitles = [
    ...recentPublished.map(p => p?.title),
    ...pendingItems.map(p => p?.story?.title || p?.cardData?.headline)
  ].filter(Boolean);
  const ageCutoff = maxAgeHours > 0 ? (Date.now() - maxAgeHours * 3600 * 1000) : 0;

    const seenPublishers = new Map();
    const unique = [];
    for (const item of sorted) {
      if (seen[item.id] || skipIds.has(item.id)) continue;
      if (PROMO_JUNK_RE.test(item.title || '')) continue;
      if (ageCutoff && item.publishedAt) {
        const pubMs = Date.parse(item.publishedAt);
        if (Number.isFinite(pubMs) && pubMs < ageCutoff) continue;
      }
      if (priorTitles.some(t => isSimilarTitle(t, item.title))) continue;

      const dup = unique.find(u => isSimilarTitle(u.title, item.title));
      if (dup) {
        const pubSet = seenPublishers.get(dup.id);
        if (pubSet && item.publisher && !pubSet.has(item.publisher)) {
          pubSet.add(item.publisher);
          dup.sourceCount = pubSet.size;
        }
        for (const p of item.rssParagraphs || []) {
          if (!dup.rssParagraphs.includes(p) && dup.rssParagraphs.length < 10) dup.rssParagraphs.push(p);
        }
        if (!dup.secondaryImageUrl && item.imageUrl && item.imageUrl !== dup.imageUrl) {
          dup.secondaryImageUrl = item.imageUrl;
        }
        if (!isValidArticleImage(dup.imageUrl) && isValidArticleImage(item.imageUrl)) {
          dup.imageUrl = item.imageUrl;
        }
        continue;
      }
      const primary = { ...item, sourceCount: item.sourceCount || 1 };
      seenPublishers.set(primary.id, new Set(primary.publisher ? [primary.publisher] : []));
      unique.push(primary);
    }
    return unique;
}

export async function loadChannelRegistry(repoRoot) {
  const regPath = path.join(repoRoot, 'config', 'channels', 'registry.json');
  const raw = await fs.readFile(regPath, 'utf8');
  return JSON.parse(raw);
}

export async function loadChannelConfig(repoRoot, channelId = 'ts-ap') {
  const safeId = String(channelId || 'ts-ap').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').replace(/\.{2,}/g, '');
  const primary = path.join(repoRoot, 'config', 'channels', `${safeId}.json`);
  try {
    return JSON.parse(await fs.readFile(primary, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const nichePath = path.join(repoRoot, 'config', 'channels', 'niches', `${safeId}.json`);
    return JSON.parse(await fs.readFile(nichePath, 'utf8'));
  }
}

const TSAP_RELEVANCE_RE = /\b(?:telangana|hyderabad|warangal|karimnagar|nizamabad|khammam|nalgonda|mahabubnagar|adilabad|secunderabad|siddipet|kaleshwaram|andhra|amaravati|vijayawada|visakhapatnam|vizag|tirupati|kurnool|guntur|rajahmundry|kakinada|nellore|polavaram|revanth|chandrababu|lokesh|kcr|ktr|jagan|pawan|tsrtc|apsrtc|tspdcl|hmws|ghmc|ttd)\b|[\u0C00-\u0C7F]/i;

export function isTsApRelevantStory(story) {
  return TSAP_RELEVANCE_RE.test(`${story?.title || ''} ${story?.snippet || ''} ${(story?.rssParagraphs || []).slice(0, 2).join(' ')}`);
}

export async function collectUnseenStories(opts = {}) {
  const includeEnglish = opts.includeEnglish ?? true;
  const sourceFeeds = Array.isArray(opts.feeds) && opts.feeds.length ? opts.feeds : FEEDS;
  const activeFeeds = sourceFeeds.filter(f => !f.optionalEnglish || includeEnglish);
  const warnings = [];
  const rawItems = [];

  await Promise.all(activeFeeds.map(async feed => {
    try {
      const res = await fetch(feed.rssUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(14000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      const parsed = parseRssXmlString(xml, feed);
      const filtered = parsed.filter(item => {
        if (!includeEnglish && !/[\u0C00-\u0C7F]/.test(`${item.title} ${item.snippet}`)) return false;
        return !feed.optionalEnglish || isTsApRelevantStory(item);
      });
      rawItems.push(...filtered);
    } catch (err) {
      warnings.push(`${feed.id}: ${err.message}`);
    }
  }));

  return {
    stories: filterFreshCandidates(rawItems, opts),
    warnings,
    feedCount: activeFeeds.length
  };
}

export function scoreStoryImportance(story, nowMs = Date.now()) {
  let score = 0;
  // Multi-outlet coverage is the strongest breaking/trending signal
  score += Math.min(Math.max(0, (story.sourceCount || 1) - 1), 3) * 35;
  // Real verified photo drives far stronger IG/FB engagement than text-only cover
  if (isValidArticleImage(story.imageUrl)) score += 25;
  // Richer story depth keeps reading slides informative
  score += Math.min(story.rssParagraphs?.length || 0, 4) * 5;
  if (story.sourceType === 'official_government_release') score += 8;
  // Boost public-utility & high-share stories (schemes, jobs, transport, alerts, metrics)
  const reachText = `${story.title || ''} ${story.snippet || ''}`;
  if (/\b(?:jobs?|recruitment|scheme|mahalakshmi|metro|rtc|crore|percent|%|alert|rain|cyclone|cricket|ipl|srh)\b|ఉద్యోగాలు|పథక|మహాలక్ష్మి|మెట్రో|ఆర్టీసీ|కోట్లు|వర్ష|తుఫాను|క్రికెట్/i.test(reachText)) {
    score += 8;
  }
  // Smooth recency boost (0..24 points across first 16 hours)
  if (story.publishedAt) {
    const pubMs = Date.parse(story.publishedAt);
    if (Number.isFinite(pubMs)) {
      const hoursOld = Math.max(0, (nowMs - pubMs) / 3600000);
      score += Math.max(0, 24 - hoursOld * 1.5);
    }
  }
  return Math.round(score * 100) / 100;
}

export function rankStoriesByImportance(stories, nowMs = Date.now()) {
  return [...stories]
    .map(s => ({ story: s, score: scoreStoryImportance(s, nowMs) }))
    .sort((a, b) => (b.score - a.score) || comparePublishedDesc(a.story, b.story))
    .map(entry => ({ ...entry.story, importanceScore: entry.score }));
}

export function pickBalancedBatch(stories, maxPosts = 1, state = {}) {
  const ts = [];
  const ap = [];
  for (const s of stories) {
    if (s.regionHint === 'andhra-pradesh') ap.push(s);
    else ts.push(s);
  }

  const lastRegion = state?.published?.[0]?.regionHint || '';
  let turn = lastRegion === 'telangana' ? 'andhra-pradesh' : 'telangana';
  const picked = [];

  while (picked.length < maxPosts && (ts.length || ap.length)) {
    if (turn === 'andhra-pradesh' && ap.length) {
      picked.push(ap.shift());
    } else if (turn === 'telangana' && ts.length) {
      picked.push(ts.shift());
    } else if (ts.length) {
      picked.push(ts.shift());
    } else if (ap.length) {
      picked.push(ap.shift());
    }
    turn = turn === 'telangana' ? 'andhra-pradesh' : 'telangana';
  }
  return picked;
}

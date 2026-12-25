import fs from 'node:fs/promises';
import path from 'node:path';

const BAD_IMAGE_RE = /(?:favicon|logo|avatar|icon|placeholder|sprite|pixel|1x1|default[-_]?thumb|default[-_]?image|no[-_]?image|blank\.|social[-_]?card|share[-_]?img|promo|banner|newsletter|watermark|fallback|wp-content\/themes|shutterstock|gettyimages|alamy|istockphoto|dreamstime|depositphotos|123rf|vecteezy|\.(?:svg|gif)(?:\?|$))/i;
const IMAGE_OUTPUT_RE = /(?:f_(?:jpg|jpeg|png|webp)|\.(?:jpe?g|png|webp|avif)(?:\?|$))/i;
const EMPTY_VIDEO_MARKER_RE = /^(?:none|no|na|n\/a|null|auto|-+)$/i;
const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/csv, application/json, text/html, */*'
};

export function isVideoAssetUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (/\.(?:mp4|mov|m4v|webm|mkv)(?:\?|$)/i.test(clean)) return true;
  if (/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(clean)) {
    return !IMAGE_OUTPUT_RE.test(clean);
  }
  return false;
}

export function isValidVideoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean || EMPTY_VIDEO_MARKER_RE.test(clean)) return false;
  return /^https?:\/\//i.test(clean);
}

export function extractCloudinaryPosterUrl(videoUrl) {
  const clean = String(videoUrl || '').trim();
  if (!clean || !/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(clean)) return '';
  const withTransform = clean.replace(/(\/video\/upload\/)(?:v\d+\/)?/i, (m, prefix) => `${prefix}so_1,f_jpg,q_auto/`);
  return withTransform.replace(/\.(?:mp4|mov|m4v|webm|mkv)(\?.*)?$/i, '.jpg$1');
}

export function normalizeCloudinaryMp4Url(videoUrl) {
  const clean = String(videoUrl || '').trim();
  if (!clean || !/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(clean)) return clean;
  if (/\/video\/upload\/[^/]*vc_h264/i.test(clean)) return clean;
  const transformed = clean.replace(/(\/video\/upload\/)/i, '$1vc_h264,f_mp4,q_auto/');
  return transformed.replace(/\.(?:mov|m4v|webm|mkv)(\?.*)?$/i, '.mp4$1');
}

export async function downloadIncidentVideo(videoUrl, outDir, opts = {}) {
  if (!isValidVideoUrl(videoUrl)) return null;
  await fs.mkdir(outDir, { recursive: true });
  const destPath = path.join(outDir, 'incident_raw.mp4');
  const maxBytes = Number(opts.maxBytes) || 120 * 1024 * 1024;
  const normalizedUrl = normalizeCloudinaryMp4Url(videoUrl);
  const candidates = [...new Set([normalizedUrl, videoUrl.trim()].filter(Boolean))];

  for (const target of candidates) {
    try {
      const res = await fetch(target, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(45000) });
      if (!res.ok) continue;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (ctype && !ctype.includes('video/') && !ctype.includes('application/octet-stream')) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 25000 || buf.length > maxBytes) continue;
      await fs.writeFile(destPath, buf);
      return { filePath: destPath, urlUsed: target, bytes: buf.length };
    } catch (_) {}
  }
  return null;
}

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
  return /^https?:\/\//i.test(clean) && !BAD_IMAGE_RE.test(clean) && !isVideoAssetUrl(clean) && !/news\.google\.com/i.test(clean);
}

/**
 * Checks whether a channel allows a given post mode ('carousel' or 'video')
 * and, when a story is provided in video mode, whether its sub-type (3.1s static
 * vs Cloudinary incident video) is enabled. Defaults to true when flags are omitted.
 */
export function parseKeywordList(raw) {
  const seen = new Set();
  const out = [];
  for (const part of String(raw || '').split(/[,;|\r\n]+/)) {
    const clean = decodeHtmlEntities(part).replace(/^#+/, '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

export function normalizeFormatTarget(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z_]+/g, '_');
  if (clean === 'CAROUSEL' || clean === 'CAROUSEL_ONLY' || clean === 'IMAGE' || clean === 'IMAGE_ONLY') return 'CAROUSEL_ONLY';
  if (clean === 'REEL' || clean === 'REEL_ONLY' || clean === 'VIDEO' || clean === 'VIDEO_ONLY' || clean === 'SHORT') return 'REEL_ONLY';
  if (clean === 'WEB_ONLY' || clean === 'WEBSITE_ONLY' || clean === 'WEB') return 'WEB_ONLY';
  if (clean === 'SOCIAL_ONLY' || clean === 'SOCIAL') return 'SOCIAL_ONLY';
  if (clean === 'BOTH' || clean === 'ALL') return 'BOTH';
  if (clean === 'HOLD') return 'HOLD';
  if (clean === 'SKIP' || clean === 'NONE' || clean === 'NA') return 'SKIP';
  return 'AUTO';
}

export function parsePriorityRank(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) return 3;
  if (/^(?:1|P1|1[-_ ]?URGENT|URGENT|BREAKING)/.test(clean)) return 1;
  if (/^(?:2|P2|2[-_ ]?HIGH|HIGH)/.test(clean)) return 2;
  if (/^(?:4|P4|4[-_ ]?FILLER|FILLER|LOW)/.test(clean)) return 4;
  return 3;
}

export function resolveStoryTtlHours(story = {}, maxAgeHours = 72) {
  const cap = Number(maxAgeHours) > 0 ? Number(maxAgeHours) : 72;
  if (!story?.hasExplicitTimestamp) return cap;
  const rank = Number(story.priorityRank) || 3;
  if (rank >= 4) return Math.min(cap, 12);
  if (rank === 3) return Math.min(cap, 24);
  return Math.min(cap, 48);
}

export function isPostSubmodeEnabled(channelCfg = {}, postMode = 'carousel', story = null) {
  const carouselOn = channelCfg?.carouselEnabled !== false;
  const staticVideoOn = channelCfg?.staticVideoEnabled !== false;
  const incidentVideoOn = channelCfg?.incidentVideoEnabled !== false;

  if (story) {
    const fmt = normalizeFormatTarget(story.formatTarget);
    if (fmt === 'HOLD' || fmt === 'SKIP' || fmt === 'WEB_ONLY') return false;
    if (postMode === 'carousel' && fmt === 'REEL_ONLY') return false;
    if (postMode === 'video' && fmt === 'CAROUSEL_ONLY') return false;
  }

  if (postMode === 'carousel') return carouselOn;
  if (story) {
    return Boolean(story.videoUrl) ? incidentVideoOn : staticVideoOn;
  }
  return staticVideoOn || incidentVideoOn;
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

export function parseFeedTimestamp(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  let candidate = val;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(val)) {
    candidate = val.replace(' ', 'T') + '+05:30';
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
  if (!raw) return { paragraphs: [], ogImage: '', articleImages: [] };

  const foundImgs = [];
  const pushImg = (u) => {
    const clean = decodeHtmlEntities(String(u || '').trim());
    if (isValidArticleImage(clean) && !foundImgs.includes(clean)) foundImgs.push(clean);
  };

  for (const m of raw.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]+content=["']([^"']+)["']/gi)) {
    pushImg(m[1]);
  }
  for (const m of raw.matchAll(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/gi)) {
    pushImg(m[1]);
  }
  // Extract primary NewsArticle / Article schema image from JSON-LD without touching unrelated sidebar <img> tags
  for (const m of raw.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const ld = JSON.parse(m[1]);
      const items = Array.isArray(ld) ? ld : [ld];
      for (const item of items) {
        const imgs = Array.isArray(item?.image) ? item.image : [item?.image || item?.thumbnailUrl];
        for (const entry of imgs) {
          const u = typeof entry === 'string' ? entry : (entry?.url || '');
          if (u) pushImg(u);
        }
      }
    } catch (_) {}
  }

  const strippedChrome = raw
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, ' ');
  const articleMatch = strippedChrome.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
    || strippedChrome.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = articleMatch ? articleMatch[1] : strippedChrome;

  const ogImage = foundImgs[0] || '';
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
  return { paragraphs, ogImage, articleImages: foundImgs.slice(0, 6) };
}

export async function enrichStoryFromArticlePage(story, opts = {}) {
  const existingChars = (story.rssParagraphs || []).join(' ').length;
  const forceImageScrape = Boolean(opts?.forceImageScrape);
  if (!forceImageScrape && existingChars >= 700 && (story.rssParagraphs || []).length >= 3 && isValidArticleImage(story.imageUrl)) {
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
    const { paragraphs, ogImage, articleImages } = extractArticleFromHtml(html);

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
      || (articleImages.find(u => u !== pickedImg) || '');
    const mergedCandidates = [...new Set([...(story.imageCandidates || []), ...(story.imageUrl ? [story.imageUrl] : []), ...articleImages].filter(isValidArticleImage))];

    return {
      ...story,
      rssParagraphs: mergedParas,
      snippet: enrichedSnippet,
      imageUrl: pickedImg || '',
      secondaryImageUrl: secondaryImg || '',
      articleImages: articleImages || [],
      imageCandidates: mergedCandidates,
      _articleScraped: true
    };
  } catch (_) {
    return { ...story, _articleScraped: true };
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

export function normalizeGoogleDriveImageUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  const fileMatch = clean.match(/^https?:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})(?:[/?#]|$)/i);
  if (fileMatch) return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;
  const openOrUcMatch = clean.match(/^https?:\/\/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([A-Za-z0-9_-]{10,})/i);
  if (openOrUcMatch) return `https://lh3.googleusercontent.com/d/${openOrUcMatch[1]}`;
  return clean;
}

async function fetchImageAsDataUrl(url, opts = {}) {
  const normalizedUrl = normalizeGoogleDriveImageUrl(url);
  if (!normalizedUrl || !isValidArticleImage(normalizedUrl)) return '';
  const minBytes = Number(opts.minBytes) || 18000;
  const minW = Number(opts.minWidth) || 520;
  const minH = Number(opts.minHeight) || 300;
  const minRatio = Number(opts.minRatio) || 0.5;
  const maxRatio = Number(opts.maxRatio) || 2.35;

  const candidates = [
    normalizedUrl,
    `https://wsrv.nl/?url=${encodeURIComponent(normalizedUrl)}&w=1200&output=jpg`
  ];
  for (const target of candidates) {
    try {
      const res = await fetch(target, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(12000) });
      if (!res.ok) continue;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.startsWith('image/') || ctype.includes('svg') || ctype.includes('gif')) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < minBytes) continue; // ignore stubs / blurry tiny thumbnails
      const dims = getImageDimensions(buf);
      if (dims) {
        if (dims.width < minW || dims.height < minH) continue;
        const ratio = dims.width / Math.max(1, dims.height);
        if (ratio > maxRatio || ratio < minRatio) continue;
      }
      return `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`;
    } catch (_) {}
  }
  return '';
}

// Ordered strictly from specific concrete visual subject -> landmark/civic entity (never blind city fallback!)
const CLOUD_STOCK_TOPICS = [
  { terms: ['metro', 'hmrl', 'మెట్రో'], query: 'Hyderabad Metro train', wikiTitle: 'Hyderabad Metro' },
  { terms: ['tgsrtc', 'tsrtc', 'apsrtc', 'rtc bus', 'mahalakshmi', 'ఆర్టీసీ', 'బస్సు'], query: 'Indian public transit bus', wikiTitle: 'Telangana State Road Transport Corporation' },
  { terms: ['vande bharat', 'railway', 'train', 'scr', 'రైల్వే', 'రైలు', 'వందే భారత్'], query: 'Indian Railways Vande Bharat train', wikiTitle: 'Vande Bharat Express' },
  { terms: ['airport', 'flight', 'shamshabad', 'rgia', 'విమానాశ్రయం', 'విమాన'], query: 'Modern airport terminal', wikiTitle: 'Rajiv Gandhi International Airport' },
  { terms: ['heavy rain', 'monsoon', 'cyclone', 'flood', 'imd', 'వర్షం', 'వర్షాలు', 'వరద', 'తుఫాను', 'అల్పపీడనం'], query: 'Monsoon heavy rain clouds India', wikiTitle: '' },
  { terms: ['paddy', 'farmer', 'rythu', 'harvest', 'kaleshwaram', 'polavaram', 'irrigation', 'వరి', 'రైతు', 'పంట', 'కాళేశ్వరం', 'పోలవరం'], query: 'Indian farmer paddy rice field', wikiTitle: 'Kaleshwaram Lift Irrigation Project' },
  { terms: ['cricket', 'ipl', 'srh', 'uppal', 'stadium', 'క్రికెట్', 'స్టేడియం'], query: 'Cricket stadium match', wikiTitle: 'Rajiv Gandhi International Cricket Stadium' },
  { terms: ['tirumala', 'tirupati', 'ttd', 'temple', 'srivari', 'తిరుమల', 'తిరుపతి', 'ఆలయం'], query: 'South Indian temple architecture', wikiTitle: 'Venkateswara Temple, Tirumala' },
  { terms: ['hospital', 'medical', 'doctor', 'nims', 'osmania', 'ఆసుపత్రి', 'వైద్య', 'నిమ్స్'], query: 'Hospital healthcare clinic India', wikiTitle: '' },
  { terms: ['solar', 'power plant', 'electricity', 'grid', 'substation', 'సోలార్', 'విద్యుత్'], query: 'Solar panels power station', wikiTitle: '' },
  { terms: ['school', 'college', 'university', 'classroom', 'exam', 'dsc', 'tgpsc', 'appsc', 'బడి', 'పాఠశాల', 'విద్యార్థు', 'పరీక్ష'], query: 'Students classroom studying', wikiTitle: '' },
  { terms: ['highway', 'flyover', 'expressway', 'outer ring road', 'orr', 'ఫ్లైఓవర్', 'హైవే'], query: 'Modern highway flyover traffic', wikiTitle: '' },
  { terms: ['hitec city', 't-hub', 'semiconductor', 'it corridor', 'ai summit', 'టెక్', 'టీ-హబ్'], query: 'HITEC City Hyderabad', wikiTitle: 'HITEC City' },
  { terms: ['charminar', 'golconda', 'చార్మినార్', 'గోల్కొండ'], query: 'Charminar Hyderabad', wikiTitle: 'Charminar' }
];

const POLITICAL_SPEECH_RE = /\b(?:slam(?:s|med)?|criticis|alleg(?:es|ed)|accuses?|speech|remarks|letter|rally|protest|challenge)\b|వ్యాఖ్యలు|విమర్శ|మండిపడ్డ|ఆరోపణ|లేఖ|సవాల్|ప్రతిపక్ష|నిరసన/i;

const BLOCKED_STOCK_RE = /\b(logo|emblem|seal|map|flag|chart|diagram|icon|signature|screenshot|svg|pdf|ogv|webm)\b/i;

function inferRegionHintFromText(text) {
  const lower = String(text || '').toLowerCase();
  const isAp = /\b(?:andhra|amaravati|vijayawada|visakhapatnam|vizag|tirupati|kurnool|guntur|nellore|rajahmundry|kakinada|polavaram|palnadu|narasaraopet|bapatla|eluru|ongole|prakasam|chittoor|anakapalli|vizianagaram|srikakulam|kadapa|anantapur|nandyal|chandrababu|lokesh|pawan|jagan|appsc|apsrtc|ttd)\b|ఆంధ్ర|ఏపీ\b|అమరావతి|విజయవాడ|విశాఖ|తిరుపతి|గుంటూరు|కర్నూలు|నెల్లూరు|కాకినాడ|రాజమండ్రి|పల్నాడు|నరసరావుపేట|బాపట్ల|ఏలూరు|ఒంగోలు|ప్రకాశం|చిత్తూరు|అనకాపల్లి|విజయనగరం|శ్రీకాకుళం|కడప|అనంతపురం|చంద్రబాబు|లోకేష్|పవన్\s*కళ్యాణ్|జనసేన|జగన్/i.test(lower);
  const isTs = /\b(?:telangana|hyderabad|warangal|karimnagar|nizamabad|khammam|nalgonda|secunderabad|kaleshwaram|sircilla|jagtial|peddapalli|kamareddy|siddipet|sangareddy|suryapet|mahabubnagar|adilabad|mancherial|nirmal|revanth|kcr|ktr|tgsrtc|tsrtc|tgpsc|ghmc)\b|తెలంగాణ|హైదరాబాద్|వరంగల్|కరీంనగర్|నిజామాబాద్|ఖమ్మం|సిరిసిల్ల|జగిత్యాల|పెద్దపల్లి|కామారెడ్డి|సిద్దిపేట|సంగారెడ్డి|సూర్యాపేట|ఆదిలాబాద్|మంచిర్యాల|రేవంత్/i.test(lower);
  if (isAp && !isTs) return 'andhra-pradesh';
  return 'telangana';
}

function inferPublisherFromUrl(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
    const map = {
      'eenadu.net': 'Eenadu',
      'sakshi.com': 'Sakshi',
      'telugu.abplive.com': 'ABP Desam',
      '10tv.in': '10TV Telugu',
      'tv9telugu.com': 'TV9 Telugu',
      'ntnews.com': 'Namasthe Telangana',
      'andhrajyothy.com': 'Andhra Jyothy',
      'ntvtelugu.com': 'NTV Telugu',
      'v6velugu.com': 'V6 News',
      'telangana.gov.in': 'Government of Telangana'
    };
    return map[host] || host;
  } catch (_) {
    return 'EnrootOne Desk';
  }
}

export function parseCsvRows(csvText) {
  const input = String(csvText || '').replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some(cell => cell.length > 0)) records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(cell => cell.length > 0)) records.push(row);
  }
  if (records.length < 2) return [];

  const headers = records[0].map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return records.slice(1).map((cells, idx) => {
    const obj = { _rowNumber: idx + 2 };
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = (cells[c] ?? '').trim();
    }
    return obj;
  });
}

export function parseHashtagList(raw) {
  const matches = String(raw || '').match(/#[A-Za-z0-9_\u0C00-\u0C7F]+/g) || [];
  return [...new Set(matches)].slice(0, 8);
}

export function sheetRowsToStories(rows = [], { sinceRow = 1, hasExactRowNumber = false, statusField = 'status' } = {}) {
  const statusKey = String(statusField || 'status').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'status';
  const out = [];
  for (const row of rows) {
    const rowNum = Number(row._rowNumber) || null;
    if (hasExactRowNumber && rowNum && sinceRow > 1 && rowNum <= sinceRow) continue;

    const status = String(row[statusKey] ?? '').trim().toUpperCase();
    if (status && status !== 'READY') continue;

    const cleanSheetField = val => {
      const s = String(val || '').trim();
      return (!s || EMPTY_VIDEO_MARKER_RE.test(s)) ? '' : s;
    };

    const rawVideo = cleanSheetField(row.video_url || row.video || '');
    const videoUrl = isValidVideoUrl(rawVideo) ? rawVideo : '';

    const title = decodeHtmlEntities(row.headline || row.title || '').replace(/\s+/g, ' ').trim();
    const rawArticle = decodeHtmlEntities(cleanSheetField(row.full_article || row.article || row.body || '')).trim();
    const customCaption = decodeHtmlEntities(cleanSheetField(row.post_description || row.description || '')).replace(/https?:\/\/\S+/gi, '').trim();
    const fullArticle = rawArticle || (videoUrl ? customCaption : '');
    if (!title || (!videoUrl && fullArticle.length < 120)) continue;

    const rawLink = cleanSheetField(row.article_url || row.url || row.link || '');
    const link = canonicalizeStoryUrl(rawLink);
    const publisher = decodeHtmlEntities(cleanSheetField(row.source_name || row.source || '')).trim() || inferPublisherFromUrl(link) || (videoUrl ? 'EnrootOne Desk' : '');

    const paragraphs = fullArticle
      .split(/\n+/)
      .map(p => p.replace(/[ \t]+/g, ' ').trim())
      .filter(p => p.length >= 30)
      .slice(0, 12);
    if (!paragraphs.length && fullArticle) paragraphs.push(fullArticle);

    const rawImages = cleanSheetField(row.image_url || row.images || '')
      .split(/[\r\n,]+/)
      .map(s => normalizeGoogleDriveImageUrl(s.trim()))
      .filter(u => u && !/^auto$/i.test(u) && isValidArticleImage(u));

    const rawHashtags = parseHashtagList(cleanSheetField(row.hashtags || ''));
    const rawFirstCommentCell = String(row.first_comment || row.firstcomment || row.comment || '').trim();
    const suppressFirstComment = Boolean(rawFirstCommentCell && EMPTY_VIDEO_MARKER_RE.test(rawFirstCommentCell));
    const firstComment = suppressFirstComment
      ? ''
      : decodeHtmlEntities(rawFirstCommentCell).replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, 260);

    const rawCategory = cleanSheetField(row.category || row.editorial_category || row.section || '');
    const rawKickerTitle = decodeHtmlEntities(cleanSheetField(row.kicker_title || row.kicker || row.masthead_title || '')).replace(/\s+/g, ' ').trim();
    const hideHeaderTitle = /^NO[-_\s]?TITLE$/i.test(rawKickerTitle);
    const effectiveCategory = rawCategory || (!hideHeaderTitle ? rawKickerTitle : '');
    const highlightWords = decodeHtmlEntities(cleanSheetField(row.highlight_words || row.highlight || '')).replace(/\s+/g, ' ').trim().slice(0, 60);
    const seoTitle = decodeHtmlEntities(cleanSheetField(row.seo_title || row.yt_title || row.youtube_title || row.reel_title || '')).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const metaDescription = decodeHtmlEntities(cleanSheetField(row.meta_description || row.seo_description || '')).replace(/\s+/g, ' ').trim().slice(0, 220);
    const slug = cleanSheetField(row.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
    const webHighlights = decodeHtmlEntities(cleanSheetField(row.web_highlights || row.web_body_extra || '')).trim().slice(0, 1800);
    const sheetLocation = decodeHtmlEntities(cleanSheetField(row.location || row.city || row.district || '')).replace(/\s+/g, ' ').trim().slice(0, 60);
    const beat = decodeHtmlEntities(cleanSheetField(row.beat || row.topic_beat || '')).replace(/\s+/g, ' ').trim().slice(0, 60);
    const customKeywords = parseKeywordList(cleanSheetField(row.keywords || row.search_keywords || ''));
    const viralityAngle = cleanSheetField(row.virality_angle || row.angle || row.tone_mode || '').toUpperCase().replace(/[^A-Z_]+/g, '_');
    const formatTarget = normalizeFormatTarget(cleanSheetField(row.format_target || ''));
    const priority = cleanSheetField(row.priority || '');
    const priorityRank = parsePriorityRank(priority);
    const abVariant = cleanSheetField(row.ab_variant || row.ab_test_tag || row.experiment_variant || '').slice(0, 48);
    const createdAtRaw = cleanSheetField(row.created_at || row.published_at || row.timestamp || '');
    const parsedCreatedAt = parseFeedTimestamp(createdAtRaw);
    const webStatus = cleanSheetField(row.web_status || '').toUpperCase();

    out.push({
      id: hashString((videoUrl ? `video::${videoUrl}::` : '') + (link || title)),
      title,
      link: link || `sheet://row-${rowNum || hashString(title)}`,
      publisher,
      publishedAt: parsedCreatedAt || new Date().toISOString(),
      hasExplicitTimestamp: Boolean(parsedCreatedAt),
      snippet: fullArticle.slice(0, 2400),
      rssParagraphs: paragraphs,
      imageUrl: rawImages[0] || '',
      secondaryImageUrl: rawImages[1] || '',
      imageCandidates: rawImages,
      videoUrl,
      category: effectiveCategory,
      kicker: rawKickerTitle,
      hideHeaderTitle,
      highlightWords,
      seoTitle,
      ytTitle: seoTitle,
      metaDescription,
      slug,
      webHighlights,
      webStatus,
      sheetLocation,
      beat,
      customCaption,
      customHashtags: rawHashtags,
      customKeywords,
      viralityAngle,
      formatTarget,
      priority,
      priorityRank,
      abVariant,
      firstComment,
      suppressFirstComment,
      sheetRow: rowNum,
      hasExactRowNumber,
      statusField: statusKey,
      regionHint: inferRegionHintFromText(`${sheetLocation} ${title} ${fullArticle}`),
      sourceType: 'sheet_curator'
    });
  }
  return out;
}

export function buildCloudStockQuery(story) {
  const titleText = String(story?.title || '').toLowerCase();
  const bodyLead = String(story?.snippet || '').slice(0, 350).toLowerCase();
  const fullText = `${titleText} ${bodyLead}`;
  if (POLITICAL_SPEECH_RE.test(titleText)) return null;

  // Match concrete visual subjects in headline first, then opening deck (never unrelated generic city skyline)
  for (const scope of [titleText, fullText]) {
    for (const rule of CLOUD_STOCK_TOPICS) {
      if (rule.terms.some(t => scope.includes(t))) {
        return { query: rule.query, wikiTitle: rule.wikiTitle || '' };
      }
    }
  }
  return null;
}

// Fetch the single curated Wikipedia article primary photo (far more accurate than arbitrary Wikimedia search)
async function searchWikipediaEntityPhoto(wikiTitle) {
  if (!wikiTitle) return [];
  try {
    const endpoint = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiTitle)}&prop=pageimages&piprop=thumbnail|name&pithumbsize=1200&format=json&origin=*`;
    const res = await fetch(endpoint, { headers: { 'User-Agent': 'EnrootOneBot/1.0 (news automation)' }, signal: AbortSignal.timeout(9000) });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const out = [];
    for (const p of pages) {
      const thumb = p?.thumbnail;
      const url = thumb?.source || '';
      if (!url || BLOCKED_STOCK_RE.test(`${p?.pageimage || ''} ${url}`) || !isValidArticleImage(url)) continue;
      if ((thumb?.width || 0) < 600 || (thumb?.height || 0) < 340) continue;
      out.push({
        url,
        credit: `Photo: ${wikiTitle} / Wikimedia`,
        sourceKind: 'stock_wikipedia'
      });
    }
    return out;
  } catch (_) {
    return [];
  }
}

async function searchPexelsStockUrls(query, apiKey, limit = 4) {
  if (!apiKey) return [];
  try {
    const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.max(4, limit)}&orientation=portrait`, {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.photos || [])
      .filter(p => (p?.width || 0) >= 640 && (p?.height || 0) >= 360 && (p?.src?.large2x || p?.src?.large))
      .slice(0, limit)
      .map(photo => ({
        url: photo.src.large2x || photo.src.large,
        credit: `Photo: ${photo.photographer || 'Pexels'} / Pexels`,
        sourceKind: 'stock_pexels'
      }));
  } catch (_) {
    return [];
  }
}

async function verifyMediaCandidate(url, { credit, sourceKind, verifyVisualFn = null, strictOwnFallback = false } = {}) {
  const fetchOpts = strictOwnFallback
    ? { minBytes: 24000, minWidth: 640, minHeight: 360, minRatio: 0.58, maxRatio: 2.15 }
    : { minBytes: 18000, minWidth: 520, minHeight: 300, minRatio: 0.5, maxRatio: 2.35 };

  const normalizedUrl = normalizeGoogleDriveImageUrl(url);
  const dataUrl = await fetchImageAsDataUrl(url, fetchOpts);
  if (!dataUrl) {
    return { ok: false, reason: 'Failed download, size (<18KB), resolution, or aspect check' };
  }
  if (typeof verifyVisualFn === 'function') {
    const visual = await verifyVisualFn(dataUrl, { strictOwnFallback });
    if (!visual?.suitable) {
      return { ok: false, reason: visual?.reason || 'Visual suitability audit rejected image' };
    }
    return { ok: true, url: normalizedUrl, dataUrl, credit, sourceKind, visual };
  }
  return { ok: true, url: normalizedUrl, dataUrl, credit, sourceKind, visual: { suitable: true } };
}

const STRICT_VISUAL_BEAT_RE = /\b(?:accident|crash|dead|death|killed|murder|suicide|arrest|raid|court|verdict|bail|crime)\b|ప్రమాదం|మృతి|మరణ|హత్య|ఆత్మహత్య|అరెస్ట్|కోర్టు|తీర్పు/i;

export function buildOpenAiImagePrompt(story) {
  const headline = String(story?.title || '').replace(/\s+/g, ' ').trim();
  const lead = String(story?.snippet || (story?.rssParagraphs || [])[0] || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
  const region = story?.regionHint === 'andhra-pradesh' ? 'Andhra Pradesh, India' : 'Telangana, India';
  const combined = `${headline} ${lead}`;
  const isSensitiveOrPolitical = STRICT_VISUAL_BEAT_RE.test(combined) || POLITICAL_SPEECH_RE.test(headline);

  const sceneDirection = isSensitiveOrPolitical
    ? 'Create a respectful, symbolic documentary news photograph focusing on the real-world civic setting, public building, transport infrastructure, courthouse, hospital exterior, or landscape context related to this story. Do NOT depict injuries, violence, gore, corpses, or recognizable real political leaders faces.'
    : 'Create an authentic, realistic editorial newsroom photograph capturing the central activity, public infrastructure, civic atmosphere, community, or environment of this story.';

  return [
    `Subject news report from ${region}:`,
    `Headline: ${headline}`,
    lead ? `Context: ${lead}` : '',
    sceneDirection,
    'Style: authentic South Indian setting, natural daylight, sharp photojournalism framing, rich real colors.',
    'STRICT RULE: NO text, NO words, NO Telugu letters, NO English letters, NO newspaper headers, NO banners, NO UI overlays, NO watermarks, NO logos.'
  ].filter(Boolean).join('\n');
}

export async function generateOpenAiImage(story, opts = {}) {
  if (typeof opts.generateAiImageFn === 'function') {
    return opts.generateAiImageFn(story, opts);
  }
  const apiKey = String(opts.openaiApiKey || process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, reason: 'OPENAI_API_KEY not configured' };
  }

  const model = String(opts.aiImageModel || process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-flare').trim();
  const size = String(opts.aiImageSize || process.env.OPENAI_IMAGE_SIZE || '1024x1024').trim();
  const quality = String(opts.aiImageQuality || process.env.OPENAI_IMAGE_QUALITY || 'low').trim();
  const prompt = buildOpenAiImagePrompt(story);

  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        prompt,
        size,
        quality,
        output_format: 'jpeg',
        output_compression: 85
      }),
      signal: AbortSignal.timeout(45000)
    });

    const rawText = await res.text();
    let payload = null;
    try { payload = JSON.parse(rawText); } catch (_) {}

    if (!res.ok) {
      const apiMsg = payload?.error?.message || rawText.slice(0, 140) || `HTTP ${res.status}`;
      return { ok: false, reason: `${model} HTTP ${res.status}: ${apiMsg}` };
    }

    const b64 = payload?.data?.[0]?.b64_json;
    const remoteUrl = payload?.data?.[0]?.url;
    let dataUrl = '';
    let buf = null;

    if (b64) {
      buf = Buffer.from(b64, 'base64');
      dataUrl = `data:image/jpeg;base64,${b64}`;
    } else if (remoteUrl && /^https?:\/\//i.test(remoteUrl)) {
      dataUrl = await fetchImageAsDataUrl(remoteUrl, { minBytes: 12000, minWidth: 512, minHeight: 512 });
    }

    if (buf) {
      if (buf.length < 12000) {
        return { ok: false, reason: `${model} returned too small image (${buf.length} bytes)` };
      }
      const dims = getImageDimensions(buf);
      if (dims && (dims.width < 512 || dims.height < 512)) {
        return { ok: false, reason: `${model} returned low-res (${dims.width}x${dims.height})` };
      }
    }

    if (!dataUrl) {
      return { ok: false, reason: `${model} response contained no usable image payload` };
    }

    return {
      ok: true,
      url: remoteUrl && /^https?:\/\//i.test(remoteUrl) ? remoteUrl : '',
      dataUrl,
      credit: `Visual: AI Editorial (${model})`,
      sourceKind: 'ai_openai',
      model
    };
  } catch (err) {
    return { ok: false, reason: `${model} error: ${err?.message || String(err)}` };
  }
}

export async function resolveStoryMediaNode(story, opts = {}) {
  const verifyVisualFn = typeof opts.verifyVisualFn === 'function' ? opts.verifyVisualFn : null;
  const allowStockFallback = Boolean(opts.allowStockFallback);
  const allowAiImage = opts.allowAiImage !== false && !story?.videoUrl;
  const allowVideoPoster = opts.allowVideoPoster !== false;
  const verificationLog = [];

  // Stage 0 (Incident Video Poster Mode): When story has video_url (e.g. Cloudinary), check real image_url or extracted video snapshot first ($0 OpenAI cost)
  if (story?.videoUrl && allowVideoPoster) {
    const posterFromVideo = extractCloudinaryPosterUrl(story.videoUrl);
    const posterCandidates = [
      ...new Set([
        ...(Array.isArray(story.imageCandidates) ? story.imageCandidates : []),
        story.imageUrl,
        posterFromVideo
      ].filter(u => isValidArticleImage(u)))
    ];
    for (const url of posterCandidates) {
      const isFrame = url === posterFromVideo && !story.imageUrl;
      const res = await verifyMediaCandidate(url, {
        credit: isFrame ? `Video frame (${story.publisher || 'EnrootOne'})` : `News photo (${story.publisher || 'Publisher'})`,
        sourceKind: isFrame ? 'video_poster_frame' : 'news_image',
        verifyVisualFn,
        strictOwnFallback: false
      });
      if (res.ok) {
        verificationLog.push(`Incident ${isFrame ? 'Cloudinary video frame' : 'Excel photo'} OK: ${url.slice(0, 72)}`);
        return {
          imageUrl: res.dataUrl,
          resolvedImageUrl: res.url || '',
          secondaryImageUrl: '',
          sourceKind: res.sourceKind,
          credit: res.credit,
          verificationLog
        };
      }
      verificationLog.push(`Incident poster REJECTED (${res.reason}): ${url.slice(0, 72)}`);
    }
  }

  // Stage 1 (Top Priority): Script-driven OpenAI image generation (when OPENAI_API_KEY or generateAiImageFn is active)
  if (allowAiImage && (typeof opts.generateAiImageFn === 'function' || String(opts.openaiApiKey || process.env.OPENAI_API_KEY || '').trim())) {
    const aiRes = await generateOpenAiImage(story, opts);
    if (aiRes?.ok && aiRes.dataUrl) {
      let visual = { suitable: true };
      if (verifyVisualFn) {
        visual = await verifyVisualFn(aiRes.dataUrl, { strictOwnFallback: false });
      }
      if (visual?.suitable) {
        verificationLog.push(`OpenAI AI image OK (${aiRes.model || 'gpt-image'}): ${visual?.width || '?'}x${visual?.height || '?'}`);
        return {
          imageUrl: aiRes.dataUrl,
          resolvedImageUrl: aiRes.url || '',
          secondaryImageUrl: '',
          sourceKind: aiRes.sourceKind || 'ai_openai',
          credit: aiRes.credit || 'Visual: AI Editorial',
          verificationLog
        };
      }
      verificationLog.push(`OpenAI AI image REJECTED by gatekeeper (${visual?.reason || 'unsuitable'}) — falling back to Excel/Stock`);
    } else if (aiRes?.reason) {
      verificationLog.push(`OpenAI AI image FAILED (${aiRes.reason}) — falling back to Excel/Stock`);
    }
  }

  const geminiUrls = [...new Set([
    ...(Array.isArray(story.imageCandidates) ? story.imageCandidates : []),
    story.imageUrl,
    story.secondaryImageUrl
  ].filter(u => isValidArticleImage(u)))];

  // Stage 2: Re-check & verify every Excel / Sheet-provided image URL strictly
  const isDriveGeneratedUrl = u => /^https?:\/\/(?:lh\d+\.googleusercontent\.com|drive\.google\.com|drive\.usercontent\.google\.com)\//i.test(String(u || '').trim());
  const verifiedGemini = [];
  for (const url of geminiUrls) {
    const isDriveCover = isDriveGeneratedUrl(url);
    const res = await verifyMediaCandidate(url, {
      credit: isDriveCover ? 'Illustrative Visual: EnrootOne Desk' : `News photo (${story.publisher || 'Publisher'})`,
      sourceKind: isDriveCover ? 'gemini_editorial' : 'news_image',
      verifyVisualFn,
      strictOwnFallback: false
    });
    if (res.ok) {
      verifiedGemini.push(res);
      verificationLog.push(`Gemini image OK: ${url.slice(0, 72)} (${res.visual?.width || '?'}x${res.visual?.height || '?'})`);
      if (verifiedGemini.length >= 2) break;
    } else {
      verificationLog.push(`Gemini image REJECTED (${res.reason}): ${url.slice(0, 72)}`);
    }
  }
  if (verifiedGemini.length) {
    return {
      imageUrl: verifiedGemini[0].dataUrl,
      resolvedImageUrl: verifiedGemini[0].url || '',
      secondaryImageUrl: verifiedGemini[1]?.dataUrl || '',
      sourceKind: verifiedGemini[0].sourceKind || 'news_image',
      credit: verifiedGemini[0].credit,
      verificationLog
    };
  }

  // Stage 2: Gemini image missing or failed quality check -> scrape source article HTML for verified publisher photos
  if (story?.link && /^https?:\/\//i.test(story.link)) {
    const workingStory = story._articleScraped
      ? story
      : await enrichStoryFromArticlePage(story, { forceImageScrape: true });
    const articleUrls = (workingStory.articleImages || []).filter(u => !geminiUrls.includes(u) && isValidArticleImage(u));
    const verifiedArticle = [];
    for (const url of articleUrls.slice(0, 4)) {
      const res = await verifyMediaCandidate(url, {
        credit: `News photo (${story.publisher || 'Publisher'})`,
        sourceKind: 'news_image_scraped',
        verifyVisualFn,
        strictOwnFallback: true
      });
      if (res.ok) {
        verifiedArticle.push(res);
        verificationLog.push(`Own article scrape OK: ${url.slice(0, 72)} (${res.visual?.width || '?'}x${res.visual?.height || '?'})`);
        if (verifiedArticle.length >= 2) break;
      } else {
        verificationLog.push(`Own article scrape REJECTED (${res.reason}): ${url.slice(0, 72)}`);
      }
    }
    if (verifiedArticle.length) {
      return {
        imageUrl: verifiedArticle[0].dataUrl,
        resolvedImageUrl: verifiedArticle[0].url || '',
        secondaryImageUrl: verifiedArticle[1]?.dataUrl || '',
        sourceKind: 'news_image_scraped',
        credit: verifiedArticle[0].credit,
        verificationLog
      };
    }
  }

  // Stage 3: Strict topic-matched fallback ONLY for concrete visual beats (never forced on political speeches or vague topics)
  if (allowStockFallback) {
    const topicMatch = buildCloudStockQuery(story);
    if (!topicMatch) {
      verificationLog.push('Skipped stock fallback: no concrete visual subject (using crisp text-first layout)');
    } else {
      const pexelsKey = (process.env.PEXELS_API_KEY || '').trim();
      const stockPool = [
        ...(await searchPexelsStockUrls(topicMatch.query, pexelsKey, 4)),
        ...(await searchWikipediaEntityPhoto(topicMatch.wikiTitle))
      ];
      for (const candidate of stockPool) {
        const res = await verifyMediaCandidate(candidate.url, {
          credit: candidate.credit,
          sourceKind: candidate.sourceKind,
          verifyVisualFn,
          strictOwnFallback: true
        });
        if (res.ok) {
          const extraPass = !verifyVisualFn || (res.visual?.suitable && (res.visual?.colorBuckets ?? 50) >= 42 && (res.visual?.stdLum ?? 20) >= 20);
          if (extraPass) {
            verificationLog.push(`Own fallback VERIFIED (${candidate.sourceKind}): ${candidate.credit}`);
            return {
              imageUrl: res.dataUrl,
              resolvedImageUrl: res.url || '',
              secondaryImageUrl: '',
              sourceKind: res.sourceKind,
              credit: res.credit,
              verificationLog
            };
          }
          verificationLog.push(`Own fallback REJECTED (second contrast/color verification failed): ${candidate.url.slice(0, 60)}`);
        } else {
          verificationLog.push(`Own fallback REJECTED (${res.reason}): ${candidate.url.slice(0, 60)}`);
        }
      }
    }
  }

  verificationLog.push('Using text-first / studio editorial backdrop (no verified image passed)');
  return {
    imageUrl: '',
    secondaryImageUrl: '',
    sourceKind: 'backdrop_only',
    credit: 'Editorial colored backdrop',
    verificationLog
  };
}

export async function loadState(statePath, retentionHours = 72) {
  try {
    const raw = await fs.readFile(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    const cutoff = Date.now() - retentionHours * 3600 * 1000;
    const publishedCutoff = Date.now() - Math.max(retentionHours, 72) * 3600 * 1000;
    const keptSeen = {};
    for (const [k, ts] of Object.entries(parsed.seen || {})) {
      if ((ts || 0) >= cutoff && Object.keys(keptSeen).length < 400) keptSeen[k] = ts;
    }
    const keptPublished = Array.isArray(parsed.published)
      ? parsed.published.filter(p => (p.at || 0) >= publishedCutoff).slice(0, 150)
      : [];
    const keptFailed = Array.isArray(parsed.failed)
      ? parsed.failed.filter(f => (f.at || 0) >= cutoff).slice(0, 80)
      : [];
    const keptBlocked = Array.isArray(parsed.blocked)
      ? parsed.blocked.filter(b => (b.at || 0) >= cutoff).slice(0, 80)
      : [];
    return {
      lastSheetRow: Math.max(1, Number(parsed.lastSheetRow) || 1),
      seen: keptSeen,
      published: keptPublished,
      failed: keptFailed,
      blocked: keptBlocked
    };
  } catch (_) {
    return { lastSheetRow: 1, seen: {}, published: [], failed: [], blocked: [] };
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
  const nowMs = Date.now();

    const seenPublishers = new Map();
    const unique = [];
    for (const item of sorted) {
      if (seen[item.id] || skipIds.has(item.id)) continue;
      if (PROMO_JUNK_RE.test(item.title || '')) continue;
      const itemMaxAge = resolveStoryTtlHours(item, maxAgeHours);
      const ageCutoff = itemMaxAge > 0 ? (nowMs - itemMaxAge * 3600 * 1000) : 0;
      if (ageCutoff && item.publishedAt) {
        const pubMs = Date.parse(item.publishedAt);
        if (Number.isFinite(pubMs) && pubMs < ageCutoff) continue;
      }

      const itemIsVideo = Boolean(item.videoUrl);
      const priorMatched = recentPublished.some(p => {
        if (!p?.title) return false;
        const priorIsVideo = Boolean(p.isIncidentVideo || p.mediaSource === 'cloudinary_video');
        if (itemIsVideo !== priorIsVideo) return false;
        return isSimilarTitle(p.title, item.title);
      }) || pendingItems.some(p => {
        const priorIsVideo = Boolean(p?.story?.videoUrl);
        if (itemIsVideo !== priorIsVideo) return false;
        return isSimilarTitle(p?.story?.title || p?.cardData?.headline, item.title);
      });
      if (priorMatched) continue;

      const dup = unique.find(u => Boolean(u.videoUrl) === itemIsVideo && isSimilarTitle(u.title, item.title));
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

export function normalizeChannelId(channelId = 'telugu') {
  const safeId = String(channelId || 'telugu').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').replace(/\.{2,}/g, '');
  if (!safeId || safeId === 'ts-ap') return 'telugu';
  return safeId;
}

export async function loadChannelConfig(repoRoot, channelId = 'telugu') {
  const normalizedId = normalizeChannelId(channelId);
  const primary = path.join(repoRoot, 'config', 'channels', `${normalizedId}.json`);
  return JSON.parse(await fs.readFile(primary, 'utf8'));
}

const TELUGU_RELEVANCE_RE = /\b(?:telangana|hyderabad|warangal|karimnagar|nizamabad|khammam|nalgonda|mahabubnagar|adilabad|secunderabad|siddipet|kaleshwaram|andhra|amaravati|vijayawada|visakhapatnam|vizag|tirupati|kurnool|guntur|rajahmundry|kakinada|nellore|polavaram|revanth|chandrababu|lokesh|kcr|ktr|jagan|pawan|tsrtc|apsrtc|tspdcl|hmws|ghmc|ttd)\b|[\u0C00-\u0C7F]/i;

export function isTeluguRelevantStory(story) {
  return TELUGU_RELEVANCE_RE.test(`${story?.title || ''} ${story?.snippet || ''} ${(story?.rssParagraphs || []).slice(0, 2).join(' ')}`);
}

export async function collectSheetStories({ sheetId = '', webhookUrl = '', sinceRow = 1, statusField = 'status' } = {}) {
  const warnings = [];
  const stories = [];
  let sourceOk = false;
  let scannedLastRow = sinceRow;
  const hook = String(webhookUrl || process.env.SHEET_WEBHOOK_URL || '').trim();
  const id = String(sheetId || process.env.SHEET_ID || '').trim();
  const colName = String(statusField || 'status').trim() || 'status';

  if (hook) {
    let lastHookErr = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const sep = hook.includes('?') ? '&' : '?';
        const url = `${hook}${sep}action=sheet&sinceRow=${encodeURIComponent(Math.max(1, Number(sinceRow) || 1))}&statusCol=${encodeURIComponent(colName)}`;
        const res = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(25000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data?.rows)) {
          sourceOk = true;
          if (Number(data.lastRow) > scannedLastRow) scannedLastRow = Number(data.lastRow);
          stories.push(...sheetRowsToStories(data.rows, { sinceRow: 1, hasExactRowNumber: true, statusField: colName }));
          return { stories, warnings, sourceOk, scannedLastRow, mode: 'webhook' };
        }
        if (data?.error) lastHookErr = data.error;
        break;
      } catch (err) {
        lastHookErr = err.message;
        if (attempt < 2) await new Promise(r => setTimeout(r, 2000));
      }
    }
    if (lastHookErr) warnings.push(`sheet_webhook: ${lastHookErr}`);
  }

  if (id) {
    try {
      // Fetch CSV without assuming fixed column letters (survives column reorders)
      const plainUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=out:csv`;
      const res = await fetch(plainUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(12000) });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          throw new Error('Sheet is private (set Share -> Anyone with link Viewer, or configure SHEET_WEBHOOK_URL)');
        }
        throw new Error(`HTTP ${res.status}`);
      }
      sourceOk = true;
      const csvText = await res.text();
      stories.push(...sheetRowsToStories(parseCsvRows(csvText), { hasExactRowNumber: false, statusField: colName }));
    } catch (err) {
      warnings.push(`sheet: ${err.message}`);
    }
  }

  return { stories, warnings, sourceOk, scannedLastRow, mode: 'csv' };
}

export async function collectUnseenStories(opts = {}) {
  const sheetRes = await collectSheetStories({
    sheetId: opts.sheetId,
    webhookUrl: opts.webhookUrl,
    sinceRow: opts.sinceRow ?? 1,
    statusField: opts.statusField || 'status'
  });

  return {
    stories: filterFreshCandidates(sheetRes.stories, opts),
    rawCount: sheetRes.stories.length,
    warnings: sheetRes.warnings,
    sourceOk: sheetRes.sourceOk,
    scannedLastRow: sheetRes.scannedLastRow
  };
}

export function scoreStoryImportance(story, nowMs = Date.now()) {
  let score = 0;
  // Curated Google Sheet stories prepared by Gemini scheduler take highest priority
  if (story.sourceType === 'sheet_curator') score += 30;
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

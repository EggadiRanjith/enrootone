export function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeJsonLd(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

export function sanitizeSafeHref(raw = '') {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^(?:https?:\/\/|mailto:)/i.test(s)) return s;
  if (/^(?:\/|\.\.?\/|#)/.test(s) && !s.startsWith('//')) return s;
  return '';
}

function formatTeluguIstClock(d) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: false
    }).formatToParts(d);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const h24 = Number(map.hour || 0) % 24;
    const min = map.minute || '00';
    const h12 = h24 % 12 || 12;
    const period = h24 < 12 ? 'ఉ.' : (h24 < 16 ? 'మ.' : (h24 < 19 ? 'సా.' : 'రా.'));
    return `${period} ${h12}:${min}`;
  } catch (_) {
    return '';
  }
}

export function formatReadableIstDate(iso = '', lang = 'en') {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  try {
    const d = new Date(ms);
    if (lang === 'te') {
      const datePart = d.toLocaleDateString('te-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      const timePart = formatTeluguIstClock(d);
      return `${datePart}, ${timePart}`.trim();
    }
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }) + ' IST';
  } catch (_) {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function formatCompactIstDate(iso = '', lang = 'en') {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  try {
    const d = new Date(ms);
    const curYear = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date());
    const itemYear = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(d);
    const includeYear = itemYear !== curYear;
    const loc = lang === 'te' ? 'te-IN' : 'en-IN';
    const datePart = d.toLocaleDateString(loc, {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {})
    });
    const timePart = lang === 'te'
      ? formatTeluguIstClock(d)
      : d.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        }).toLowerCase();
    return `${datePart} · ${timePart}`;
  } catch (_) {
    return formatReadableIstDate(iso, lang);
  }
}

export function formatCompactEditionDate(lang = 'en') {
  try {
    return new Date().toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
}

export function cleanLocationDisplay(raw = '') {
  const parts = String(raw || '').split(',').map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (!out.length || out[out.length - 1].toLowerCase() !== p.toLowerCase()) out.push(p);
  }
  return out.join(', ');
}

export function formatIstTime(iso = '', lang = 'en') {
  const ms = Date.parse(iso || '');
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();
  try {
    if (lang === 'te') {
      return `${formatTeluguIstClock(d)} (భా.స.)`;
    }
    return d.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).toUpperCase() + ' IST';
  } catch (_) {
    return lang === 'te' ? 'భా.స.' : 'IST';
  }
}

export function formatIstDateKey(iso = '') {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date(ms));
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    if (map.year && map.month && map.day) return `${map.year}-${map.month}-${map.day}`;
  } catch (_) {}
  return new Date(ms).toISOString().slice(0, 10);
}

export function formatIstDayParts(dateKeyOrIso = '', lang = 'en') {
  const key = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKeyOrIso))
    ? `${dateKeyOrIso}T06:00:00+05:30`
    : String(dateKeyOrIso || '');
  const ms = Date.parse(key);
  if (!Number.isFinite(ms)) return { day: '--', mon: '---', year: '----', key: '', label: '' };
  try {
    const dt = new Date(ms);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).formatToParts(dt);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const day = map.day || '--';
    const year = map.year || '';
    const mon = lang === 'te'
      ? new Intl.DateTimeFormat('te-IN', { timeZone: 'Asia/Kolkata', month: 'short' }).format(dt)
      : String(map.month || '---').toUpperCase();
    return {
      day,
      mon,
      year,
      key: formatIstDateKey(key),
      label: `${day} ${mon} ${year}`.trim()
    };
  } catch (_) {
    const iso = new Date(ms).toISOString().slice(0, 10);
    return { day: iso.slice(8, 10), mon: iso.slice(5, 7), year: iso.slice(0, 4), key: iso, label: iso };
  }
}

const TE_BEAT_SLUGS = {
  'రాజకీయాలు': 'politics',
  'సినిమా': 'cinema',
  'ఆరోగ్యం & పౌర సేవలు': 'health-and-civic',
  'నేరం & భద్రత': 'crime-and-safety',
  'మెట్రో & రవాణా': 'metro-and-transport',
  'ఆధ్యాత్మికం & తిరుమల': 'devotional-and-tirumala',
  'క్రీడలు': 'sports',
  'రైతులు & వ్యవసాయం': 'farmers-and-agri',
  'పథకాలు & సంక్షేమం': 'schemes-and-welfare',
  'ఆర్థికం & మార్కెట్లు': 'economy-and-markets',
  'ఉద్యోగాలు & పరీక్షలు': 'jobs-and-exams',
  'వాతావరణం & హెచ్చరిక': 'weather-and-alert',
  'విధానం & పార్లమెంట్': 'policy-and-parliament',
  'టెక్నాలజీ & అంతరిక్షం': 'tech-and-space',
};

export function slugifySegment(raw = '') {
  const clean = String(raw || '').trim();
  if (TE_BEAT_SLUGS[clean]) return TE_BEAT_SLUGS[clean];
  return clean
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'general';
}

export function groupArticlesByIstDate(articles = [], lang = 'en') {
  const buckets = new Map();
  for (const a of articles || []) {
    const key = /^\d{4}-\d{2}-\d{2}$/.test(String(a?.istDate || ''))
      ? a.istDate
      : formatIstDateKey(a?.publishedAt || '');
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(a);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, items]) => ({ key, ...formatIstDayParts(key, lang), items }));
}

export function collectCategoryGroups(articles = []) {
  const groups = new Map();
  const addTo = (slug, label, eyebrow, description, article) => {
    if (!groups.has(slug)) {
      groups.set(slug, { slug, label, eyebrow, description, items: [], regions: new Set() });
    }
    const g = groups.get(slug);
    if (!g.items.some(x => x.id === article.id)) g.items.push(article);
    if (article.state) g.regions.add(article.state);
  };

  for (const a of articles || []) {
    const isTe = a?.channelId === 'telugu' || a?.lang === 'te';
    const beat = String(a?.beat || '').trim();
    if (beat) {
      const slug = slugifySegment(beat);
      addTo(
        slug,
        beat,
        isTe ? 'తెలుగు విభాగం' : 'INDIA COVERAGE',
        isTe ? `${beat} విభాగానికి సంబంధించిన తాజా నిర్ధారిత వార్తలు, విశ్లేషణలు.` : `Latest verified reporting and explainers on ${beat}.`,
        a
      );
    }
    const hay = `${a?.state || ''} ${a?.locationDisplay || ''} ${a?.city || ''}`.toLowerCase();
    if (hay.includes('telangana') || hay.includes('hyderabad') || hay.includes('warangal') || hay.includes('karimnagar') || hay.includes('తెలంగాణ') || hay.includes('హైదరాబాద్') || hay.includes('వరంగల్') || hay.includes('నల్గొండ') || hay.includes('మహబూబ్')) {
      addTo(
        'telangana',
        isTe ? 'తెలంగాణ' : 'Telangana',
        isTe ? 'తెలుగు రాష్ట్రాలు' : 'REGIONAL INDIA',
        isTe ? 'తెలంగాణకు సంబంధించిన ప్రభుత్వ నిర్ణయాలు, పౌర అప్‌డేట్లు, ముఖ్య వార్తలు.' : 'Developments, policy decisions, civic updates and stories across Telangana.',
        a
      );
    }
    if (hay.includes('andhra') || hay.includes('amaravati') || hay.includes('vijayawada') || hay.includes('visakhapatnam') || hay.includes('tirupati') || hay.includes('ఆంధ్రప్రదేశ్') || hay.includes('అమరావతి') || hay.includes('విజయవాడ') || hay.includes('విశాఖపట్నం') || hay.includes('తిరుపతి') || hay.includes('గుంటూరు') || hay.includes('కడప')) {
      addTo(
        'andhra-pradesh',
        isTe ? 'ఆంధ్రప్రదేశ్' : 'Andhra Pradesh',
        isTe ? 'తెలుగు రాష్ట్రాలు' : 'REGIONAL INDIA',
        isTe ? 'ఆంధ్రప్రదేశ్‌కు సంబంధించిన ప్రభుత్వ నిర్ణయాలు, పౌర అప్‌డేట్లు, ముఖ్య వార్తలు.' : 'Developments, policy decisions, civic updates and stories across Andhra Pradesh.',
        a
      );
    }
  }

  return [...groups.values()]
    .map(g => ({ ...g, regions: [...g.regions].sort(), count: g.items.length }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function estimateReadingMinutes(article = {}) {
  const text = [
    article.headline || '',
    ...(Array.isArray(article.paragraphs) ? article.paragraphs : []),
    ...(Array.isArray(article.highlights) ? article.highlights : [])
  ].join(' ').trim();
  const words = text ? text.split(/\s+/).length : 0;
  return Math.max(1, Math.round(words / 180));
}

import { getEditionRoute } from './editions.mjs';

export function channelPathSegment(channelId = 'telugu') {
  return getEditionRoute(channelId);
}

export function resolveArticleRelPath(article) {
  return `${channelPathSegment(article.channelId)}/${article.slug}/`;
}

export function resolveCanonicalUrl(siteOrigin, relPath = '') {
  const cleanBase = String(siteOrigin || 'https://enrootone.podu.dev').replace(/\/+$/, '');
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  return cleanRel ? `${cleanBase}/${cleanRel}` : `${cleanBase}/`;
}

export function resolveWebAssetUrl(rawUrl = '', { prefix = './', siteOrigin = '', absolute = false } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  const relPath = clean.replace(/^\/+/, '');
  if (absolute) return resolveCanonicalUrl(siteOrigin, relPath);
  return `${prefix}${relPath}`;
}

export function buildResponsiveImageAttrs(rawUrl = '', { eager = false } = {}) {
  const clean = String(rawUrl || '').trim();
  const driveMatch = clean.match(/^(https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+)(?:=[^?#]*)?$/i);
  if (!driveMatch) return { src: clean, srcset: '', sizes: '' };
  const base = driveMatch[1];
  if (eager) {
    return {
      src: `${base}=w640-rw`,
      srcset: `${base}=w640-rw 640w, ${base}=w1080-rj 1080w`,
      sizes: '(min-width: 960px) 760px, 100vw'
    };
  }
  return {
    src: `${base}=w400-rw`,
    srcset: `${base}=w400-rw 400w, ${base}=w640-rw 640w`,
    sizes: '(min-width: 960px) 220px, 112px'
  };
}

export function extractInstagramReelEmbedUrl(rawUrl = '') {
  const match = String(rawUrl || '').match(/https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  return match ? `https://www.instagram.com/reel/${match[1]}/embed/` : '';
}

export function normalizeAdsenseClient(raw = '') {
  const clean = String(raw || '').trim();
  const digitsMatch = clean.match(/(\d{10,20})/);
  if (!digitsMatch) return '';
  return { client: `ca-pub-${digitsMatch[1]}`, pubId: `pub-${digitsMatch[1]}` };
}

export function normalizeGa4MeasurementId(raw = '') {
  const clean = String(raw || '').trim().toUpperCase();
  return /^G-[A-Z0-9]{6,16}$/.test(clean) ? clean : '';
}

export function normalizeGscVerification(raw = '') {
  const clean = String(raw || '').trim();
  const metaMatch = clean.match(/content=["']([A-Za-z0-9_-]{12,128})["']/i);
  if (metaMatch) return metaMatch[1];
  return /^[A-Za-z0-9_-]{12,128}$/.test(clean) ? clean : '';
}

export function injectNoIndexTag(html) {
  if (/name=["']robots["']/i.test(html)) return html;
  return html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="robots" content="noindex,nofollow">');
}

const BARE_HIGHLIGHT_LABEL_RE = /^(?:key\s+takeaways?|key\s+highlights?|highlights?|takeaways?|summary|quick\s+summary|in\s+short|ముఖ్యాంశాలు|ప్రధాన\s+అంశాలు)\s*:?\s*$/i;

export function filterHighlightItems(highlights = []) {
  if (!Array.isArray(highlights)) return [];
  return highlights
    .map(item => String(item ?? '').trim())
    .filter(item => {
      if (!item) return false;
      const normalized = item.replace(/^[\s•\-\*·]+/, '').trim();
      if (!normalized) return false;
      return !BARE_HIGHLIGHT_LABEL_RE.test(normalized);
    });
}

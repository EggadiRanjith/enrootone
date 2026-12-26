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

export function formatReadableIstDate(iso = '', lang = 'en') {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  try {
    return new Date(ms).toLocaleString(lang === 'te' ? 'te-IN' : 'en-IN', {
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

export function formatCompactEditionDate(lang = 'en') {
  try {
    return new Date().toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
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

export function channelPathSegment(channelId = 'telugu') {
  return channelId === 'india' ? 'in' : 'te';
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

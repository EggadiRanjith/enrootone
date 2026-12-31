import fs from 'node:fs/promises';
import path from 'node:path';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const LEAKED_HTML_RE = /<\/?(?:p|a|div|span|strong|em|br|img)\b|href=|data-type=|&(?:lt|gt|amp);/i;
const PLACEHOLDER_RE = /\b(?:undefined|null|NaN|Key appointment or person in news|Smit Machchhar|lorem ipsum|TBD|TODO)\b|\[INSERT/i;
const URL_IN_TEXT_RE = /https?:\/\/\S+/i;
const EMAIL_PII_RE = /\b[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+(?:com|in|org|net|gov|edu|co|info)\b/i;
const HYPE_EMOJI_RE = /[🔥😱🎉🥳🤯🤣😂💥👏😍🤩]/gu;
const ALL_EMOJI_RE = /\p{Extended_Pictographic}/gu;
const CARD_HASHTAG_RE = /(?:^|\s)#[A-Za-z\u0C00-\u0C7F]{2,}/;

export const MIN_SUMMARY_CHARS = 45;
export const MIN_SLIDE_BODY_CHARS = 300;
export const MIN_TOTAL_STORY_CHARS = 420;
export const MIN_COVER_HEADLINE_CHARS = 24;
export const MIN_COVER_SUMMARY_CHARS = 110;
export const MIN_COVER_INFO_CHARS = 130;

function readPngIhdrDims(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  if (!buf.subarray(0, 8).equals(PNG_MAGIC)) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function normGateTokens(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 2);
}

export function assessCoverInfo(cardData = {}) {
  const headline = String(cardData.headline || '').trim();
  const summary = String(cardData.summary || '').trim();
  const reasons = [];
  if (headline.length < MIN_COVER_HEADLINE_CHARS) {
    reasons.push(`Cover headline too short (<${MIN_COVER_HEADLINE_CHARS} chars)`);
  }
  if (summary.length < MIN_COVER_SUMMARY_CHARS) {
    reasons.push(`Cover summary too short (<${MIN_COVER_SUMMARY_CHARS} chars)`);
  }
  if (headline.length + summary.length < MIN_COVER_INFO_CHARS) {
    reasons.push(`Cover slide information insufficient (<${MIN_COVER_INFO_CHARS} headline + summary chars)`);
  }
  if (summary && !/[.!?।॥]$/.test(summary)) {
    reasons.push('Cover summary must end with a complete sentence');
  }
  if (headline && summary && headline.toLowerCase() === summary.toLowerCase()) {
    reasons.push('Cover summary duplicates headline');
  }
  return { passed: reasons.length === 0, reasons };
}

export function runQualityGate({ story, cardData, socialCaption, files = [], skipRender = false, constraints = null, mode = 'carousel', toneMode = '', firstComment = '', platformCaptions = null }) {
  const reasons = [];
  const isIncidentVideo = mode === 'video' && Boolean(story?.videoUrl);
  const minSlideChars = Number(constraints?.minSlideChars) || MIN_SLIDE_BODY_CHARS;
  const minTotalChars = Number(constraints?.minTotalChars) || MIN_TOTAL_STORY_CHARS;

  if (!cardData || typeof cardData !== 'object') {
    reasons.push('Missing cardData payload');
  } else {
    const headline = String(cardData.headline || '').trim();
    const summary = String(cardData.summary || '').trim();

    if (!isIncidentVideo) {
      reasons.push(...assessCoverInfo(cardData).reasons);
      if (headline.length < 15) reasons.push('Headline too short (<15 chars)');
      if (/\.\.\.$/.test(headline)) reasons.push('Headline ends with broken trailing "..."');
      if (summary.length < MIN_SUMMARY_CHARS) reasons.push(`Summary too short (<${MIN_SUMMARY_CHARS} chars)`);
    } else if (headline.length < 8) {
      reasons.push('Incident video headline too short (<8 chars)');
    }

    // Script consistency gate: a Telugu source story must not degrade into an English placeholder cover
    if (/[\u0C00-\u0C7F]/.test(story?.title || '') && !/[\u0C00-\u0C7F]/.test(headline)) {
      reasons.push('Telugu story must keep Telugu script in cover headline');
    }
    if (!isIncidentVideo && /[\u0C00-\u0C7F]/.test(story?.snippet || '') && !/[\u0C00-\u0C7F]/.test(summary)) {
      reasons.push('Telugu story must keep Telugu script in cover summary');
    }

    const slideCardText = [
      headline,
      summary,
      ...(Array.isArray(cardData.slides) ? cardData.slides.map(s => `${s.title} ${s.body}`) : [])
    ].join('\n');
    if (CARD_HASHTAG_RE.test(slideCardText)) {
      reasons.push('Inline #hashtag leaked inside cover/slide card copy');
    }

    const textToInspect = [
      headline,
      summary,
      socialCaption || '',
      ...(Array.isArray(cardData.slides) ? cardData.slides.map(s => `${s.title} ${s.body} ${s.caption}`) : [])
    ].join('\n');

    if (LEAKED_HTML_RE.test(textToInspect)) {
      reasons.push('Leaked HTML tag or raw entity detected in text');
    }
    if (PLACEHOLDER_RE.test(textToInspect)) {
      reasons.push('Placeholder or invalid token detected in text');
    }
    if (EMAIL_PII_RE.test(textToInspect)) {
      reasons.push('Raw email address leaked in publish copy');
    }
    if (/^\s*AUTO\s*$/i.test(String(cardData.imageUrl || ''))) {
      reasons.push('Unresolved "AUTO" image placeholder leaked into cardData');
    }

    const slides = Array.isArray(cardData.slides) ? cardData.slides : [];
    if (!isIncidentVideo) {
      if (slides.length < 1) {
        reasons.push('Carousel must have at least 2 total slides (cover + 1+ content slides)');
      }
      const sumTokens = normGateTokens(summary);
      let totalBodyChars = 0;
      for (let i = 0; i < slides.length; i++) {
        const s = slides[i];
        const bodyStr = String(s.body || '').trim();
        const bodyLen = bodyStr.length;
        totalBodyChars += bodyLen;
        if (bodyLen < minSlideChars) {
          reasons.push(`Slide ${i + 2} content insufficient (<${minSlideChars} chars, got ${bodyLen})`);
        }
        if (i === 0 && sumTokens.length >= 6) {
          const bodyTokens = new Set(normGateTokens(bodyStr.slice(0, summary.length + 80)));
          const common = sumTokens.filter(t => bodyTokens.has(t)).length;
          if (common / sumTokens.length >= 0.9 && bodyLen < 420) {
            reasons.push('Slide 2 repeats Cover summary without sufficient new context');
          }
        }
        if (/^\d{1,2}\s*[·•:\-]/.test(String(s.title || ''))) {
          reasons.push(`Slide ${i + 2} contains numbered prefix in title`);
        }
        if (cardData.imageUrl && s.imageUrl && s.imageUrl === cardData.imageUrl && s.imageTreatment !== 'continuity') {
          reasons.push(`Slide ${i + 2} duplicates Cover photo`);
        }
        if (i < slides.length - 1 && String(s.caption || '').trim() !== '') {
          reasons.push(`Slide ${i + 2} is not the last slide but has credits/caption`);
        }
      }
      if (slides.length >= 1 && totalBodyChars < minTotalChars) {
        reasons.push(`Total story content insufficient (<${minTotalChars} chars, got ${totalBodyChars})`);
      }

      const lastSlide = slides[slides.length - 1];
      if (lastSlide && !String(lastSlide.caption || '').toLowerCase().includes('credits')) {
        reasons.push('Final slide is missing Credits line');
      }
    }
  }

  const capStr = String(socialCaption || '').trim();
  const minCapLen = isIncidentVideo ? 15 : 55;
  if (!capStr || capStr.length < minCapLen) {
    reasons.push(`Social caption is missing or too short (<${minCapLen} chars)`);
  } else {
    if (URL_IN_TEXT_RE.test(capStr)) {
      reasons.push('Social caption contains raw URL (strip links before IG/FB posting)');
    }
    if (!/credits\s*:/i.test(capStr)) {
      reasons.push('Social caption missing Credits attribution line');
    }
    const tags = capStr.match(/#[A-Za-z0-9_\u0C00-\u0C7F]{2,}/g) || [];
    const minTags = isIncidentVideo ? 1 : 2;
    if (tags.length < minTags || tags.length > 10) {
      reasons.push(`Social caption hashtags out of bounds (got ${tags.length}, expect ${minTags}..10)`);
    }
    const emojiMatches = capStr.match(ALL_EMOJI_RE) || [];
    if (emojiMatches.length > 8) {
      reasons.push(`Excessive emoji flood in social caption (${emojiMatches.length} > 8)`);
    }
  }

  if (toneMode === 'STRICT_FACTUAL') {
    if (HYPE_EMOJI_RE.test(`${cardData?.headline || ''} ${socialCaption || ''}`)) {
      reasons.push('STRICT_FACTUAL safety gate: hype emojis not allowed on sensitive story');
    }
    if (String(firstComment || '').trim()) {
      reasons.push('STRICT_FACTUAL safety gate: engagement-bait firstComment must be empty');
    }
  }

  if (mode === 'video' && platformCaptions?.youtubeTitle) {
    const ytTitle = String(platformCaptions.youtubeTitle);
    if (ytTitle.length > 100 || /[<>]/.test(ytTitle)) {
      reasons.push(`YouTube Shorts title invalid (${ytTitle.length} chars, max 100, no < or >)`);
    }
  }

  const blockWordsRaw = String(process.env.GATE_BLOCK_WORDS || '').trim();
  if (blockWordsRaw) {
    const terms = blockWordsRaw.split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
    const haystack = `${story?.title || ''} ${cardData?.headline || ''} ${cardData?.summary || ''}`.toLowerCase();
    for (const term of terms) {
      if (haystack.includes(term)) reasons.push(`Blocked keyword matched: "${term}"`);
    }
  }

  if (!skipRender) {
    if (mode === 'video') {
      if (!Array.isArray(files) || files.length !== 1) {
        reasons.push(`Expected 1 rendered MP4 video clip, got ${files?.length || 0}`);
      } else {
        const f = files[0];
        const ftyp = Buffer.isBuffer(f?.buffer) && f.buffer.length >= 12
          ? f.buffer.subarray(4, 8).toString('ascii')
          : '';
        if (!Buffer.isBuffer(f?.buffer) || f.buffer.length < 30000) {
          reasons.push(`${f?.fileName || 'clip.mp4'} is corrupt or too small (<30 KB)`);
        } else if (ftyp !== 'ftyp') {
          reasons.push(`${f?.fileName || 'clip.mp4'} does not have a valid MP4 (ftyp) container header`);
        }
        if (typeof f?.durationSeconds === 'number' && f.durationSeconds < 3.0) {
          reasons.push(`Video clip shorter than Meta 3.0s minimum (${f.durationSeconds}s)`);
        }
      }
    } else if (!Array.isArray(files) || files.length < 2) {
      reasons.push(`Expected >= 2 rendered PNG files, got ${files?.length || 0}`);
    } else {
      for (const f of files) {
        if (!Buffer.isBuffer(f.buffer) || f.buffer.length < 15000) {
          reasons.push(`${f.fileName || 'slide.png'} is corrupt or too small (<15 KB)`);
          continue;
        }
        if (!f.buffer.subarray(0, 8).equals(PNG_MAGIC)) {
          reasons.push(`${f.fileName || 'slide.png'} does not have a valid PNG signature`);
          continue;
        }
        const dims = readPngIhdrDims(f.buffer);
        if (dims && (dims.width !== 1080 || dims.height !== 1350)) {
          reasons.push(`${f.fileName || 'slide.png'} invalid dimensions (${dims.width}x${dims.height}, expected 1080x1350)`);
        }
      }
    }
  }

  return {
    passed: reasons.length === 0,
    reasons
  };
}

export function shouldHoldForHumanApproval(polished, channel = null) {
  if (process.env.REQUIRE_APPROVAL === 'true') {
    return { hold: true, reason: 'REQUIRE_APPROVAL=true (manual gate enabled)' };
  }
  if (channel && channel.autoPostEnabled === false) {
    return { hold: true, reason: `autoPostEnabled=false for [${channel.id}] (safe testing mode)` };
  }
  if ((process.env.HOLD_SENSITIVE === 'true' || channel?.constraints?.holdSensitive === true) && polished?.toneMode === 'STRICT_FACTUAL') {
    return { hold: true, reason: 'holdSensitive enabled (sensitive/breaking beat queued for review)' };
  }
  return { hold: false, reason: '' };
}

export async function loadPendingQueue(pendingPath, retentionHours = 48) {
  try {
    const raw = await fs.readFile(pendingPath, 'utf8');
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const cutoff = Date.now() - retentionHours * 3600 * 1000;
    return arr.filter(item => (item.queuedAt || 0) >= cutoff).slice(0, 40);
  } catch (_) {
    return [];
  }
}

export async function savePendingQueue(pendingPath, items) {
  await fs.mkdir(path.dirname(pendingPath), { recursive: true });
  await fs.writeFile(pendingPath, JSON.stringify(items, null, 2) + '\n', 'utf8');
}

export function escapeTelegramHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildSheetUrl(sheetId) {
  const id = String(sheetId || '').trim();
  return id ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit` : '';
}

function buildGitHubRunUrl(env = process.env) {
  const srv = String(env?.GITHUB_SERVER_URL || '').trim();
  const repo = String(env?.GITHUB_REPOSITORY || '').trim();
  const runId = String(env?.GITHUB_RUN_ID || '').trim();
  if (!srv || !repo || !runId) return '';
  return `${srv}/${repo}/actions/runs/${encodeURIComponent(runId)}`;
}

function cleanTelegramLocation(raw = '') {
  const parts = String(raw || '').split(',').map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (!out.length || out[out.length - 1].toLowerCase() !== p.toLowerCase()) out.push(p);
  }
  return out.join(', ');
}

function truncateTelegramText(str = '', maxLen = 110) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function normalizeTelegramErrorKey(stage = '', errorMessage = '') {
  const s = String(stage || '').toLowerCase().trim();
  const m = String(errorMessage || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/\b[0-9a-f]{8,}\b/g, '<hex>')
    .replace(/\b\d{4,}\b/g, '<num>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return `${s}|${m}`;
}

function summarizeTelegramError(errStr = '') {
  const raw = String(errStr || 'Unknown error').replace(/\s+/g, ' ').trim();
  if (/exceeded the number of videos they may upload|uploadLimitExceeded/i.test(raw)) {
    return 'YouTube daily upload quota exceeded';
  }
  if (/session has expired|error validating access token|invalid_grant|unauthorized|token/i.test(raw)) {
    return truncateTelegramText(raw, 110);
  }
  if (/tofu|font|glyph|blank|cors/i.test(raw)) {
    return truncateTelegramText(raw, 110);
  }
  return truncateTelegramText(raw, 110);
}

export function buildTelegramInlineKeyboard(buttons = [], { perRow = 2 } = {}) {
  const valid = (Array.isArray(buttons) ? buttons : [])
    .filter(b => b && b.text && /^https?:\/\//i.test(String(b.url || '').trim()))
    .map(b => ({ text: String(b.text).slice(0, 48), url: String(b.url).trim() }));
  if (!valid.length) return null;
  const cols = Math.max(1, Math.min(3, Number(perRow) || 2));
  const rows = [];
  for (let i = 0; i < valid.length; i += cols) {
    rows.push(valid.slice(i, i + cols));
  }
  return { inline_keyboard: rows };
}

function resolveTelegramSendConfig(optsOrEnv) {
  const raw = optsOrEnv || process.env;
  const hasExplicitEnv = raw && typeof raw === 'object' && 'env' in raw;
  const env = hasExplicitEnv ? (raw.env || process.env) : (
    (raw && ('TELEGRAM_BOT_TOKEN' in raw || 'TELEGRAM_CHAT_ID' in raw || 'GITHUB_RUN_ID' in raw))
      ? raw
      : process.env
  );
  const parseMode = hasExplicitEnv && 'parseMode' in raw ? raw.parseMode : (raw?.parseMode ?? 'HTML');
  const replyMarkup = raw?.replyMarkup || null;
  const disableNotification = Boolean(raw?.disableNotification);
  return { env, parseMode, replyMarkup, disableNotification };
}

export async function sendTelegramMessageResult(text, optsOrEnv = process.env) {
  const { env, parseMode, replyMarkup, disableNotification } = resolveTelegramSendConfig(optsOrEnv);
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  const bodyText = String(text || '').trim().slice(0, 3900);
  if (!botToken || !chatId || !bodyText) return { ok: false, messageId: null };

  const payload = {
    chat_id: chatId,
    text: bodyText,
    disable_web_page_preview: true
  };
  if (parseMode) payload.parse_mode = parseMode;
  if (replyMarkup) payload.reply_markup = replyMarkup;
  if (disableNotification) payload.disable_notification = true;

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) return { ok: false, messageId: null };
    try {
      const json = await res.json();
      const messageId = json?.result?.message_id ?? null;
      return { ok: true, messageId };
    } catch (_) {
      return { ok: true, messageId: null };
    }
  } catch (_) {
    return { ok: false, messageId: null };
  }
}

export async function sendTelegramMessage(text, optsOrEnv = process.env) {
  const res = await sendTelegramMessageResult(text, optsOrEnv);
  return res.ok;
}

export async function editTelegramMessage(messageId, text, optsOrEnv = process.env) {
  const { env, parseMode, replyMarkup } = resolveTelegramSendConfig(optsOrEnv);
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  const bodyText = String(text || '').trim().slice(0, 3900);
  if (!botToken || !chatId || !messageId || !bodyText) return false;

  const payload = {
    chat_id: chatId,
    message_id: messageId,
    text: bodyText,
    disable_web_page_preview: true
  };
  if (parseMode) payload.parse_mode = parseMode;
  if (replyMarkup) payload.reply_markup = replyMarkup;

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/editMessageText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function pinTelegramMessage(messageId, env = process.env, { disableNotification = true } = {}) {
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId || !messageId) return false;

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/pinChatMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        disable_notification: Boolean(disableNotification)
      }),
      signal: AbortSignal.timeout(10000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function sendTelegramPhoto({
  photoBuffer,
  caption = '',
  parseMode = 'HTML',
  replyMarkup = null,
  disableNotification = false
} = {}, env = process.env) {
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return false;

  if (!Buffer.isBuffer(photoBuffer) || photoBuffer.length < 1000) {
    return sendTelegramMessage(caption, { env, parseMode, replyMarkup, disableNotification });
  }

  try {
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('photo', new Blob([photoBuffer], { type: 'image/png' }), 'cover.png');
    if (caption) form.append('caption', String(caption).slice(0, 1020));
    if (parseMode) form.append('parse_mode', parseMode);
    if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
    if (disableNotification) form.append('disable_notification', 'true');

    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendPhoto`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(18000)
    });
    if (res.ok) return true;
  } catch (_) {}

  return sendTelegramMessage(caption, { env, parseMode, replyMarkup, disableNotification });
}

export async function notifyTelegramApproval({ story, preset, cardData, holdReason, channel = null }) {
  const summaryLine = cardData?.summary ? truncateTelegramText(cardData.summary, 180) : '';
  const msg = [
    `⏳ <b>EnrootOne Hold</b> [<code>${escapeTelegramHtml(story.id)}</code>]`,
    `<b>${escapeTelegramHtml(truncateTelegramText(cardData?.headline || story?.title || '', 110))}</b>`,
    `<b>Reason:</b> ${escapeTelegramHtml(holdReason)} · ${escapeTelegramHtml(preset.id)} (${1 + (cardData?.slides?.length || 0)} slides)`,
    summaryLine ? `<blockquote expandable>${escapeTelegramHtml(summaryLine)}</blockquote>` : '',
    `Approve: <code>approve_id=${escapeTelegramHtml(story.id)}</code>`
  ].filter(Boolean).join('\n');

  const sheetUrl = buildSheetUrl(channel?.sheetId);
  const replyMarkup = buildTelegramInlineKeyboard([
    story?.link && /^https?:\/\//i.test(story.link) ? { text: '📰 Source', url: story.link } : null,
    sheetUrl ? { text: '📄 Open Sheet', url: sheetUrl } : null
  ], { perRow: 2 });
  return sendTelegramMessage(msg, { env: process.env, parseMode: 'HTML', replyMarkup, disableNotification: false });
}

export async function notifyTelegramPublished({
  channel = null,
  mode = 'carousel',
  story = null,
  headline = '',
  platforms = '',
  liveLinks = '',
  igUrl = '',
  fbUrl = '',
  ytUrl = '',
  storyPublished = false,
  commentsPosted = 0,
  locationDisplay = '',
  abVariant = '',
  sheetUrl = '',
  photoBuffer = null,
  includeSheetButton = false,
  disableNotification = true
} = {}) {
  const brand = channel?.id === 'india' ? 'INDIA' : (channel?.id === 'telugu' ? 'TELUGU' : (channel?.postingBrand || 'ENROOTONE').toUpperCase());
  const modeLabel = mode === 'video' ? 'VIDEO REEL/SHORT' : 'CAROUSEL LIVE';
  const titleText = escapeTelegramHtml(truncateTelegramText(headline || story?.title || story?.id || '', 110));
  const locStr = cleanTelegramLocation(locationDisplay || story?.sheetLocation || '');
  const abStr = String(abVariant || '').trim();

  const ticks = [];
  if (igUrl || /\bIG\b/.test(platforms)) ticks.push('IG ✓');
  if (storyPublished) ticks.push('Story ✓');
  if (fbUrl || /\bFB\b/.test(platforms)) ticks.push('FB ✓');
  if (ytUrl || /\bYT\b/.test(platforms)) ticks.push('YT ✓');
  if (Number(commentsPosted) > 0) ticks.push(`Comments:${commentsPosted}`);

  const metaParts = [
    ticks.length ? `<code>${escapeTelegramHtml(ticks.join(' · '))}</code>` : '',
    locStr ? `📍 ${escapeTelegramHtml(locStr)}` : '',
    abStr ? `AB:${escapeTelegramHtml(abStr)}` : ''
  ].filter(Boolean);

  const resolvedSheetUrl = includeSheetButton ? (sheetUrl || buildSheetUrl(channel?.sheetId)) : '';
  const replyMarkup = buildTelegramInlineKeyboard([
    igUrl ? { text: '📸 Instagram', url: igUrl } : null,
    fbUrl ? { text: '📘 Facebook', url: fbUrl } : null,
    ytUrl ? { text: '▶️ YouTube', url: ytUrl } : null,
    resolvedSheetUrl ? { text: '📄 Open Sheet', url: resolvedSheetUrl } : null
  ], { perRow: 2 });

  const lines = [
    `✓ <b>EnrootOne ${escapeTelegramHtml(brand)} · ${modeLabel}</b>`,
    titleText,
    metaParts.length ? metaParts.join(' · ') : '',
    (!igUrl && !fbUrl && !ytUrl && liveLinks) ? escapeTelegramHtml(liveLinks) : ''
  ].filter(Boolean);

  const caption = lines.join('\n');
  if (photoBuffer) {
    return sendTelegramPhoto({
      photoBuffer,
      caption,
      parseMode: 'HTML',
      replyMarkup,
      disableNotification
    }, process.env);
  }
  return sendTelegramMessage(caption, { env: process.env, parseMode: 'HTML', replyMarkup, disableNotification });
}

function buildTelegramErrorPayload({
  channel = null,
  mode = 'carousel',
  stage = 'publish',
  story = null,
  storyIds = [],
  count = 1,
  errorMessage = '',
  env = process.env
} = {}) {
  const brand = channel?.postingBrand || channel?.id || 'EnrootOne';
  const errStr = String(errorMessage || 'Unknown error').trim().slice(0, 600);
  const summary = summarizeTelegramError(errStr);
  const isTokenErr = /token|oauth|expired|session|invalid_grant|permission|unauthorized/i.test(errStr);
  const isRenderGateErr = /tofu|font|glyph|blank|cors/i.test(errStr);
  const repeatBadge = count > 1 ? ` <b>(×${count})</b>` : '';
  const header = isTokenErr
    ? `🔑 <b>EnrootOne ${escapeTelegramHtml(brand)} · TOKEN / AUTH ALERT</b> (${escapeTelegramHtml(mode)})${repeatBadge}`
    : (isRenderGateErr
      ? `🎨 <b>EnrootOne ${escapeTelegramHtml(brand)} · RENDER / TOFU GATE BLOCKED</b> (${escapeTelegramHtml(mode)})${repeatBadge}`
      : `🚨 <b>EnrootOne ${escapeTelegramHtml(brand)} · ERROR</b> (${escapeTelegramHtml(mode)})${repeatBadge}`);

  const ids = Array.from(new Set([
    ...(Array.isArray(storyIds) ? storyIds : []),
    story?.id || ''
  ].filter(Boolean)));
  const storyLine = count > 1 && ids.length > 1
    ? `<b>Stories:</b> ${count} affected (<code>${escapeTelegramHtml(ids.slice(0, 5).join(', '))}${ids.length > 5 ? ', …' : ''}</code>)`
    : (story?.title || story?.id
      ? `<b>Story:</b> ${escapeTelegramHtml(truncateTelegramText(story.title || '', 90))} [<code>${escapeTelegramHtml(story.id || '')}</code>]`
      : '');

  const showExpandable = errStr.length > summary.length || (count > 1 && ids.length > 1);
  const rawBlock = showExpandable
    ? `<blockquote expandable><code>${escapeTelegramHtml(errStr)}</code>${ids.length > 5 ? `\nIDs: <code>${escapeTelegramHtml(ids.slice(0, 20).join(', '))}</code>` : ''}</blockquote>`
    : `<code>${escapeTelegramHtml(errStr)}</code>`;

  const lines = [
    header,
    `<b>Stage:</b> ${escapeTelegramHtml(stage)} · <b>${escapeTelegramHtml(summary)}</b>`,
    storyLine,
    rawBlock
  ].filter(Boolean);

  const runUrl = buildGitHubRunUrl(env);
  const sheetUrl = buildSheetUrl(channel?.sheetId);
  const replyMarkup = buildTelegramInlineKeyboard([
    runUrl ? { text: '🔁 View Run', url: runUrl } : null,
    sheetUrl ? { text: '📄 Open Sheet', url: sheetUrl } : null
  ], { perRow: 2 });

  return { text: lines.join('\n'), replyMarkup };
}

export async function upsertTelegramErrorAlert({
  channel = null,
  mode = 'carousel',
  stage = 'publish',
  story = null,
  storyIds = [],
  count = 1,
  errorMessage = '',
  editMessageId = null,
  pin = undefined,
  env = process.env
} = {}) {
  const { text, replyMarkup } = buildTelegramErrorPayload({
    channel,
    mode,
    stage,
    story,
    storyIds,
    count,
    errorMessage,
    env
  });

  if (editMessageId) {
    const edited = await editTelegramMessage(editMessageId, text, { env, parseMode: 'HTML', replyMarkup });
    if (edited) return { ok: true, messageId: editMessageId, pinned: false };
  }

  const res = await sendTelegramMessageResult(text, {
    env,
    parseMode: 'HTML',
    replyMarkup,
    disableNotification: false
  });
  const shouldPin = pin === undefined ? env?.TELEGRAM_PIN_ERRORS !== 'false' : Boolean(pin);
  let pinned = false;
  if (res.ok && res.messageId && shouldPin) {
    pinned = await pinTelegramMessage(res.messageId, env, { disableNotification: true });
  }
  return { ok: res.ok, messageId: res.messageId, pinned };
}

export async function notifyTelegramError(opts = {}) {
  const res = await upsertTelegramErrorAlert(opts);
  return res.ok;
}

export async function upsertTelegramRunSummary({
  channel = null,
  mode = 'video',
  status = 'RUNNING',
  liveCount = 0,
  failedCount = 0,
  heldCount = 0,
  skippedCount = 0,
  igCount = 0,
  fbCount = 0,
  ytCount = 0,
  topError = '',
  topErrorCount = 0,
  editMessageId = null,
  env = process.env
} = {}) {
  const brand = channel?.id === 'india' ? 'INDIA' : (channel?.id === 'telugu' ? 'TELUGU' : (channel?.postingBrand || 'ENROOTONE').toUpperCase());
  const modeIcon = mode === 'video' ? '🎬' : '📰';
  const modeLabel = mode === 'video' ? 'VIDEO' : 'CAROUSEL';
  const stateLabel = status === 'DONE'
    ? (failedCount > 0 ? 'DONE · HAS ERRORS' : 'DONE')
    : 'RUNNING…';

  const counts = [
    `<b>${liveCount}</b> live`,
    failedCount > 0 ? `<b>${failedCount}</b> err` : '',
    heldCount > 0 ? `<b>${heldCount}</b> held` : '',
    skippedCount > 0 ? `${skippedCount} skip` : ''
  ].filter(Boolean).join(' · ');

  const platParts = [`IG✓${igCount}`, `FB✓${fbCount}`];
  if (mode === 'video' || ytCount > 0) platParts.push(`YT✓${ytCount}`);

  const lines = [
    `${modeIcon} <b>${escapeTelegramHtml(brand)} ${modeLabel}</b> · ${stateLabel}`,
    `${counts} · <code>${platParts.join(' ')}</code>`
  ];
  if (topError) {
    const suffix = topErrorCount > 1 ? ` (×${topErrorCount})` : '';
    lines.push(`⚠️ ${escapeTelegramHtml(summarizeTelegramError(topError))}${suffix}`);
  }

  const runUrl = buildGitHubRunUrl(env);
  const sheetUrl = buildSheetUrl(channel?.sheetId);
  const replyMarkup = buildTelegramInlineKeyboard([
    runUrl ? { text: '🔁 View Run', url: runUrl } : null,
    sheetUrl ? { text: '📄 Open Sheet', url: sheetUrl } : null
  ], { perRow: 2 });

  const text = lines.join('\n');
  if (editMessageId) {
    const edited = await editTelegramMessage(editMessageId, text, { env, parseMode: 'HTML', replyMarkup });
    if (edited) return { ok: true, messageId: editMessageId };
  }
  const res = await sendTelegramMessageResult(text, {
    env,
    parseMode: 'HTML',
    replyMarkup,
    disableNotification: true
  });
  return { ok: res.ok, messageId: res.messageId };
}

export async function notifyTelegramEmptyQueue({ channel = null, mode = 'carousel' } = {}, env = process.env) {
  const brand = channel?.id === 'india' ? 'INDIA' : (channel?.id === 'telugu' ? 'TELUGU' : (channel?.postingBrand || 'ENROOTONE'));
  const sheetUrl = buildSheetUrl(channel?.sheetId);
  const replyMarkup = buildTelegramInlineKeyboard([
    sheetUrl ? { text: '📄 Open Sheet', url: sheetUrl } : null
  ], { perRow: 2 });
  const msg = [
    `🟡 <b>EnrootOne ${escapeTelegramHtml(brand)} · Queue Empty (${escapeTelegramHtml(mode)})</b>`,
    'No <code>READY</code> stories waiting in <code>Sheet1</code> — check Gemini Scheduler.'
  ].join('\n');
  return sendTelegramMessage(msg, { env, parseMode: 'HTML', replyMarkup, disableNotification: true });
}

function fmtSummaryLine(label, metricObj, { unit = 'views', isReach = false, extra = '' } = {}) {
  const f = metricObj || {};
  const val = isReach ? f.medianReach : f.medianViews;
  const count = Number(f.count || 0);
  const unavail = Number(f.unavailableCount || 0);
  const zeros = Number(isReach ? f.zeroReachCount : f.zeroViewsCount) || 0;

  if (count === 0 && unavail === 0) {
    return `• ${label}: No posts in window`;
  }
  if ((val === null || val === undefined) && unavail > 0) {
    return `• ${label} (${count} posts): Metrics unavailable (${unavail} API error)`;
  }

  const parts = [`<b>${Math.round(Number(val || 0))}</b> median ${unit}`];
  if (extra) parts.push(escapeTelegramHtml(extra));
  if (zeros > 0) parts.push(`${zeros} zero-${unit}`);
  if (unavail > 0) parts.push(`${unavail} unavailable`);
  return `• ${label} (${count} ${count === 1 ? 'post' : 'posts'}): ${parts.join(' · ')}`;
}

export async function notifyTelegramNightlySummary(snapshot = {}, env = process.env) {
  const days = snapshot.windowDays ? `${snapshot.windowDays}d` : (snapshot.scanMode || 'daily');
  const lines = [`📊 <b>EnrootOne Daily Growth Report (${escapeTelegramHtml(days)})</b>`];
  const tokenIssues = [];

  for (const [chId, ch] of Object.entries(snapshot.channels || {})) {
    const f = ch.formats || {};
    const acc = ch.accounts || {};
    const badge = chId === 'india' ? '🔵 INDIA' : '🔴 TELUGU';
    const igF = acc.instagramFollowers ?? ch.meta?.instagram?.profile?.followers_count ?? '—';
    const fbF = acc.facebookFollowers ?? ch.meta?.facebook?.pageInfo?.followers_count ?? '—';
    const ytS = acc.youtubeSubscribers ?? ch.youtube?.subscribers ?? '—';
    lines.push('', `<b>${badge}</b> · IG <b>${igF}</b> · FB <b>${fbF}</b> · YT <b>${ytS}</b>`);

    const igReelEng = [
      Number(f.ig_reel?.totalSaved) > 0 ? `${f.ig_reel.totalSaved} saves` : '',
      Number(f.ig_reel?.totalShares) > 0 ? `${f.ig_reel.totalShares} shares` : ''
    ].filter(Boolean).join(' · ');
    lines.push(fmtSummaryLine('IG Reels', f.ig_reel, { unit: 'views', extra: igReelEng }));

    const igCarEng = [
      Number(f.ig_carousel?.totalSaved) > 0 ? `${f.ig_carousel.totalSaved} saves` : '',
      Number(f.ig_carousel?.totalShares) > 0 ? `${f.ig_carousel.totalShares} shares` : ''
    ].filter(Boolean).join(' · ');
    lines.push(fmtSummaryLine('IG Carousels', f.ig_carousel, { unit: 'reach', isReach: true, extra: igCarEng }));

    const fbWatch = Number.isFinite(Number(f.fb_reel?.medianAvgWatchMs)) && Number(f.fb_reel.medianAvgWatchMs) > 0
      ? `${(Number(f.fb_reel.medianAvgWatchMs) / 1000).toFixed(1)}s watch`
      : '';
    lines.push(fmtSummaryLine('FB Reels', f.fb_reel, { unit: 'views', extra: fbWatch }));

    if (ch.youtube?.configured === false) {
      lines.push('• YT Shorts: Not configured yet');
    } else if (ch.youtube?.status === 'unavailable') {
      lines.push('• YT Shorts: Unavailable (check YT token/scopes)');
    } else {
      const ytRet = Number.isFinite(Number(f.yt_short?.medianAvgPctViewed)) && Number(f.yt_short.medianAvgPctViewed) > 0
        ? `${Math.round(Number(f.yt_short.medianAvgPctViewed))}% watched`
        : '';
      lines.push(fmtSummaryLine('YT Shorts', f.yt_short, { unit: 'views', extra: ytRet }));
    }

    if (ch.topPost?.title) {
      const safeTitle = escapeTelegramHtml(truncateTelegramText(ch.topPost.title, 48));
      const linkedTitle = ch.topPost.permalink && /^https?:\/\//i.test(ch.topPost.permalink)
        ? `<a href="${escapeTelegramHtml(ch.topPost.permalink)}">${safeTitle}</a>`
        : `"${safeTitle}"`;
      lines.push(`🏆 ${linkedTitle} (<b>${ch.topPost.views}</b>)`);
    }

    const carQ = ch.queue?.carouselReadyCount;
    const vidQ = ch.queue?.videoReadyCount;
    if (carQ !== undefined || vidQ !== undefined) {
      lines.push(`📥 READY: <b>${carQ || 0}</b> Carousels · <b>${vidQ || 0}</b> Videos`);
    } else {
      lines.push(`📥 READY: <b>${ch.queue?.readyCandidates?.length ?? 0}</b> stories`);
    }

    if (ch.meta?.tokenHealth?.isExpiringSoon) {
      tokenIssues.push(`${chId} Meta Token expires in ${ch.meta.tokenHealth.daysRemaining}d — refresh soon!`);
    }
    const metaErrs = [
      ...(ch.meta?.facebook?.errors || []).map(e => `${chId} FB: ${e}`),
      ...(ch.meta?.instagram?.errors || []).map(e => `${chId} IG: ${e}`)
    ];
    if (ch.youtube?.status === 'unavailable' && ch.youtube?.error) {
      metaErrs.push(`${chId} YT: ${ch.youtube.error}`);
    }
    tokenIssues.push(...metaErrs.slice(0, 3));
  }

  if (tokenIssues.length) {
    lines.push('', `⚠️ <b>API / Token Warnings (${tokenIssues.length}):</b>`);
    const body = tokenIssues.slice(0, 6).map(w => `• <code>${escapeTelegramHtml(truncateTelegramText(w, 120))}</code>`).join('\n');
    lines.push(tokenIssues.length > 1 ? `<blockquote expandable>${body}</blockquote>` : body);
  } else {
    lines.push('', '✅ <i>All connected APIs &amp; tokens healthy</i>');
  }

  const runUrl = buildGitHubRunUrl(env);
  const replyMarkup = buildTelegramInlineKeyboard([
    runUrl ? { text: '📊 Insights Run', url: runUrl } : null
  ], { perRow: 2 });
  return sendTelegramMessage(lines.join('\n'), { env, parseMode: 'HTML', replyMarkup, disableNotification: true });
}

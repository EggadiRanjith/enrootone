import fs from 'node:fs/promises';
import path from 'node:path';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const LEAKED_HTML_RE = /<\/?(?:p|a|div|span|strong|em|br|img)\b|href=|data-type=|&(?:lt|gt|amp);/i;
const PLACEHOLDER_RE = /\b(?:undefined|null|NaN|Key appointment or person in news|Smit Machchhar|lorem ipsum|TBD|TODO)\b|\[INSERT/i;
const URL_IN_TEXT_RE = /https?:\/\/\S+/i;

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

export function runQualityGate({ story, cardData, socialCaption, files = [], skipRender = false, constraints = null, mode = 'carousel' }) {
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

export async function sendTelegramMessage(text, env = process.env) {
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  const bodyText = String(text || '').trim().slice(0, 3900);
  if (!botToken || !chatId || !bodyText) return false;

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: bodyText,
        disable_web_page_preview: true
      }),
      signal: AbortSignal.timeout(12000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function notifyTelegramApproval({ story, preset, cardData, socialCaption, holdReason }) {
  const msg = [
    `⏳ EnrootOne Gatekeeper Hold [${story.id}]`,
    `Reason: ${holdReason}`,
    `Template: ${preset.id} (${preset.name}) | Slides: ${1 + (cardData?.slides?.length || 0)}`,
    '',
    `Headline: ${cardData?.headline || story?.title || ''}`,
    `Summary: ${cardData?.summary || ''}`,
    '',
    `Approve in GitHub Actions (approve_id=${story.id}) or run:`,
    `node scripts/autopost.mjs --approve=${story.id}`
  ].join('\n');
  return sendTelegramMessage(msg);
}

export async function notifyTelegramPublished({
  channel = null,
  mode = 'carousel',
  story = null,
  headline = '',
  platforms = '',
  liveLinks = '',
  locationDisplay = '',
  abVariant = ''
} = {}) {
  const brand = channel?.postingBrand || channel?.id || 'EnrootOne';
  const modeLabel = mode === 'video' ? 'VIDEO REEL/SHORT' : 'CAROUSEL';
  const titleText = String(headline || story?.title || story?.id || '').trim().slice(0, 180);
  const metaParts = [
    platforms || modeLabel,
    locationDisplay || story?.sheetLocation || '',
    abVariant ? `AB:${abVariant}` : ''
  ].filter(Boolean);

  const lines = [
    `✅ EnrootOne ${brand} | ${modeLabel} LIVE`,
    titleText,
    metaParts.length ? metaParts.join(' · ') : '',
    liveLinks ? `Links: ${liveLinks}` : ''
  ].filter(Boolean);
  return sendTelegramMessage(lines.join('\n'));
}

export async function notifyTelegramError({
  channel = null,
  mode = 'carousel',
  stage = 'publish',
  story = null,
  errorMessage = ''
} = {}) {
  const brand = channel?.postingBrand || channel?.id || 'EnrootOne';
  const errStr = String(errorMessage || 'Unknown error').trim().slice(0, 500);
  const isTokenErr = /token|oauth|expired|session|invalid_grant|permission|unauthorized/i.test(errStr);
  const header = isTokenErr
    ? `🔑 EnrootOne ${brand} | TOKEN / AUTH ALERT (${mode})`
    : `🚨 EnrootOne ${brand} | ERROR (${mode})`;
  const storyLine = story?.title || story?.id
    ? `Story: ${String(story.title || '').slice(0, 140)} [${story.id || ''}]`
    : '';
  const lines = [
    header,
    `Stage: ${stage}`,
    storyLine,
    `Details: ${errStr}`
  ].filter(Boolean);
  return sendTelegramMessage(lines.join('\n'));
}

export async function notifyTelegramNightlySummary(snapshot = {}, env = process.env) {
  const lines = [`🌙 EnrootOne Nightly Sync (${snapshot.scanMode || 'daily'})`];
  const tokenIssues = [];

  for (const [chId, ch] of Object.entries(snapshot.channels || {})) {
    const f = ch.formats || {};
    const reelMed = f.ig_reel?.medianViews ?? 'N/A';
    const carMed = f.ig_carousel?.medianReach ?? 'N/A';
    const fbMed = f.fb_reel?.medianViews ?? 'N/A';
    const ytViews = f.yt_short?.medianViews ?? 'N/A';
    const queued = ch.queue?.readyCandidates?.length ?? 0;
    lines.push(`[${chId}] IG Reel=${reelMed} | Carousel=${carMed} | FB=${fbMed} | YT=${ytViews} | READY=${queued}`);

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
    lines.push('', `⚠️ API/Token warnings (${tokenIssues.length}):`, ...tokenIssues.slice(0, 4));
  }
  return sendTelegramMessage(lines.join('\n'), env);
}

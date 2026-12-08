import fs from 'node:fs/promises';
import path from 'node:path';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const LEAKED_HTML_RE = /<\/?(?:p|a|div|span|strong|em|br|img)\b|href=|data-type=|&(?:lt|gt|amp);/i;
const PLACEHOLDER_RE = /\b(?:undefined|null|NaN|Key appointment or person in news|Smit Machchhar|lorem ipsum)\b/i;

export const MIN_SUMMARY_CHARS = 45;
export const MIN_SLIDE_BODY_CHARS = 300;
export const MIN_TOTAL_STORY_CHARS = 420;
export const MIN_COVER_HEADLINE_CHARS = 24;
export const MIN_COVER_SUMMARY_CHARS = 110;
export const MIN_COVER_INFO_CHARS = 130;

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
  return { passed: reasons.length === 0, reasons };
}

export function runQualityGate({ story, cardData, socialCaption, files = [], skipRender = false, constraints = null }) {
  const reasons = [];
  const minSlideChars = Number(constraints?.minSlideChars) || MIN_SLIDE_BODY_CHARS;
  const minTotalChars = Number(constraints?.minTotalChars) || MIN_TOTAL_STORY_CHARS;

  if (!cardData || typeof cardData !== 'object') {
    reasons.push('Missing cardData payload');
  } else {
    const headline = String(cardData.headline || '').trim();
    const summary = String(cardData.summary || '').trim();

    reasons.push(...assessCoverInfo(cardData).reasons);

    if (headline.length < 15) reasons.push('Headline too short (<15 chars)');
    if (summary.length < MIN_SUMMARY_CHARS) reasons.push(`Summary too short (<${MIN_SUMMARY_CHARS} chars)`);
    if (headline.toLowerCase() === summary.toLowerCase()) reasons.push('Summary duplicates headline');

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

    const slides = Array.isArray(cardData.slides) ? cardData.slides : [];
    if (slides.length < 1) {
      reasons.push('Carousel must have at least 2 total slides (cover + 1+ content slides)');
    }
    let totalBodyChars = 0;
    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      const bodyLen = String(s.body || '').trim().length;
      totalBodyChars += bodyLen;
      if (bodyLen < minSlideChars) {
        reasons.push(`Slide ${i + 2} content insufficient (<${minSlideChars} chars, got ${bodyLen})`);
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

  if (!socialCaption || String(socialCaption).trim().length < 25) {
    reasons.push('Social caption is missing or too short');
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
    if (!Array.isArray(files) || files.length < 2) {
      reasons.push(`Expected >= 2 rendered PNG files, got ${files?.length || 0}`);
    } else {
      for (const f of files) {
        if (!Buffer.isBuffer(f.buffer) || f.buffer.length < 15000) {
          reasons.push(`${f.fileName || 'slide.png'} is corrupt or too small (<15 KB)`);
          continue;
        }
        if (!f.buffer.subarray(0, 8).equals(PNG_MAGIC)) {
          reasons.push(`${f.fileName || 'slide.png'} does not have a valid PNG signature`);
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

export async function notifyTelegramApproval({ story, preset, cardData, socialCaption, holdReason }) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!botToken || !chatId) return false;

  const msg = [
    `EnrootOne Gatekeeper Hold [${story.id}]`,
    `Reason: ${holdReason}`,
    `Template: ${preset.id} (${preset.name}) | Slides: ${1 + cardData.slides.length}`,
    '',
    `Headline: ${cardData.headline}`,
    `Summary: ${cardData.summary}`,
    '',
    `Approve in GitHub Actions (approve_id=${story.id}) or run:`,
    `node scripts/autopost.mjs --approve=${story.id}`
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: msg.slice(0, 3900) }),
      signal: AbortSignal.timeout(12000)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

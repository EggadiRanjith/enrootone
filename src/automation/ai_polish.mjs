import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const SENSITIVE_RE = /\b(accident|crash|dead|death|killed|murder|suicide|arrest|raid|nipah|virus|outbreak|flood|cyclone|court|verdict|bail|riot|fire|curfew)\b|(?:ప్రమాదం|మృతి|హత్య|ఆత్మహత్య|అరెస్ట్|నిపా|వరద|కోర్టు|అగ్ని)/i;
const ENGAGING_RE = /\b(scheme|welfare|scholarship|metro|inaugurat|launch|festival|temple|heritage|cricket|match|organ|jeevandan|job|recruitment|budget)\b|(?:పథకం|మెట్రో|శుభవార్త|పండుగ|ఆలయం|క్రికెట్|అవయవ|ఉద్యోగాలు)/i;

export function classifyTonePolicy(story, channel = null) {
  if (channel?.toneOverride === 'STRICT_FACTUAL') {
    return {
      mode: 'STRICT_FACTUAL',
      guidance: 'Strict dignified newsroom accuracy. Zero exaggeration or unverified claims.'
    };
  }
  const text = `${story.title || ''} ${story.snippet || ''}`;
  if (SENSITIVE_RE.test(text)) {
    return {
      mode: 'STRICT_FACTUAL',
      guidance: 'Strict dignified newsroom tone. Zero exaggeration or clickbait.'
    };
  }
  if (ENGAGING_RE.test(text)) {
    return {
      mode: 'ENGAGING_HUMAN',
      guidance: 'Warm citizen-first tone highlighting public benefit.'
    };
  }
  return {
    mode: 'CLEAR_EDITORIAL',
    guidance: 'Crisp modern newsroom clarity highlighting key takeaway.'
  };
}

export async function loadBrowserMatcherContext(repoRoot) {
  const ctx = {
    window: { location: { search: '' }, PRESSROOM_TEMPLATES: [] },
    document: { createElement: () => ({ getContext: () => ({}) }) },
    Intl,
    URLSearchParams,
    console
  };
  vm.createContext(ctx);
  for (const rel of [
    'src/engine/design_tokens.js',
    'src/engine/registry.js',
    'src/engine/renderer.js',
    'src/engine/matcher.js'
  ]) {
    const code = await fs.readFile(path.join(repoRoot, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    ENGINE: ctx.window.ENROOTONE_ENGINE || ctx.window.PRESSROOM_ENGINE,
    MATCHER: ctx.window.ENROOTONE_MATCHER,
    TEMPLATES: ctx.window.PRESSROOM_TEMPLATES
  };
}

function parseEnvLocationIds(env = process.env) {
  const raw = String(env?.META_LOCATION_IDS_JSON || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function buildDeterministicCaption(story, cardData, region, channel = null, MATCHER = null, isSensitive = false, locationSignals = null) {
  if (MATCHER?.buildSocialCaption) {
    return MATCHER.buildSocialCaption({ story, cardData, region, locationSignals, channel, isSensitive });
  }
  const creditPart = cardData.imageCredit ? ` | ${cardData.imageCredit}` : '';
  const postingBrand = channel?.postingBrand || channel?.brandName || 'enrootone.telugu.news';
  const tags = Array.isArray(channel?.baseHashtags) && channel.baseHashtags.length
    ? channel.baseHashtags.slice(0, 6).join(' ')
    : '#TeluguNews #Telangana #EnrootOne';
  return [
    cardData.headline,
    '',
    cardData.summary,
    '',
    `Credits: Source ${story.publisher || postingBrand}${creditPart}`,
    tags
  ].join('\n');
}

// Pure zero-API deterministic card & caption builder (Gemini Scheduler curates copy in Google Sheet)
export async function polishStoryWithSafeAI(story, media, repoRoot, channel = null) {
  const { MATCHER, TEMPLATES } = await loadBrowserMatcherContext(repoRoot);
  const preset = MATCHER.pickPreset(story, TEMPLATES, Boolean(media.imageUrl), channel);
  const cardData = MATCHER.buildCardDataForStory(story, media, channel);
  const region = MATCHER.detectRegion(story, channel);
  const tone = classifyTonePolicy(story, channel);
  const isSensitive = tone.mode === 'STRICT_FACTUAL';
  const envLocationIds = parseEnvLocationIds(process.env);
  const locationSignals = MATCHER?.detectLocationAndSignals
    ? MATCHER.detectLocationAndSignals({ story, cardData, region, channel, envLocationIds, isSensitive })
    : null;
  const platformCaptions = MATCHER?.buildPlatformCaptions
    ? MATCHER.buildPlatformCaptions({ story, cardData, region, locationSignals, channel, isSensitive })
    : null;
  const socialCaption = platformCaptions?.instagram
    || buildDeterministicCaption(story, cardData, region, channel, MATCHER, isSensitive, locationSignals);
  const fullStoryText = `${cardData.headline || ''} ${cardData.summary || ''} ${(cardData.slides || []).map(s => s.body || '').join(' ')}`;
  const isTelugu = /[\u0C00-\u0C7F]/.test(fullStoryText) || channel?.id === 'ts-ap';
  const fallbackQuestion = MATCHER?.pickBeatEngagement?.(fullStoryText, { isSensitive, isTelugu })?.commentQuestion || '';
  const firstComment = (story?.suppressFirstComment || isSensitive)
    ? ''
    : (String(story?.firstComment || '').trim() || fallbackQuestion);

  return {
    preset,
    cardData,
    socialCaption,
    platformCaptions,
    locationSignals,
    firstComment,
    aiUsed: false,
    toneMode: tone.mode,
    reason: 'Direct Sheet & deterministic layout (0 API tokens)'
  };
}

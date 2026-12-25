import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const SENSITIVE_RE = /\b(accident|crash|dead|death|killed|murder|suicide|arrest|raid|nipah|virus|viral fever|dengue|outbreak|hospitalized|rape|assault|blast|stampede|poisoning|flood|cyclone|court|verdict|bail|riot|fire|curfew)\b|(?:ప్రమాదం|మృతి|మృతులు|క్షతగాత్రులు|హత్య|ఆత్మహత్య|అత్యాచారం|అరెస్ట్|నిపా|వైరల్\s*జ్వర|డెంగ్యూ|ఆసుపత్రిలో|విషప్రయోగం|వరద|కోర్టు|అగ్ని|కలకలం)/i;
const ENGAGING_RE = /\b(scheme|welfare|scholarship|metro|inaugurat|launch|festival|temple|heritage|cricket|match|organ|jeevandan|job|recruitment|budget)\b|(?:పథకం|మెట్రో|శుభవార్త|పండుగ|ఆలయం|క్రికెట్|అవయవ|ఉద్యోగాలు)/i;

export function classifyTonePolicy(story, channel = null) {
  if (channel?.toneOverride === 'STRICT_FACTUAL' || story?.viralityAngle === 'STRICT_FACTUAL') {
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
  if (ENGAGING_RE.test(text) || story?.viralityAngle === 'EMOTIONAL_HUMAN' || story?.viralityAngle === 'LOCAL_PRIDE') {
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

export async function loadEditorialContext(repoRoot) {
  const ctx = {
    window: { location: { search: '' }, ENROOTONE_TEMPLATES: [] },
    document: { createElement: () => ({ getContext: () => ({}) }) },
    Intl,
    URLSearchParams,
    console
  };
  vm.createContext(ctx);
  for (const rel of [
    'src/engine/design_tokens.js',
    'src/engine/theme_preset.js',
    'src/engine/carousel_canvas.js',
    'src/engine/editorial_engine.js'
  ]) {
    const code = await fs.readFile(path.join(repoRoot, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    ENGINE: ctx.window.ENROOTONE_ENGINE,
    EDITORIAL: ctx.window.ENROOTONE_EDITORIAL,
    TEMPLATES: ctx.window.ENROOTONE_TEMPLATES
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

export function buildDeterministicCaption(story, cardData, region, channel = null, EDITORIAL = null, isSensitive = false, locationSignals = null) {
  if (EDITORIAL?.buildSocialCaption) {
    return EDITORIAL.buildSocialCaption({ story, cardData, region, locationSignals, channel, isSensitive });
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

// Pure zero-API deterministic card & caption builder (curated copy arrives in Google Sheet)
export async function formatStoryForPublish(story, media, repoRoot, channel = null) {
  const { EDITORIAL, TEMPLATES } = await loadEditorialContext(repoRoot);
  const preset = EDITORIAL.pickPreset(story, TEMPLATES, Boolean(media.imageUrl), channel);
  const cardData = EDITORIAL.buildCardDataForStory(story, media, channel);
  const region = EDITORIAL.detectRegion(story, channel);
  const tone = classifyTonePolicy(story, channel);
  const isSensitive = tone.mode === 'STRICT_FACTUAL';
  const envLocationIds = parseEnvLocationIds(process.env);
  const locationSignals = EDITORIAL?.detectLocationAndSignals
    ? EDITORIAL.detectLocationAndSignals({ story, cardData, region, channel, envLocationIds, isSensitive })
    : null;
  const platformCaptions = EDITORIAL?.buildPlatformCaptions
    ? EDITORIAL.buildPlatformCaptions({ story, cardData, region, locationSignals, channel, isSensitive })
    : null;
  const socialCaption = platformCaptions?.instagram
    || buildDeterministicCaption(story, cardData, region, channel, EDITORIAL, isSensitive, locationSignals);
  const fullStoryText = `${cardData.headline || ''} ${cardData.summary || ''} ${(cardData.slides || []).map(s => s.body || '').join(' ')}`;
  const isTelugu = /[\u0C00-\u0C7F]/.test(fullStoryText) || !channel?.id || channel.id === 'telugu' || channel.id === 'ts-ap';
  const fallbackQuestion = EDITORIAL?.pickBeatEngagement?.(fullStoryText, { isSensitive, isTelugu })?.commentQuestion || '';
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

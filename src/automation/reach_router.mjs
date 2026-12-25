import { isPostSubmodeEnabled, rankStoriesByImportance } from './sheet_collector.mjs';

const CURIOSITY_RE = /[?!]|\b(?:know|check|why|how|alert|banned|cancelled|free|bonus|record|shocking|caught|watch|new rules|deadline)\b|(?:షాకింగ్|గుడ్ న్యూస్|అలర్ట్|రద్దు|ఉచిత|రికార్డు|చూశారా|తెలుసా)/i;
const STAT_TRIGGER_RE = /(?:₹|Rs\.?|రూ\.?)\s*[\d,.]+|\d+\s*(?:%|కోట్ల?|లక్షల?|Crore|Lakh|Billion|Million)/i;
const LOCATION_TRIGGER_RE = /\b(?:hyderabad|telangana|amaravati|vijayawada|tirupati|tirumala|delhi|mumbai|kolkata|bengaluru|chennai|gujarat|kerala)\b|హైదరాబాద్|తిరుమల|అమరావతి|విజయవాడ|వరంగల్/i;

/**
 * Scores a candidate story [0..100] for cross-platform reach potential and recommends
 * its highest-leverage format without diluting Page engagement averages.
 */
export function scoreStoryReachPotential(story = {}, channelCfg = {}) {
  const title = String(story.title || '').trim();
  const hasVideo = Boolean(story.videoUrl);
  const hasImg = Boolean(story.imageUrl);
  const textLen = (story.rssParagraphs || []).join(' ').trim().length || String(story.snippet || '').trim().length;
  const hasStats = STAT_TRIGGER_RE.test(title);
  const hasCuriosity = CURIOSITY_RE.test(title);
  const hasLocation = Boolean(story.sheetLocation) || LOCATION_TRIGGER_RE.test(`${title} ${story.snippet || ''}`);
  const pRank = Number(story.priorityRank) || 3;

  let score = 50;
  const notes = [];
  if (pRank === 1) {
    score += 20;
    notes.push('Priority 1-URGENT boost');
  } else if (pRank === 2) {
    score += 10;
    notes.push('Priority 2-HIGH boost');
  } else if (pRank >= 4) {
    score -= 10;
    notes.push('Priority 4-FILLER dampened');
  }
  if (hasVideo) {
    score += 18;
    notes.push('Has incident video (Reels/Shorts candidate)');
  } else if (hasImg) {
    score += 8;
    notes.push('Has custom/news photo');
  } else {
    score -= 12;
    notes.push('No verified visual asset yet');
  }

  if (hasCuriosity) {
    score += 12;
    notes.push('Strong scroll-stop trigger in headline');
  } else {
    notes.push('Headline is flat — consider curiosity/impact framing');
  }

  if (hasStats) {
    score += 8;
    notes.push('Concrete numbers help Highlight & Saves');
  }
  if (hasLocation) {
    score += 6;
    notes.push('Clear regional city signal');
  }
  if (story.seoTitle || story.ytTitle) {
    score += 4;
    notes.push('SEO title supplied');
  }
  if (Array.isArray(story.customKeywords) && story.customKeywords.length >= 3) {
    score += 4;
    notes.push('Bilingual search keywords supplied');
  }
  if (title.length > 92) {
    score -= 6;
    notes.push('Headline long (>92 chars) — tighten for mobile cover');
  }
  if (!hasVideo && textLen < 420) {
    score -= 18;
    notes.push(`Text short (${textLen} < 420 chars) for multi-slide carousel`);
  }

  score = Math.max(0, Math.min(100, score));
  let recommendedFormat = 'SKIP_OR_HOLD';
  const fmtTarget = String(story.formatTarget || '').toUpperCase();
  if (fmtTarget === 'SKIP' || fmtTarget === 'HOLD') {
    recommendedFormat = 'SKIP_OR_HOLD';
  } else if (fmtTarget === 'CAROUSEL_ONLY' && isPostSubmodeEnabled(channelCfg, 'carousel', story)) {
    recommendedFormat = 'CAROUSEL_AND_FB_PHOTO';
  } else if (fmtTarget === 'REEL_ONLY' && isPostSubmodeEnabled(channelCfg, 'video', story)) {
    recommendedFormat = hasVideo ? 'REEL_AND_SHORT' : 'VIDEO_CARD';
  } else if (hasVideo && isPostSubmodeEnabled(channelCfg, 'video', story)) {
    recommendedFormat = 'REEL_AND_SHORT';
  } else if (!hasVideo && textLen >= 420 && isPostSubmodeEnabled(channelCfg, 'carousel', story)) {
    recommendedFormat = 'CAROUSEL_AND_FB_PHOTO';
  } else if (isPostSubmodeEnabled(channelCfg, 'video', story)) {
    recommendedFormat = 'VIDEO_CARD';
  }

  return {
    id: story.id,
    title,
    score,
    grade: score >= 75 ? 'A' : (score >= 58 ? 'B' : 'C'),
    recommendedFormat,
    hasVideo,
    hasImage: hasImg,
    textChars: textLen,
    notes
  };
}

/**
 * Ranks fresh READY stories by combining news importance order with reach score
 * and any proven boost keywords stored in data/growth/learnings.json.
 */
export function rankStoriesForReach(stories = [], { channel = {}, learnings = null, nowMs = Date.now() } = {}) {
  if (!Array.isArray(stories) || stories.length <= 1) return stories || [];
  const baseRanked = rankStoriesByImportance(stories, nowMs);
  const boostRules = Array.isArray(learnings?.rules)
    ? learnings.rules.filter(r => !r.channelId || r.channelId === channel?.id)
    : [];

  return baseRanked
    .map((story, idx) => {
      const reach = scoreStoryReachPotential(story, channel);
      let ruleBoost = 0;
      const haystack = `${story.title || ''} ${story.snippet || ''}`.toLowerCase();
      for (const r of boostRules) {
        if (r?.keyword && haystack.includes(String(r.keyword).toLowerCase())) {
          ruleBoost += Number(r.scoreBoost) || 5;
        }
      }
      // Urgent Sheet priority beats filler; editorial importance & reach score break ties cleanly
      const priorityLift = (3 - (Number(story.priorityRank) || 3)) * 22;
      const combined = priorityLift + (baseRanked.length - idx) * 2 + reach.score * 0.45 + ruleBoost;
      return { story, reach, combined };
    })
    .sort((a, b) => b.combined - a.combined)
    .map(item => item.story);
}

/**
 * Optional Page health guard: holds weak low-signal wire posts from Facebook Feed
 * when filterWeakFbFeed=true in channel config, avoiding 0-engagement dilution.
 */
export function shouldPublishToFacebookFeed({ story = {}, channel = {}, mode = 'carousel' } = {}) {
  if (mode !== 'carousel') return { allow: true, reason: '' };
  if (channel?.filterWeakFbFeed !== true) return { allow: true, reason: '' };
  const reach = scoreStoryReachPotential(story, channel);
  const minScore = Number(channel?.minFbFeedScore) || 44;
  if (reach.score < minScore) {
    return {
      allow: false,
      reason: `FB Feed skipped by reach filter (score ${reach.score} < ${minScore})`
    };
  }
  return { allow: true, reason: '' };
}

export function pickChannelMaxReelSeconds(channel = {}, env = process.env) {
  const raw = env?.MAX_REEL_SECONDS || channel?.maxReelSeconds || 58;
  return Math.max(15, Math.min(58, Number(raw) || 58));
}

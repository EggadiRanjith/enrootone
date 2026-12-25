/**
 * EnrootOne Growth Snapshot & Feedback Collector (Read-Only on Social Platforms)
 *
 * Usage:
 *   npm run growth                   # Quick incremental sync (last 7 days + unsettled & A/B posts + READY queue)
 *   npm run growth:full              # Full 30-day refresh (--days=30)
 *   node scripts/growth_snapshot.mjs --channel=telugu --days=14 --no-queue
 *
 * Reads local .env, joins live Instagram/Facebook/YouTube stats back to creation recipes,
 * updates multi-window checkpoints (24h/72h/7d/30d) in data/growth/history.json,
 * evaluates active A/B tests in data/growth/experiments.json, and scores queued Sheet stories.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv, resolveChannelCredentials, resolveChannelSheetSource } from '../src/automation/env_loader.mjs';
import { scoreStoryReachPotential } from '../src/automation/reach_router.mjs';
import { collectUnseenStories, loadChannelConfig, loadState, normalizeChannelId } from '../src/automation/sheet_collector.mjs';
import { checkMetaTokenHealth, resolvePageAccessToken } from '../src/automation/meta_publisher.mjs';
import { notifyTelegramNightlySummary } from '../src/automation/quality_gate.mjs';
import { pruneExpiredWebShards } from '../src/automation/web_publisher.mjs';
import { isYoutubeConfigured, refreshYoutubeAccessToken, resolveYoutubeCredentials } from '../src/automation/youtube_publisher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GRAPH_BASE = 'https://graph.facebook.com/v21.0';
const YT_ANALYTICS_BASE = 'https://youtubeanalytics.googleapis.com/v2/reports';
const YT_DATA_BASE = 'https://www.googleapis.com/youtube/v3';

export function parseSnapshotFlags(argv = []) {
  const fullFlag = argv.includes('--full');
  let days = fullFlag ? 30 : 7;
  let channel = 'all';
  let includeQueue = !argv.includes('--no-queue');
  for (const arg of argv) {
    if (arg.startsWith('--days=')) {
      const parsed = Number(arg.slice(7));
      if (Number.isFinite(parsed) && parsed >= 1) days = Math.min(90, Math.round(parsed));
    }
    if (arg.startsWith('--channel=')) {
      const raw = arg.slice(10).trim().toLowerCase();
      channel = raw === 'all' || !raw ? 'all' : normalizeChannelId(raw);
    }
  }
  return { days, full: fullFlag || days >= 30, channel, includeQueue };
}

function normTitleKey(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

function toIstHour(tsMs) {
  if (!Number.isFinite(tsMs)) return null;
  const h = Number(new Date(tsMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
  return Number.isFinite(h) ? (h % 24) : null;
}

export function resolveCheckpointBucket(ageHours) {
  if (!Number.isFinite(ageHours) || ageHours < 18) return null;
  if (ageHours < 60) return 'h24';
  if (ageHours < 144) return 'h72';
  if (ageHours < 600) return 'd7';
  return 'd30';
}

export function median(values = []) {
  const nums = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : Number(((nums[mid - 1] + nums[mid]) / 2).toFixed(2));
}

export function extractRecipeFromPublished(entry = {}, channelId = 'telugu', stateMode = 'carousel') {
  const atMs = Number(entry.at) || Date.now();
  const mode = entry.mode || stateMode || 'carousel';
  const isIncidentVideo = mode === 'video' ? Boolean(entry.isIncidentVideo) : false;
  return {
    key: `${channelId}:${entry.id || normTitleKey(entry.title) || atMs}`,
    storyId: String(entry.id || '').trim(),
    channelId,
    mode,
    formatType: mode === 'video' ? (isIncidentVideo ? 'incident_video' : 'static_video') : 'carousel',
    isIncidentVideo,
    category: String(entry.category || '').trim() || null,
    presetId: String(entry.presetId || '').trim() || null,
    geo: String(entry.geo || '').trim() || null,
    regionHint: String(entry.regionHint || '').trim() || null,
    beat: String(entry.beat || '').trim() || null,
    audience: String(entry.audience || '').trim() || null,
    kicker: String(entry.kicker || '').trim() || null,
    sheetLocation: String(entry.sheetLocation || '').trim() || null,
    viralityAngle: String(entry.viralityAngle || '').trim() || null,
    priority: String(entry.priority || '').trim() || null,
    formatTarget: String(entry.formatTarget || '').trim() || null,
    abVariant: String(entry.abVariant || '').trim() || null,
    title: String(entry.title || '').trim(),
    titleKey: normTitleKey(entry.title || ''),
    link: String(entry.link || '').trim(),
    slides: Number(entry.slides) || null,
    durationSeconds: Number.isFinite(Number(entry.durationSeconds)) ? Number(entry.durationSeconds) : null,
    headlineLength: Number.isFinite(Number(entry.headlineLength)) ? Number(entry.headlineLength) : String(entry.title || '').length,
    istHour: Number.isFinite(Number(entry.istHour)) ? Number(entry.istHour) : toIstHour(atMs),
    aiUsed: Boolean(entry.aiUsed),
    mediaSource: String(entry.mediaSource || '').trim() || null,
    publishedAt: new Date(atMs).toISOString(),
    publishedAtMs: atMs,
    platformIds: {
      instagram: entry.instagramId ? String(entry.instagramId) : '',
      facebookPost: entry.facebookPostId ? String(entry.facebookPostId) : (entry.facebookId ? String(entry.facebookId) : ''),
      facebookVideo: entry.facebookVideoId ? String(entry.facebookVideoId) : '',
      youtube: entry.youtubeId ? String(entry.youtubeId) : ''
    },
    metrics: {},
    checkpoints: {}
  };
}

export function mergeRecipesIntoHistory(history = {}, publishedEntries = [], channelId = 'telugu', stateMode = 'carousel') {
  if (!history.posts || typeof history.posts !== 'object') history.posts = {};
  let added = 0;
  let updated = 0;

  for (const entry of publishedEntries || []) {
    if (!entry) continue;
    const recipe = extractRecipeFromPublished(entry, channelId, stateMode);
    const existingKey = Object.keys(history.posts).find(k => {
      const p = history.posts[k];
      if (!p || p.channelId !== channelId) return false;
      if (recipe.storyId && p.storyId === recipe.storyId) return true;
      if (recipe.platformIds.instagram && p.platformIds?.instagram === recipe.platformIds.instagram) return true;
      if (recipe.platformIds.facebookVideo && p.platformIds?.facebookVideo === recipe.platformIds.facebookVideo) return true;
      if (recipe.platformIds.youtube && p.platformIds?.youtube === recipe.platformIds.youtube) return true;
      return false;
    });

    if (!existingKey) {
      history.posts[recipe.key] = recipe;
      added += 1;
    } else {
      const cur = history.posts[existingKey];
      cur.category = cur.category || recipe.category;
      cur.titleKey = recipe.titleKey || cur.titleKey;
      cur.durationSeconds = cur.durationSeconds ?? recipe.durationSeconds;
      cur.istHour = cur.istHour ?? recipe.istHour;
      cur.geo = cur.geo || recipe.geo;
      cur.beat = cur.beat || recipe.beat;
      cur.kicker = cur.kicker || recipe.kicker;
      cur.sheetLocation = cur.sheetLocation || recipe.sheetLocation;
      cur.viralityAngle = cur.viralityAngle || recipe.viralityAngle;
      cur.priority = cur.priority || recipe.priority;
      cur.formatTarget = cur.formatTarget || recipe.formatTarget;
      cur.abVariant = cur.abVariant || recipe.abVariant;
      cur.link = cur.link || recipe.link;
      cur.platformIds = {
        instagram: cur.platformIds?.instagram || recipe.platformIds.instagram,
        facebookPost: cur.platformIds?.facebookPost || recipe.platformIds.facebookPost,
        facebookVideo: cur.platformIds?.facebookVideo || recipe.platformIds.facebookVideo,
        youtube: cur.platformIds?.youtube || recipe.platformIds.youtube
      };
      updated += 1;
    }
  }
  return { added, updated };
}

export function shouldFetchPostDetail(trackedPost, { cutoffMs = 0, activeExperimentIds = new Set(), forceFull = false, nowMs = Date.now() } = {}) {
  if (forceFull) return true;
  if (!trackedPost) return true;
  const pubMs = Number(trackedPost.publishedAtMs) || 0;
  if (pubMs >= cutoffMs) return true;
  if (activeExperimentIds.has(trackedPost.key) || (trackedPost.storyId && activeExperimentIds.has(trackedPost.storyId))) {
    return true;
  }
  const ageDays = (nowMs - pubMs) / 86400000;
  if (ageDays <= 14) {
    const cps = trackedPost.checkpoints || {};
    if (!cps.d7) return true;
  }
  return false;
}

export function matchOrCreateHistoryPost(history, channelId, platformName, item) {
  if (!history.posts || typeof history.posts !== 'object') history.posts = {};
  const idStr = String(item.id || '').trim();
  const titleNorm = normTitleKey(item.title || '');
  const itemMs = item.createdAt ? new Date(item.createdAt).getTime() : Date.now();

  let matchedKey = Object.keys(history.posts).find(k => {
    const p = history.posts[k];
    if (!p || p.channelId !== channelId) return false;
    const pids = p.platformIds || {};
    if (platformName === 'ig' && pids.instagram === idStr) return true;
    if (platformName === 'fb_reel' && (pids.facebookVideo === idStr || pids.facebookPost === idStr)) return true;
    if (platformName === 'fb_post' && (pids.facebookPost === idStr || pids.facebookVideo === idStr)) return true;
    if (platformName === 'yt_short' && pids.youtube === idStr) return true;
    if (titleNorm && p.titleKey && p.titleKey === titleNorm && Math.abs((p.publishedAtMs || 0) - itemMs) <= 48 * 3600000) {
      return true;
    }
    return false;
  });

  if (!matchedKey) {
    matchedKey = `${channelId}:${platformName}:${idStr || itemMs}`;
    history.posts[matchedKey] = {
      key: matchedKey,
      storyId: '',
      channelId,
      mode: platformName === 'ig'
        ? (item.mediaType === 'REELS' ? 'video' : 'carousel')
        : (platformName === 'fb_post' ? 'carousel' : 'video'),
      formatType: 'untracked_or_older',
      isIncidentVideo: null,
      category: null,
      presetId: null,
      geo: null,
      beat: null,
      title: String(item.title || '').trim(),
      titleKey: titleNorm,
      publishedAt: new Date(itemMs).toISOString(),
      publishedAtMs: itemMs,
      istHour: toIstHour(itemMs),
      platformIds: {},
      metrics: {},
      checkpoints: {}
    };
  }

  const rec = history.posts[matchedKey];
  if (!rec.platformIds) rec.platformIds = {};
  if (platformName === 'ig' && idStr) rec.platformIds.instagram = idStr;
  if (platformName === 'fb_reel' && idStr) rec.platformIds.facebookVideo = idStr;
  if (platformName === 'fb_post' && idStr) rec.platformIds.facebookPost = idStr;
  if (platformName === 'yt_short' && idStr) rec.platformIds.youtube = idStr;
  return rec;
}

export function recordPlatformSnapshot(postRecord, metricSlot, payload, nowMs = Date.now()) {
  if (!postRecord.metrics) postRecord.metrics = {};
  if (!postRecord.checkpoints) postRecord.checkpoints = {};
  postRecord.metrics[metricSlot] = {
    ...payload,
    updatedAt: new Date(nowMs).toISOString()
  };

  const ageHours = (nowMs - (Number(postRecord.publishedAtMs) || nowMs)) / 3600000;
  const bucket = resolveCheckpointBucket(ageHours);
  if (bucket) {
    if (!postRecord.checkpoints[bucket]) postRecord.checkpoints[bucket] = {};
    if (!postRecord.checkpoints[bucket][metricSlot]) {
      postRecord.checkpoints[bucket][metricSlot] = {
        capturedAt: new Date(nowMs).toISOString(),
        ageHours: Number(ageHours.toFixed(1)),
        ...payload
      };
    }
  }
}

export function evaluateExperiments(experimentsData = {}, history = {}, nowMs = Date.now()) {
  const list = Array.isArray(experimentsData?.experiments) ? experimentsData.experiments : [];
  const posts = Object.values(history?.posts || {});

  return list.map(exp => {
    const minSample = Math.max(3, Number(exp.minSamplePerVariant) || 5);
    const minSettleHours = Math.max(24, Number(exp.minSettleHours) || 72);
    const platformSlot = String(exp.metricSlot || 'ig_reel').trim();
    const variants = {};

    for (const [varName, postRefs] of Object.entries(exp.variants || {})) {
      const refs = Array.isArray(postRefs) ? postRefs : [];
      const matched = refs
        .map(ref => posts.find(p => p.key === ref || p.storyId === ref || Object.values(p.platformIds || {}).includes(ref)))
        .filter(Boolean);

      const settled = matched.filter(p => (nowMs - (Number(p.publishedAtMs) || nowMs)) / 3600000 >= minSettleHours);
      const sourceSet = settled.length ? settled : matched;
      const views = [];
      const reaches = [];
      const watchMs = [];
      const shareRates = [];
      const saveRates = [];

      for (const p of sourceSet) {
        const m = p.metrics?.[platformSlot];
        if (!m || m.status !== 'ok') continue;
        if (Number.isFinite(Number(m.views))) views.push(Number(m.views));
        if (Number.isFinite(Number(m.reach))) reaches.push(Number(m.reach));
        if (Number.isFinite(Number(m.avgWatchMs))) watchMs.push(Number(m.avgWatchMs));
        if (Number.isFinite(Number(m.reach)) && m.reach > 0) {
          if (Number.isFinite(Number(m.shares))) shareRates.push(Number(((m.shares / m.reach) * 1000).toFixed(2)));
          if (Number.isFinite(Number(m.saved))) saveRates.push(Number(((m.saved / m.reach) * 1000).toFixed(2)));
        }
      }

      variants[varName] = {
        totalPosts: matched.length,
        settledPosts: settled.length,
        medianViews: median(views),
        medianReach: median(reaches),
        medianAvgWatchMs: median(watchMs),
        medianSharesPer1kReach: median(shareRates),
        medianSavesPer1kReach: median(saveRates)
      };
    }

    const varNames = Object.keys(variants);
    const readyToJudge = varNames.length >= 2 && varNames.every(v => variants[v].settledPosts >= minSample);
    let assessment = readyToJudge ? 'ready_to_evaluate' : `collecting (${minSample} settled >= ${minSettleHours}h needed per variant)`;
    let leadingVariant = null;
    if (readyToJudge) {
      const scored = varNames
        .map(v => ({
          name: v,
          primary: variants[v].medianViews ?? variants[v].medianReach ?? -1
        }))
        .sort((a, b) => b.primary - a.primary);
      if (scored[0].primary > 0 && scored[0].primary >= Math.max(1, scored[1].primary) * 1.15) {
        leadingVariant = scored[0].name;
        assessment = `winner_candidate:${leadingVariant}`;
      } else {
        assessment = 'inconclusive_or_tie';
      }
    }

    return {
      id: exp.id,
      name: exp.name || exp.id,
      status: exp.status || 'active',
      hypothesis: exp.hypothesis || '',
      metricSlot: platformSlot,
      readyToJudge,
      leadingVariant,
      assessment,
      variants
    };
  });
}

export function computeFormatSummary(history = {}, channelId, cutoffMs = 0) {
  const posts = Object.values(history?.posts || {}).filter(p => p.channelId === channelId && (p.publishedAtMs || 0) >= cutoffMs);
  const buckets = {
    ig_reel: { views: [], reach: [], shares: [], saved: [], zeroViews: 0, total: 0, unavailable: 0 },
    ig_carousel: { reach: [], saved: [], shares: [], likes: [], zeroReach: 0, total: 0, unavailable: 0 },
    fb_reel: { views: [], avgWatchMs: [], zeroViews: 0, total: 0, unavailable: 0 },
    fb_feed: { reactions: [], comments: [], shares: [], zeroEngagement: 0, total: 0, unavailable: 0 },
    yt_short: { views: [], likes: [], avgPctViewed: [], zeroViews: 0, total: 0, unavailable: 0 }
  };

  for (const p of posts) {
    const m = p.metrics || {};
    if (m.ig_reel) {
      buckets.ig_reel.total += 1;
      if (m.ig_reel.status !== 'ok') buckets.ig_reel.unavailable += 1;
      else {
        const v = Number(m.ig_reel.views ?? 0);
        buckets.ig_reel.views.push(v);
        if (v === 0) buckets.ig_reel.zeroViews += 1;
        if (Number.isFinite(Number(m.ig_reel.reach))) buckets.ig_reel.reach.push(Number(m.ig_reel.reach));
        if (Number.isFinite(Number(m.ig_reel.shares))) buckets.ig_reel.shares.push(Number(m.ig_reel.shares));
        if (Number.isFinite(Number(m.ig_reel.saved))) buckets.ig_reel.saved.push(Number(m.ig_reel.saved));
      }
    }
    if (m.ig_carousel) {
      buckets.ig_carousel.total += 1;
      if (m.ig_carousel.status !== 'ok') buckets.ig_carousel.unavailable += 1;
      else {
        const r = Number(m.ig_carousel.reach ?? 0);
        buckets.ig_carousel.reach.push(r);
        if (r === 0) buckets.ig_carousel.zeroReach += 1;
        if (Number.isFinite(Number(m.ig_carousel.saved))) buckets.ig_carousel.saved.push(Number(m.ig_carousel.saved));
        if (Number.isFinite(Number(m.ig_carousel.shares))) buckets.ig_carousel.shares.push(Number(m.ig_carousel.shares));
        if (Number.isFinite(Number(m.ig_carousel.likes))) buckets.ig_carousel.likes.push(Number(m.ig_carousel.likes));
      }
    }
    if (m.fb_reel) {
      buckets.fb_reel.total += 1;
      if (m.fb_reel.status !== 'ok') buckets.fb_reel.unavailable += 1;
      else {
        const v = Number(m.fb_reel.views ?? 0);
        buckets.fb_reel.views.push(v);
        if (v === 0) buckets.fb_reel.zeroViews += 1;
        if (Number.isFinite(Number(m.fb_reel.avgWatchMs))) buckets.fb_reel.avgWatchMs.push(Number(m.fb_reel.avgWatchMs));
      }
    }
    if (m.fb_feed) {
      buckets.fb_feed.total += 1;
      if (m.fb_feed.status !== 'ok') buckets.fb_feed.unavailable += 1;
      else {
        const react = Number(m.fb_feed.reactions ?? 0);
        const comm = Number(m.fb_feed.comments ?? 0);
        const sh = Number(m.fb_feed.shares ?? 0);
        buckets.fb_feed.reactions.push(react);
        buckets.fb_feed.comments.push(comm);
        buckets.fb_feed.shares.push(sh);
        if (react + comm + sh === 0) buckets.fb_feed.zeroEngagement += 1;
      }
    }
    if (m.yt_short) {
      buckets.yt_short.total += 1;
      if (m.yt_short.status !== 'ok') buckets.fb_feed && (buckets.yt_short.unavailable += 1);
      else {
        const v = Number(m.yt_short.views ?? 0);
        buckets.yt_short.views.push(v);
        if (v === 0) buckets.yt_short.zeroViews += 1;
        if (Number.isFinite(Number(m.yt_short.likes))) buckets.yt_short.likes.push(Number(m.yt_short.likes));
        if (Number.isFinite(Number(m.yt_short.averageViewPercentage))) buckets.yt_short.avgPctViewed.push(Number(m.yt_short.averageViewPercentage));
      }
    }
  }

  return {
    totalTrackedPostsInWindow: posts.length,
    ig_reel: {
      count: buckets.ig_reel.total,
      unavailableCount: buckets.ig_reel.unavailable,
      zeroViewsCount: buckets.ig_reel.zeroViews,
      medianViews: median(buckets.ig_reel.views),
      medianReach: median(buckets.ig_reel.reach),
      totalShares: buckets.ig_reel.shares.reduce((a, b) => a + b, 0),
      totalSaved: buckets.ig_reel.saved.reduce((a, b) => a + b, 0)
    },
    ig_carousel: {
      count: buckets.ig_carousel.total,
      unavailableCount: buckets.ig_carousel.unavailable,
      zeroReachCount: buckets.ig_carousel.zeroReach,
      medianReach: median(buckets.ig_carousel.reach),
      totalSaved: buckets.ig_carousel.saved.reduce((a, b) => a + b, 0),
      totalShares: buckets.ig_carousel.shares.reduce((a, b) => a + b, 0),
      totalLikes: buckets.ig_carousel.likes.reduce((a, b) => a + b, 0)
    },
    fb_reel: {
      count: buckets.fb_reel.total,
      unavailableCount: buckets.fb_reel.unavailable,
      zeroViewsCount: buckets.fb_reel.zeroViews,
      medianViews: median(buckets.fb_reel.views),
      medianAvgWatchMs: median(buckets.fb_reel.avgWatchMs)
    },
    fb_feed: {
      count: buckets.fb_feed.total,
      unavailableCount: buckets.fb_feed.unavailable,
      zeroEngagementCount: buckets.fb_feed.zeroEngagement,
      totalReactions: buckets.fb_feed.reactions.reduce((a, b) => a + b, 0),
      totalComments: buckets.fb_feed.comments.reduce((a, b) => a + b, 0),
      totalShares: buckets.fb_feed.shares.reduce((a, b) => a + b, 0)
    },
    yt_short: {
      count: buckets.yt_short.total,
      unavailableCount: buckets.yt_short.unavailable,
      zeroViewsCount: buckets.yt_short.zeroViews,
      medianViews: median(buckets.yt_short.views),
      medianAvgPctViewed: median(buckets.yt_short.avgPctViewed)
    }
  };
}

export { scoreStoryReachPotential as scoreQueueCandidate };

export function formatSheetMetricRow(post = {}, nowMs = Date.now()) {
  const m = post?.metrics || {};
  const parts = [];
  let sumViews = 0;
  let hasNumericView = false;
  let hasUnavailable = false;
  let hasOk = false;
  let maxShares = 0;
  let maxSaved = 0;

  const fmtEng = (slot) => {
    const bits = [];
    if (Number.isFinite(Number(slot.likes))) bits.push(`${slot.likes}♥`);
    if (Number.isFinite(Number(slot.saved))) {
      bits.push(`${slot.saved}🔖`);
      maxSaved = Math.max(maxSaved, Number(slot.saved));
    }
    if (Number.isFinite(Number(slot.shares))) {
      bits.push(`${slot.shares}↗`);
      maxShares = Math.max(maxShares, Number(slot.shares));
    }
    return bits.length ? ` (${bits.join(' ')})` : '';
  };

  if (m.ig_reel) {
    if (m.ig_reel.status === 'ok') {
      hasOk = true;
      const v = Number(m.ig_reel.views);
      if (Number.isFinite(v)) {
        sumViews += v;
        hasNumericView = true;
        parts.push(`IG:${v}${fmtEng(m.ig_reel)}`);
      }
    } else hasUnavailable = true;
  } else if (m.ig_carousel) {
    if (m.ig_carousel.status === 'ok') {
      hasOk = true;
      const r = Number(m.ig_carousel.reach);
      if (Number.isFinite(r)) {
        sumViews += r;
        hasNumericView = true;
        parts.push(`IG:${r}r${fmtEng(m.ig_carousel)}`);
      }
    } else hasUnavailable = true;
  }

  if (m.fb_reel) {
    if (m.fb_reel.status === 'ok') {
      hasOk = true;
      const v = Number(m.fb_reel.views);
      if (Number.isFinite(v)) {
        sumViews += v;
        hasNumericView = true;
        parts.push(`FB:${v}${Number.isFinite(Number(m.fb_reel.avgWatchMs)) ? ` (${(Number(m.fb_reel.avgWatchMs) / 1000).toFixed(1)}s)` : ''}`);
      }
    } else hasUnavailable = true;
  } else if (m.fb_feed) {
    if (m.fb_feed.status === 'ok') {
      hasOk = true;
      const eng = Number(m.fb_feed.reactions || 0) + Number(m.fb_feed.comments || 0) + Number(m.fb_feed.shares || 0);
      parts.push(`FB:${eng}eng`);
      maxShares = Math.max(maxShares, Number(m.fb_feed.shares || 0));
    } else hasUnavailable = true;
  }

  if (m.yt_short) {
    if (m.yt_short.status === 'ok') {
      hasOk = true;
      const v = Number(m.yt_short.views);
      if (Number.isFinite(v)) {
        sumViews += v;
        hasNumericView = true;
        parts.push(`YT:${v}`);
      }
    } else hasUnavailable = true;
  }

  const ageHours = post.publishedAtMs ? Math.max(0, (nowMs - post.publishedAtMs) / 3600000) : 999;
  let perfVerdict = '⏳ MEASURING';
  if (!hasOk && hasUnavailable) {
    perfVerdict = '❌ UNAVAILABLE';
  } else if (!hasOk) {
    perfVerdict = '⏳ MEASURING';
  } else if ((hasNumericView && sumViews >= 1000) || maxShares >= 12 || maxSaved >= 10) {
    perfVerdict = '🔥 WINNER';
  } else if (hasNumericView && sumViews >= 200) {
    perfVerdict = '✅ SOLID';
  } else if (ageHours < 24) {
    perfVerdict = '⏳ MEASURING';
  } else if (hasNumericView && sumViews < 80) {
    perfVerdict = '⚠️ LOW_REACH';
  } else if (hasOk) {
    perfVerdict = '✅ SOLID';
  }

  return {
    articleUrl: String(post.link || '').trim(),
    headline: String(post.title || '').trim(),
    totalViews: hasNumericView ? sumViews : '',
    perfSummary: parts.join(' | ') || (hasUnavailable ? 'Metrics unavailable (API permission)' : ''),
    perfVerdict
  };
}

export function buildSheetMetricsPayload(history = {}, channelId = 'telugu', maxItems = 60, nowMs = Date.now()) {
  const posts = Object.values(history?.posts || {})
    .filter(p => p && p.channelId === channelId && (p.link || p.title))
    .sort((a, b) => (b.publishedAtMs || 0) - (a.publishedAtMs || 0))
    .slice(0, maxItems);
  return {
    action: 'syncMetrics',
    channelId,
    items: posts.map(p => formatSheetMetricRow(p, nowMs)).filter(item => item.perfSummary || item.perfVerdict !== '⏳ MEASURING')
  };
}

export function buildGrowthPlaybookRows(snapshotChannel = {}, history = {}, learnings = {}, experiments = [], channelId = 'telugu') {
  const nowIst = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false });
  const rows = [
    ['Section', 'Topic / Rule', 'Status', 'Evidence / Metrics', 'Gemini Scheduler Action', 'Updated (IST)']
  ];

  const rules = Array.isArray(learnings?.rules)
    ? learnings.rules.filter(r => !r.channelId || r.channelId === channelId)
    : [];
  if (rules.length) {
    for (const r of rules.slice(0, 8)) {
      rows.push([
        'WINNING_RULE',
        String(r.keyword || r.title || r.rule || 'Rule').slice(0, 80),
        String(r.status || 'DOUBLE_DOWN'),
        String(r.evidence || r.note || `Boost +${r.scoreBoost || 5}`),
        String(r.instruction || r.action || 'Prioritize stories matching this rule.'),
        nowIst
      ]);
    }
  } else {
    rows.push([
      'WINNING_RULE',
      'Telemetry Sync Pending',
      'INFO',
      'Run npm run growth to collect 30d IG/FB/YT numbers',
      'Focus on local AP/TS utility, schemes, jobs, transport & verified alerts.',
      nowIst
    ]);
  }

  const fmt = snapshotChannel?.formats || {};
  for (const [slot, label] of [
    ['ig_reel', 'Instagram Reels'],
    ['ig_carousel', 'Instagram Carousels'],
    ['fb_reel', 'Facebook Reels'],
    ['yt_short', 'YouTube Shorts']
  ]) {
    const f = fmt[slot] || {};
    const primary = slot === 'ig_carousel' ? f.medianReach : f.medianViews;
    const valStr = primary !== null && primary !== undefined
      ? `median=${primary} (n=${f.count || 0}, zero=${f.zeroViewsCount ?? f.zeroReachCount ?? 0})`
      : `unavailable=${f.unavailableCount || 0} (n=${f.count || 0})`;
    rows.push([
      'FORMAT_HEALTH',
      label,
      (primary !== null && primary !== undefined && primary >= 250) ? 'STRONG' : 'WATCH',
      valStr,
      slot === 'ig_reel' ? 'Supply seo_title + location + NO_TITLE on viral raw clips.' : 'Keep >=420 chars + location + bilingual keywords.',
      nowIst
    ]);
  }

  const channelPosts = Object.values(history?.posts || {})
    .filter(p => p && p.channelId === channelId)
    .map(p => ({ p, m: formatSheetMetricRow(p) }))
    .filter(x => Number.isFinite(Number(x.m.totalViews)));

  const winners = [...channelPosts].sort((a, b) => Number(b.m.totalViews) - Number(a.m.totalViews)).slice(0, 5);
  for (const w of winners) {
    rows.push([
      'TOP_WINNER',
      String(w.p.title || '').slice(0, 90),
      String(w.p.beat || w.p.category || 'DOUBLE_DOWN'),
      `${w.m.totalViews} views | ${w.m.perfSummary}`,
      'Replicate hook pattern & local utility angle.',
      nowIst
    ]);
  }

  const lowReach = [...channelPosts]
    .filter(x => x.m.perfVerdict === '⚠️ LOW_REACH')
    .sort((a, b) => Number(a.m.totalViews) - Number(b.m.totalViews))
    .slice(0, 5);
  for (const l of lowReach) {
    rows.push([
      'AVOID_PATTERN',
      String(l.p.title || '').slice(0, 90),
      String(l.p.beat || l.p.category || 'LOW_REACH'),
      `${l.m.totalViews} views | ${l.m.perfSummary}`,
      'Avoid weak/generic framing on this topic unless urgent.',
      nowIst
    ]);
  }

  const activeExps = (experiments || []).filter(e => e.status === 'active');
  for (const exp of activeExps.slice(0, 4)) {
    const varNames = Object.keys(exp.variants || {});
    rows.push([
      'AB_TEST',
      `${exp.id}: ${exp.name || exp.id}`,
      exp.assessment || 'active',
      varNames.join(' vs '),
      `Alternate ab_variant (${varNames.join(' / ')}) across matching stories.`,
      nowIst
    ]);
  }

  return rows;
}

async function graphGet(endpoint, params = {}) {
  const isFullUrl = /^https?:\/\//i.test(String(endpoint || ''));
  const url = isFullUrl ? new URL(endpoint) : new URL(`${GRAPH_BASE}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw Object.assign(new Error(data?.error?.message || `HTTP ${res.status}`), {
      code: data?.error?.code ?? null,
      httpStatus: res.status
    });
  }
  return data;
}

function sumValues(metricObj) {
  const vals = Array.isArray(metricObj?.values) ? metricObj.values : [];
  return vals.reduce((acc, item) => acc + (Number(item?.value) || 0), 0);
}

async function fetchMetaChannelSnapshot({ cfg, fbPageId, igUserId, accessToken, history, days, cutoffMs, activeExperimentIds, forceFull }) {
  const result = {
    tokenHealth: null,
    facebook: { configured: Boolean(fbPageId && accessToken), pageInfo: null, pageMetrics: {}, errors: [] },
    instagram: { configured: Boolean(igUserId && accessToken), profile: null, accountMetrics: {}, errors: [] }
  };
  if (!accessToken) return result;

  result.tokenHealth = await checkMetaTokenHealth({ accessToken }).catch(() => null);

  const since = Math.floor((Date.now() - days * 86400000) / 1000);
  const until = Math.floor(Date.now() / 1000);
  const postLimit = days >= 21 ? 50 : 25;

  const tasks = [];

  if (fbPageId) {
    tasks.push((async () => {
      const pageToken = await resolvePageAccessToken(fbPageId, accessToken);
      const metricNames = ['page_views_total', 'page_post_engagements', 'page_video_views', 'page_daily_follows_unique'];

      const [pageInfo, pageMetricEntries, postsRes, reelsRes, vidsRes] = await Promise.all([
        graphGet(`/${encodeURIComponent(fbPageId)}`, {
          fields: 'id,name,fan_count,followers_count,link',
          access_token: pageToken
        }).catch(err => ({ __err: err.message })),
        Promise.all(metricNames.map(async m => {
          try {
            const res = await graphGet(`/${encodeURIComponent(fbPageId)}/insights`, {
              metric: m,
              period: 'day',
              since,
              until,
              access_token: pageToken
            });
            return [m, { status: 'ok', value: sumValues(res?.data?.[0]) }];
          } catch (err) {
            return [m, { status: 'unavailable', error: err.message }];
          }
        })),
        graphGet(`/${encodeURIComponent(fbPageId)}/published_posts`, {
          fields: 'id,created_time,permalink_url,message,shares,reactions.summary(true),comments.summary(true)',
          limit: postLimit,
          access_token: pageToken
        }).catch(err => ({ __err: err.message, data: [] })),
        graphGet(`/${encodeURIComponent(fbPageId)}/video_reels`, {
          fields: 'id,created_time,permalink_url,description,views,length,status',
          limit: postLimit,
          access_token: pageToken
        }).catch(err => ({ __err: err.message, data: [] })),
        graphGet(`/${encodeURIComponent(fbPageId)}/videos`, {
          fields: 'id,created_time,permalink_url,description,views,length,status',
          limit: postLimit,
          access_token: pageToken
        }).catch(err => ({ __err: err.message, data: [] }))
      ]);

      result.facebook.pageInfo = pageInfo.__err ? { status: 'unavailable', error: pageInfo.__err } : { status: 'ok', ...pageInfo };
      result.facebook.pageMetrics = Object.fromEntries(pageMetricEntries);
      if (postsRes.__err) result.facebook.errors.push(`published_posts: ${postsRes.__err}`);
      if (reelsRes.__err) result.facebook.errors.push(`video_reels: ${reelsRes.__err}`);
      if (vidsRes.__err) result.facebook.errors.push(`videos: ${vidsRes.__err}`);

      await Promise.all((postsRes.data || []).map(async p => {
        const rec = matchOrCreateHistoryPost(history, cfg.id, 'fb_post', {
          id: p.id,
          createdAt: p.created_time,
          title: String(p.message || '').split('\n')[0]
        });
        recordPlatformSnapshot(rec, 'fb_feed', {
          status: 'ok',
          reactions: p.reactions?.summary?.total_count || 0,
          comments: p.comments?.summary?.total_count || 0,
          shares: p.shares?.count || 0,
          permalink: p.permalink_url || ''
        });
      }));

      const vidInsightMap = new Map();
      await Promise.all((vidsRes.data || []).map(async v => {
        const rec = matchOrCreateHistoryPost(history, cfg.id, 'fb_reel', {
          id: v.id,
          createdAt: v.created_time,
          title: String(v.description || '').split('\n')[0]
        });
        let insObj = { views: v.views ?? 0, avgWatchMs: null, uniqueViews: null };
        if (shouldFetchPostDetail(rec, { cutoffMs, activeExperimentIds, forceFull })) {
          try {
            const vi = await graphGet(`/${encodeURIComponent(v.id)}/video_insights`, {
              metric: 'total_video_views,total_video_views_unique,total_video_avg_time_watched',
              access_token: pageToken
            });
            for (const item of vi?.data || []) {
              const val = item?.values?.[0]?.value;
              if (item.name === 'total_video_views' && Number.isFinite(Number(val))) insObj.views = Number(val);
              if (item.name === 'total_video_views_unique' && Number.isFinite(Number(val))) insObj.uniqueViews = Number(val);
              if (item.name === 'total_video_avg_time_watched' && Number.isFinite(Number(val))) insObj.avgWatchMs = Number(val);
            }
          } catch (_) {}
        }
        vidInsightMap.set(v.id, insObj);
        recordPlatformSnapshot(rec, 'fb_reel', {
          status: 'ok',
          views: insObj.views,
          uniqueViews: insObj.uniqueViews,
          avgWatchMs: insObj.avgWatchMs,
          lengthSec: Number(v.length) || null,
          videoStatus: v.status?.video_status || '',
          permalink: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : ''
        });
      }));

      for (const r of reelsRes.data || []) {
        const rec = matchOrCreateHistoryPost(history, cfg.id, 'fb_reel', {
          id: r.id,
          createdAt: r.created_time,
          title: String(r.description || '').split('\n')[0]
        });
        const extra = vidInsightMap.get(r.id);
        recordPlatformSnapshot(rec, 'fb_reel', {
          status: 'ok',
          views: extra?.views ?? r.views ?? 0,
          uniqueViews: extra?.uniqueViews ?? null,
          avgWatchMs: extra?.avgWatchMs ?? null,
          lengthSec: Number(r.length) || null,
          videoStatus: r.status?.video_status || '',
          permalink: r.permalink_url ? `https://www.facebook.com${r.permalink_url}` : ''
        });
      }
    })());
  }

  if (igUserId) {
    tasks.push((async () => {
      const [profile, reachRes, pvRes, mediaRes] = await Promise.all([
        graphGet(`/${encodeURIComponent(igUserId)}`, {
          fields: 'id,username,followers_count,media_count',
          access_token: accessToken
        }).catch(err => ({ __err: err.message })),
        graphGet(`/${encodeURIComponent(igUserId)}/insights`, {
          metric: 'reach',
          period: 'day',
          since,
          until,
          access_token: accessToken
        }).then(m => ({ status: 'ok', value: sumValues(m?.data?.[0]) })).catch(err => ({ status: 'unavailable', error: err.message })),
        graphGet(`/${encodeURIComponent(igUserId)}/insights`, {
          metric: 'profile_views',
          period: 'day',
          metric_type: 'total_value',
          since,
          until,
          access_token: accessToken
        }).then(pv => ({ status: 'ok', value: pv?.data?.[0]?.total_value?.value ?? sumValues(pv?.data?.[0]) })).catch(err => ({ status: 'unavailable', error: err.message })),
        graphGet(`/${encodeURIComponent(igUserId)}/media`, {
          fields: 'id,media_type,media_product_type,timestamp,permalink,caption,like_count,comments_count',
          limit: postLimit,
          access_token: accessToken
        }).catch(err => ({ __err: err.message, data: [] }))
      ]);

      result.instagram.profile = profile.__err ? { status: 'unavailable', error: profile.__err } : { status: 'ok', ...profile };
      result.instagram.accountMetrics = { reach: reachRes, profile_views: pvRes };
      if (mediaRes.__err) result.instagram.errors.push(`media: ${mediaRes.__err}`);

      await Promise.all((mediaRes.data || []).map(async m => {
        const isReel = m.media_product_type === 'REELS';
        const rec = matchOrCreateHistoryPost(history, cfg.id, 'ig', {
          id: m.id,
          createdAt: m.timestamp,
          mediaType: m.media_product_type || m.media_type,
          title: String(m.caption || '').split('\n')[0]
        });
        const slot = isReel ? 'ig_reel' : 'ig_carousel';
        if (!shouldFetchPostDetail(rec, { cutoffMs, activeExperimentIds, forceFull }) && rec.metrics?.[slot]) {
          return;
        }
        const wanted = isReel ? 'reach,views,saved,shares' : 'reach,saved,shares';
        try {
          const ins = await graphGet(`/${encodeURIComponent(m.id)}/insights`, {
            metric: wanted,
            access_token: accessToken
          });
          const payload = {
            status: 'ok',
            likes: m.like_count || 0,
            comments: m.comments_count || 0,
            permalink: m.permalink || ''
          };
          for (const item of ins?.data || []) {
            payload[item.name] = item?.values?.[0]?.value ?? 0;
          }
          recordPlatformSnapshot(rec, slot, payload);
        } catch (err) {
          recordPlatformSnapshot(rec, slot, {
            status: 'unavailable',
            error: err.message,
            likes: m.like_count || 0,
            comments: m.comments_count || 0,
            permalink: m.permalink || ''
          });
        }
      }));
    })());
  }

  await Promise.all(tasks);
  return result;
}

async function fetchYoutubeChannelSnapshot({ cfg, history, days }) {
  if (!isYoutubeConfigured(process.env, cfg)) {
    return { configured: false };
  }
  const creds = resolveYoutubeCredentials(process.env, cfg);
  try {
    const accessToken = await refreshYoutubeAccessToken(creds);
    const chRes = await fetch(
      `${YT_DATA_BASE}/channels?part=snippet,statistics,contentDetails&mine=true`,
      { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
    );
    const chData = await chRes.json().catch(() => ({}));
    if (!chRes.ok) throw new Error(chData?.error?.message || `HTTP ${chRes.status}`);

    const ch = chData?.items?.[0];
    const uploadsId = ch?.contentDetails?.relatedPlaylists?.uploads;
    const videoItems = [];
    if (uploadsId) {
      const plRes = await fetch(
        `${YT_DATA_BASE}/playlistItems?part=contentDetails&maxResults=25&playlistId=${encodeURIComponent(uploadsId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
      );
      const plData = await plRes.json().catch(() => ({}));
      const ids = (plData?.items || []).map(i => i?.contentDetails?.videoId).filter(Boolean);
      if (ids.length) {
        const vRes = await fetch(
          `${YT_DATA_BASE}/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(ids.join(','))}`,
          { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
        );
        const vData = await vRes.json().catch(() => ({}));
        videoItems.push(...(vData?.items || []));
      }
    }

    // Optional YouTube Analytics API retention probe (only works if yt-analytics.readonly scope is granted)
    const analyticsById = new Map();
    let analyticsStatus = { status: 'not_queried' };
    if (videoItems.length) {
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - Math.max(7, days) * 86400000).toISOString().slice(0, 10);
      const vidIds = videoItems.slice(0, 25).map(v => v.id).join(',');
      try {
        const yaUrl = `${YT_ANALYTICS_BASE}?ids=channel==MINE&startDate=${startDate}&endDate=${endDate}&metrics=views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained&dimensions=video&filters=${encodeURIComponent(`video==${vidIds}`)}`;
        const yaRes = await fetch(yaUrl, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
        const yaData = await yaRes.json().catch(() => ({}));
        if (yaRes.ok && Array.isArray(yaData?.rows)) {
          analyticsStatus = { status: 'ok', rows: yaData.rows.length };
          for (const row of yaData.rows) {
            analyticsById.set(row[0], {
              analyticsViews: Number(row[1]) || 0,
              estimatedMinutesWatched: Number(row[2]) || 0,
              averageViewDurationSec: Number(row[3]) || 0,
              averageViewPercentage: Number(row[4]) || 0,
              subscribersGained: Number(row[5]) || 0
            });
          }
        } else {
          analyticsStatus = { status: 'unavailable', error: yaData?.error?.message || `HTTP ${yaRes.status}` };
        }
      } catch (err) {
        analyticsStatus = { status: 'unavailable', error: err.message };
      }
    }

    for (const v of videoItems) {
      const rec = matchOrCreateHistoryPost(history, cfg.id, 'yt_short', {
        id: v.id,
        createdAt: v.snippet?.publishedAt,
        title: v.snippet?.title || ''
      });
      const ya = analyticsById.get(v.id) || {};
      recordPlatformSnapshot(rec, 'yt_short', {
        status: 'ok',
        views: Number(v.statistics?.viewCount || 0),
        likes: Number(v.statistics?.likeCount || 0),
        comments: Number(v.statistics?.commentCount || 0),
        ...ya,
        permalink: `https://youtube.com/shorts/${v.id}`
      });
    }

    return {
      configured: true,
      status: 'ok',
      channelTitle: ch?.snippet?.title || '',
      subscribers: Number(ch?.statistics?.subscriberCount || 0),
      totalViews: Number(ch?.statistics?.viewCount || 0),
      videoCount: Number(ch?.statistics?.videoCount || 0),
      analyticsStatus
    };
  } catch (err) {
    return { configured: true, status: 'unavailable', error: err.message };
  }
}

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

async function main() {
  await loadLocalEnv(path.join(REPO_ROOT, '.env'));
  const flags = parseSnapshotFlags(process.argv.slice(2));
  const nowMs = Date.now();
  const growthDir = path.join(REPO_ROOT, 'data', 'growth');
  const historyPath = path.join(growthDir, 'history.json');
  const experimentsPath = path.join(growthDir, 'experiments.json');
  const learningsPath = path.join(growthDir, 'learnings.json');

  const [history, experiments, learnings] = await Promise.all([
    readJsonSafe(historyPath, { version: 1, updatedAt: null, accounts: {}, posts: {} }),
    readJsonSafe(experimentsPath, { version: 1, updatedAt: null, experiments: [] }),
    readJsonSafe(learningsPath, { version: 1, updatedAt: null, rules: [], platformNotes: {} })
  ]);

  const forceFull = flags.full || Object.keys(history.posts || {}).length === 0;
  const effectiveDays = forceFull ? Math.max(flags.days, 30) : flags.days;
  const cutoffMs = nowMs - effectiveDays * 86400000;

  const activeExperimentIds = new Set();
  for (const exp of experiments.experiments || []) {
    if (exp.status === 'active') {
      for (const refs of Object.values(exp.variants || {})) {
        for (const r of refs || []) activeExperimentIds.add(r);
      }
    }
  }

  const targetChannels = flags.channel === 'all' ? ['telugu', 'india'] : [flags.channel];
  const snapshot = {
    generatedAt: new Date(nowMs).toISOString(),
    scanMode: forceFull ? `full_${effectiveDays}d` : `quick_${effectiveDays}d`,
    windowDays: effectiveDays,
    channels: {},
    experiments: [],
    learningsCount: Array.isArray(learnings.rules) ? learnings.rules.length : 0
  };

  for (const chId of targetChannels) {
    const cfg = await loadChannelConfig(REPO_ROOT, chId);
    const [imgState, vidState] = await Promise.all([
      loadState(path.join(REPO_ROOT, 'data', 'state', `${chId}.json`), 168),
      loadState(path.join(REPO_ROOT, 'data', 'state', `${chId}-video.json`), 168)
    ]);
    mergeRecipesIntoHistory(history, imgState.published, chId, 'carousel');
    mergeRecipesIntoHistory(history, vidState.published, chId, 'video');

    const { accessToken, igUserId, fbPageId } = resolveChannelCredentials(cfg);
    const [metaRes, ytRes, queueRes] = await Promise.all([
      fetchMetaChannelSnapshot({
        cfg,
        fbPageId,
        igUserId,
        accessToken,
        history,
        days: effectiveDays,
        cutoffMs,
        activeExperimentIds,
        forceFull
      }),
      fetchYoutubeChannelSnapshot({ cfg, history, days: effectiveDays }),
      (async () => {
        if (!flags.includeQueue) return { skipped: true };
        const { sheetId, webhookUrl } = resolveChannelSheetSource(cfg);
        if (!sheetId && !webhookUrl) return { configured: false };
        const [imgQ, vidQ] = await Promise.all([
          collectUnseenStories({ sheetId, webhookUrl, statusField: cfg.imageStatusColumn || 'status', seen: imgState.seen, recentPublished: imgState.published, maxAgeHours: cfg.constraints?.maxStoryAgeHours ?? 72 }),
          collectUnseenStories({ sheetId, webhookUrl, statusField: cfg.videoStatusColumn || 'video_status', seen: vidState.seen, recentPublished: vidState.published, maxAgeHours: cfg.constraints?.maxStoryAgeHours ?? 72 })
        ]);
        const mergedMap = new Map();
        for (const s of [...(imgQ.stories || []), ...(vidQ.stories || [])]) {
          if (!mergedMap.has(s.id)) mergedMap.set(s.id, scoreStoryReachPotential(s, cfg));
        }
        return {
          configured: true,
          imageSourceOk: imgQ.sourceOk,
          videoSourceOk: vidQ.sourceOk,
          carouselReadyCount: (imgQ.stories || []).length,
          videoReadyCount: (vidQ.stories || []).length,
          readyCandidates: [...mergedMap.values()].sort((a, b) => b.score - a.score).slice(0, 15)
        };
      })()
    ]);

    const accountStats = {
      updatedAt: snapshot.generatedAt,
      facebookFollowers: metaRes.facebook.pageInfo?.followers_count ?? null,
      instagramFollowers: metaRes.instagram.profile?.followers_count ?? null,
      youtubeSubscribers: ytRes.subscribers ?? null
    };
    history.accounts[chId] = accountStats;

    const topPostCandidate = Object.values(history?.posts || {})
      .filter(p => p && p.channelId === chId && (p.publishedAtMs || 0) >= cutoffMs)
      .map(p => ({ p, m: formatSheetMetricRow(p, nowMs) }))
      .filter(x => Number.isFinite(Number(x.m.totalViews)) && Number(x.m.totalViews) > 0)
      .sort((a, b) => Number(b.m.totalViews) - Number(a.m.totalViews))[0];

    snapshot.channels[chId] = {
      postingBrand: cfg.postingBrand,
      locationPageIdsCount: Object.keys(cfg.locationPageIds || {}).length,
      accounts: accountStats,
      meta: metaRes,
      youtube: ytRes,
      formats: computeFormatSummary(history, chId, cutoffMs),
      topPost: topPostCandidate ? {
        title: String(topPostCandidate.p.title || '').trim(),
        views: Number(topPostCandidate.m.totalViews),
        formatType: topPostCandidate.p.formatType || '',
        perfSummary: topPostCandidate.m.perfSummary || '',
        permalink: topPostCandidate.p.metrics?.ig_reel?.permalink
          || topPostCandidate.p.metrics?.ig_carousel?.permalink
          || topPostCandidate.p.metrics?.fb_reel?.permalink
          || topPostCandidate.p.metrics?.yt_short?.permalink
          || ''
      } : null,
      queue: queueRes
    };
  }

  snapshot.experiments = evaluateExperiments(experiments, history, nowMs);
  history.updatedAt = snapshot.generatedAt;

  await fs.mkdir(growthDir, { recursive: true });
  await fs.writeFile(historyPath, JSON.stringify(history, null, 2) + '\n', 'utf8');
  await fs.mkdir(path.join(REPO_ROOT, 'out'), { recursive: true });
  const outPath = path.join(REPO_ROOT, 'out', 'growth-snapshot.json');
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');

  console.log(`EnrootOne Growth Snapshot (${snapshot.scanMode}) -> ${outPath}`);
  const syncSheetFlag = process.argv.includes('--sync-sheet');
  const archiveSheetFlag = process.argv.includes('--archive-sheet');
  const archivedHooks = new Set();
  for (const [chId, ch] of Object.entries(snapshot.channels)) {
    const f = ch.formats;
    console.log(`\n[${chId}] ${ch.postingBrand} | locationPageIds=${ch.locationPageIdsCount}`);
    console.log(`  IG Reels (${f.ig_reel.count}): medianViews=${f.ig_reel.medianViews ?? 'N/A'} zeroViews=${f.ig_reel.zeroViewsCount} saved=${f.ig_reel.totalSaved} shares=${f.ig_reel.totalShares}`);
    console.log(`  IG Feed/Carousels (${f.ig_carousel.count}): medianReach=${f.ig_carousel.medianReach ?? 'N/A'} zeroReach=${f.ig_carousel.zeroReachCount} saved=${f.ig_carousel.totalSaved} shares=${f.ig_carousel.totalShares}`);
    console.log(`  FB Reels (${f.fb_reel.count}): medianViews=${f.fb_reel.medianViews ?? 'N/A'} zeroViews=${f.fb_reel.zeroViewsCount} medianWatchMs=${f.fb_reel.medianAvgWatchMs ?? 'N/A'}`);
    console.log(`  YT Shorts (${f.yt_short.count}): status=${ch.youtube.status || (ch.youtube.configured ? 'ok' : 'not_configured')}${ch.youtube.error ? ` (${ch.youtube.error})` : ''}`);
    if (ch.queue?.readyCandidates?.length) {
      console.log(`  Sheet READY scored: ${ch.queue.readyCandidates.length} (Top: "${ch.queue.readyCandidates[0].title.slice(0, 60)}" [${ch.queue.readyCandidates[0].grade}/${ch.queue.readyCandidates[0].score}])`);
    }

    if (syncSheetFlag || archiveSheetFlag) {
      const cfg = await loadChannelConfig(REPO_ROOT, chId);
      const { webhookUrl } = resolveChannelSheetSource(cfg);
      if (!webhookUrl) {
        console.warn(`  [${chId}] Sheet sync/archive skipped: missing SHEET_WEBHOOK_URL_${cfg.envPrefix}`);
        continue;
      }
      if (syncSheetFlag) {
        const metricsPayload = buildSheetMetricsPayload(history, chId);
        const playbookRows = buildGrowthPlaybookRows(ch, history, learnings, snapshot.experiments, chId);
        for (const payload of [metricsPayload, { action: 'updatePlaybook', rows: playbookRows }]) {
          try {
            const res = await fetch(webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(15000),
              body: JSON.stringify(payload)
            });
            const txt = await res.text();
            console.log(`  [${chId}] Sheet ${payload.action}: HTTP ${res.status} ${txt.slice(0, 120)}`);
          } catch (err) {
            console.warn(`  [${chId}] Sheet ${payload.action} failed: ${err.message}`);
          }
        }
      }
      if (archiveSheetFlag && !archivedHooks.has(webhookUrl)) {
        archivedHooks.add(webhookUrl);
        try {
          const sep = webhookUrl.includes('?') ? '&' : '?';
          const archRes = await fetch(`${webhookUrl}${sep}action=archive`, { signal: AbortSignal.timeout(20000) });
          const archTxt = await archRes.text();
          console.log(`  [${chId}] Sheet archive cleanup: HTTP ${archRes.status} ${archTxt.slice(0, 120)}`);
        } catch (err) {
          console.warn(`  [${chId}] Sheet archive cleanup failed: ${err.message}`);
        }
      }
    }
  }

  if (archiveSheetFlag || process.argv.includes('--prune-web')) {
    const pruneRes = await pruneExpiredWebShards({ repoRoot: REPO_ROOT });
    if (pruneRes.removedFiles.length || pruneRes.preservedGuides) {
      console.log(`Web archive prune (<${pruneRes.cutoffDateStr}): removed=${pruneRes.removedFiles.length} shard(s), preservedGuides=${pruneRes.preservedGuides}`);
    }
  }

  if (process.argv.includes('--notify-telegram')) {
    const sent = await notifyTelegramNightlySummary(snapshot, process.env);
    console.log(`Telegram nightly summary: ${sent ? 'sent' : 'skipped (missing TELEGRAM secrets)'}`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(err => {
    console.error('Growth snapshot failed:', err.message);
    process.exit(1);
  });
}

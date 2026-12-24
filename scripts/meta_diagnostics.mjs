/**
 * EnrootOne Meta Diagnostics — read-only Facebook Page / Reels / Video audit
 *
 * Run:
 *   META_FB_PAGE_ID=... META_PAGE_ACCESS_TOKEN=... node scripts/meta_diagnostics.mjs
 *
 * Optional:
 *   META_GRAPH_VERSION=v21.0
 *   META_DIAGNOSTICS_DAYS=30
 *   META_DIAGNOSTICS_POST_LIMIT=100
 *   META_DIAGNOSTICS_OUT=out/meta-diagnostics
 *
 * This script NEVER publishes, edits, comments, deletes, or changes Page settings.
 * Unsupported metrics and permission errors are retained as errors, never converted to zero.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv } from '../src/automation/env_loader.mjs';
import { resolvePageAccessToken } from '../src/automation/meta_publisher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const VERSION = process.env.META_GRAPH_VERSION || 'v21.0';
const BASE = `https://graph.facebook.com/${VERSION}`;
let PAGE_ID = '';
let RAW_TOKEN = '';
const DAYS = Math.max(1, Number(process.env.META_DIAGNOSTICS_DAYS || 30));
const LIMIT = Math.min(100, Math.max(1, Number(process.env.META_DIAGNOSTICS_POST_LIMIT || 100)));
const OUT = process.env.META_DIAGNOSTICS_OUT || 'out/meta-diagnostics';
const TIMEOUT_MS = 25000;

let TOKEN = '';
const now = new Date();
const since = Math.floor((now.getTime() - DAYS * 86400000) / 1000);
const report = {
  generatedAt: now.toISOString(),
  graphApiVersion: VERSION,
  pageId: '',
  windowDays: DAYS,
  permissionsAndApi: {},
  page: {},
  pageInsights: {},
  posts: [],
  reels: [],
  videos: [],
  errors: [],
  notes: [
    'This is a read-only diagnostic. It does not change publishing or distribution.',
    'Unavailable metrics are represented as unavailable/error, not zero.',
    'Recommendation-source breakdown is not assumed to be exposed by every Graph API endpoint.',
    'A successful publish API response does not prove recommendation distribution.'
  ]
};

function redactError(message = '') {
  return String(message).replace(/access_token=[^&\s]+/gi, 'access_token=[REDACTED]');
}

async function get(endpoint, params = {}, { allowError = false } = {}) {
  const isFullUrl = /^https?:\/\//i.test(String(endpoint || ''));
  const url = isFullUrl ? new URL(endpoint) : new URL(`${BASE}${endpoint}`);
  const merged = isFullUrl ? params : { ...params, access_token: TOKEN };
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value));
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) {
      const error = {
        httpStatus: response.status,
        code: data?.error?.code ?? null,
        subcode: data?.error?.error_subcode ?? null,
        type: data?.error?.type ?? null,
        message: redactError(data?.error?.message || `HTTP ${response.status}`),
        endpoint: isFullUrl ? url.pathname : endpoint
      };
      if (allowError) return { __error: error };
      throw Object.assign(new Error(error.message), { meta: error });
    }
    return data;
  } catch (err) {
    if (allowError) {
      return { __error: err.meta || { endpoint: isFullUrl ? url.pathname : endpoint, message: redactError(err.message) } };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function recordError(area, error) {
  const item = {
    area,
    ...(error?.meta || {}),
    message: redactError(error?.meta?.message || error?.message || String(error))
  };
  report.errors.push(item);
  return item;
}

async function paginate(endpoint, params = {}, maxItems = 500) {
  const all = [];
  let next = null;
  let first = true;
  let pages = 0;
  while (all.length < maxItems) {
    const data = first
      ? await get(endpoint, { ...params, limit: Math.min(100, maxItems) })
      : await get(next);
    first = false;
    pages++;
    if (Array.isArray(data.data)) all.push(...data.data);
    next = data.paging?.next || null;
    if (!next || pages >= 100) break;
  }
  return { data: all.slice(0, maxItems), pages, truncated: Boolean(next) };
}

async function tryFields(endpoint, fieldSets) {
  let lastError = null;
  for (const fields of fieldSets) {
    const result = await get(endpoint, { fields }, { allowError: true });
    if (!result.__error) return { data: result, fieldsUsed: fields };
    lastError = result.__error;
  }
  return { error: lastError };
}

function formatMetricItem(item) {
  return {
    name: item.name,
    period: item.period,
    title: item.title,
    description: item.description,
    values: item.values || [],
    total_value: item.total_value || null,
    breakdowns: item.breakdowns || null
  };
}

async function mapLimit(items, limit, fn) {
  if (!items.length) return [];
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker)
  );
  return results;
}

async function readMetricSeries(endpoint, metric, params = {}) {
  const result = await get(endpoint, { metric, ...params }, { allowError: true });
  if (result.__error) return { status: 'unavailable', error: result.__error };
  return {
    status: 'ok',
    data: (result.data || []).map(formatMetricItem)
  };
}

async function readMetrics(endpoint, metrics, params = {}) {
  if (!metrics.length) return {};
  const batch = await get(endpoint, { metric: metrics.join(','), ...params }, { allowError: true });
  if (!batch.__error) {
    const byName = new Map();
    for (const item of batch.data || []) {
      const list = byName.get(item.name) || [];
      list.push(formatMetricItem(item));
      byName.set(item.name, list);
    }
    const out = {};
    for (const metric of metrics) {
      out[metric] = { status: 'ok', data: byName.get(metric) || [] };
    }
    return out;
  }
  // Fallback in parallel so one deprecated/permission-gated metric never hides all others.
  const entries = await mapLimit(metrics, 8, async metric => [
    metric,
    await readMetricSeries(endpoint, metric, params)
  ]);
  return Object.fromEntries(entries);
}

const PAGE_METRICS = [
  'page_media_view',
  'page_total_media_view_unique',
  'page_views_total',
  'page_post_engagements',
  'page_video_views',
  'page_video_views_organic',
  'page_video_views_paid',
  'page_daily_follows_unique',
  'page_follows',
  'page_posts_impressions',
  'page_posts_impressions_organic_unique',
  'page_actions_post_reactions_total'
];

const VIDEO_METRICS = [
  'total_video_views',
  'total_video_views_unique',
  'total_video_views_autoplayed',
  'total_video_views_clicked_to_play',
  'total_video_views_organic',
  'total_video_views_organic_unique',
  'total_video_views_paid',
  'total_video_views_paid_unique',
  'total_video_views_sound_on',
  'total_video_complete_views',
  'total_video_complete_views_unique',
  'post_impressions_unique',
  'post_video_avg_time_watched',
  'post_video_followers',
  'post_video_likes_by_reaction_type',
  'post_video_retention_graph',
  'post_video_social_actions',
  'post_video_view_time'
];

const POST_METRICS = [
  'post_media_view',
  'post_total_media_view_unique',
  'post_clicks',
  'post_clicks_by_type',
  'post_reactions_like_total',
  'post_reactions_love_total',
  'post_reactions_wow_total',
  'post_reactions_haha_total',
  'post_reactions_sorry_total',
  'post_reactions_anger_total',
  'post_activity_by_action_type',
  'post_video_avg_time_watched',
  'post_video_view_time',
  'post_video_retention_graph',
  'post_video_followers',
  'post_video_social_actions'
];

function isVideoPost(item) {
  const attachments = item?.attachments?.data || [];
  return attachments.some(a =>
    a?.media_type === 'video' || String(a?.type || '').toLowerCase().includes('video')
  );
}

async function inspectMediaObject(kind, item) {
  const id = item.id;
  const out = {
    kind,
    id,
    created_time: item.created_time || null,
    permalink_url: item.permalink_url || null,
    description: item.description || item.message || null,
    length: item.length ?? null,
    viewsField: item.views ?? null,
    status: item.status ?? null,
    reactions: item.reactions?.summary?.total_count ?? null,
    comments: item.comments?.summary?.total_count ?? null,
    shares: item.shares?.count ?? null,
    insights: {}
  };

  if (kind === 'post') {
    const hasVideo = isVideoPost(item);
    const postMetrics = hasVideo
      ? POST_METRICS
      : POST_METRICS.filter(m => !m.startsWith('post_video_'));
    const [videoInsights, postInsights] = await Promise.all([
      hasVideo
        ? readMetrics(`/${encodeURIComponent(id)}/video_insights`, POST_METRICS)
        : Promise.resolve({ status: 'skipped_non_video' }),
      readMetrics(`/${encodeURIComponent(id)}/insights`, postMetrics)
    ]);
    out.insights = videoInsights;
    out.postInsights = postInsights;
    return out;
  }

  out.insights = await readMetrics(`/${encodeURIComponent(id)}/video_insights`, VIDEO_METRICS);
  return out;
}

async function collectEdgeItems(edge, fieldSets, errorArea) {
  const firstPage = await tryFields(`/${encodeURIComponent(PAGE_ID)}/${edge}`, fieldSets);
  if (!firstPage.data?.data) {
    if (firstPage.error) recordError(errorArea, firstPage.error);
    return { items: [], pagination: { error: firstPage.error || null } };
  }
  const items = [...firstPage.data.data];
  let next = firstPage.data.paging?.next || null;
  let pages = 1;
  while (next && items.length < LIMIT && pages < 100) {
    const pageData = await get(next, {}, { allowError: true });
    if (pageData.__error) {
      recordError(`${edge}_pagination`, pageData.__error);
      break;
    }
    items.push(...(pageData.data || []));
    next = pageData.paging?.next || null;
    pages++;
  }
  const sliced = items.slice(0, LIMIT);
  return {
    items: sliced,
    pagination: {
      count: sliced.length,
      fieldsUsed: firstPage.fieldsUsed,
      pages,
      truncatedAtLimit: Boolean(next) || items.length > LIMIT
    }
  };
}

async function main() {
  await loadLocalEnv(path.join(REPO_ROOT, '.env'));
  PAGE_ID = String(process.env.META_FB_PAGE_ID || process.env.META_FB_PAGE_ID_TELUGU || process.env.META_FB_PAGE_ID_TSAP || '').trim();
  RAW_TOKEN = String(process.env.META_PAGE_ACCESS_TOKEN || process.env.META_PAGE_ACCESS_TOKEN_TELUGU || process.env.META_PAGE_ACCESS_TOKEN_TSAP || '').trim();
  if (!PAGE_ID || !RAW_TOKEN) {
    console.error('Missing META_FB_PAGE_ID or META_PAGE_ACCESS_TOKEN.');
    process.exit(2);
  }
  report.pageId = PAGE_ID;
  TOKEN = await resolvePageAccessToken(PAGE_ID, RAW_TOKEN);
  console.log(`EnrootOne Meta diagnostics: Page ${PAGE_ID}, ${DAYS} days, Graph ${VERSION}`);

  const identity = await tryFields('/me', ['id,name']);
  report.permissionsAndApi.identity = identity;
  const debug = await get('/debug_token', {
    input_token: TOKEN,
    access_token: TOKEN
  }, { allowError: true });
  report.permissionsAndApi.tokenDebug = debug.__error
    ? { status: 'unavailable', error: debug.__error }
    : {
        status: 'ok',
        app_id: debug.data?.app_id ?? null,
        type: debug.data?.type ?? null,
        is_valid: debug.data?.is_valid ?? null,
        expires_at: debug.data?.expires_at ?? null,
        data_access_expires_at: debug.data?.data_access_expires_at ?? null,
        scopes: debug.data?.scopes ?? [],
        granular_scopes: debug.data?.granular_scopes ?? []
      };

  const page = await tryFields(`/${encodeURIComponent(PAGE_ID)}`, [
    'id,name,link,category,fan_count,followers_count,verification_status'
  ]);
  report.page = page.data || { error: page.error };

  report.pageInsights = await readMetrics(
    `/${encodeURIComponent(PAGE_ID)}/insights`,
    PAGE_METRICS,
    { period: 'day', since, until: Math.floor(Date.now() / 1000) }
  );

  const postFields = [
    'id,created_time,permalink_url,message,shares,reactions.summary(true),comments.summary(true),attachments{media_type,type,url,target}'
  ];
  const postsResult = await paginate(
    `/${encodeURIComponent(PAGE_ID)}/published_posts`,
    { fields: postFields[0], since, until: Math.floor(Date.now() / 1000) },
    LIMIT
  ).catch(err => {
    recordError('published_posts', err);
    return { data: [], pages: 0, truncated: false };
  });
  report.postsPagination = {
    count: postsResult.data.length,
    pages: postsResult.pages,
    truncatedAtLimit: postsResult.truncated
  };
  report.posts = await mapLimit(postsResult.data, 10, post => inspectMediaObject('post', post));

  const mediaFieldSets = [
    'id,created_time,permalink_url,description,views,length,status',
    'id,created_time,permalink_url,description,length,status',
    'id,created_time,permalink_url,description'
  ];

  const [reelsCollected, videosCollected] = await Promise.all([
    collectEdgeItems('video_reels', mediaFieldSets, 'video_reels_edge'),
    collectEdgeItems('videos', mediaFieldSets, 'videos_edge')
  ]);
  report.reelsPagination = reelsCollected.pagination;
  report.videosPagination = videosCollected.pagination;

  const [reels, videos] = await Promise.all([
    mapLimit(reelsCollected.items, 10, reel => inspectMediaObject('reel', reel)),
    mapLimit(videosCollected.items, 10, video => inspectMediaObject('video', video))
  ]);
  report.reels = reels;
  report.videos = videos;

  report.interpretation = {
    apiPublishingProof: 'Compare these IDs with EnrootOne publish logs; this collector cannot infer upload method by itself.',
    distributionProof: 'Organic views/reach are not the same as recommendation-source views.',
    recommendationSource: 'Only report recommendation-source distribution if Meta exposes a supported metric or Insights UI export for this Page/post.',
    zeroVsUnavailable: 'Check each metric.status. Only status=ok with numeric value 0 is a measured zero.',
    caveat: 'Some metrics/fields may be unavailable, deprecated, permission-gated, or unsupported for this Page/API version.'
  };

  await fs.mkdir(OUT, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const jsonPath = path.join(OUT, `meta-diagnostics-${PAGE_ID}-${stamp}.json`);
  await fs.writeFile(jsonPath, JSON.stringify(report, null, 2), 'utf8');

  const summary = [
    `# EnrootOne Meta Diagnostics (${report.page?.name || PAGE_ID})`,
    '',
    `- Generated: ${report.generatedAt}`,
    `- Page ID: ${PAGE_ID}`,
    `- Graph API: ${VERSION}`,
    `- Window: ${DAYS} days`,
    `- Posts: ${report.posts.length}`,
    `- Reels: ${report.reels.length}`,
    `- Videos: ${report.videos.length}`,
    `- Errors/unavailable endpoints: ${report.errors.length}`,
    '',
    '## Key interpretation',
    '- Organic views/reach do not prove recommendation-source distribution.',
    '- A metric error or missing permission is not a zero.',
    '- Correlate each returned ID with EnrootOne publishing logs.',
    '',
    '## API errors',
    ...(report.errors.length
      ? report.errors.map(e => `- ${e.area}: ${e.message} (HTTP ${e.httpStatus ?? 'n/a'}, code ${e.code ?? 'n/a'})`)
      : ['- None recorded'])
  ].join('\n');
  const mdPath = path.join(OUT, `meta-diagnostics-${PAGE_ID}-${stamp}.md`);
  await fs.writeFile(mdPath, summary, 'utf8');

  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n\n`, 'utf8');
  }
  console.log(`\nJSON: ${jsonPath}\nMarkdown: ${mdPath}`);
}

main().catch(err => {
  console.error('Meta diagnostics failed:', redactError(err.message));
  process.exit(1);
});

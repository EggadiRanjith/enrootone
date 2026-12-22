import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePageAccessToken } from '../src/automation/meta_publisher.mjs';
import { isYoutubeConfigured, refreshYoutubeAccessToken, resolveYoutubeCredentials } from '../src/automation/youtube_publisher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

async function graphGet(endpoint, params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const url = `${GRAPH_BASE}${endpoint}?${qs.toString()}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
  return data;
}

function sumInsightValues(metricObj) {
  const vals = Array.isArray(metricObj?.values) ? metricObj.values : [];
  return vals.reduce((acc, item) => acc + (Number(item?.value) || 0), 0);
}

async function fetchFacebook30d({ fbPageId, accessToken }) {
  if (!fbPageId || !accessToken) return { configured: false };
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);
  const since = Math.floor((Date.now() - 30 * 24 * 3600 * 1000) / 1000);
  const until = Math.floor(Date.now() / 1000);

  let pageInfo = {};
  try {
    pageInfo = await graphGet(`/${encodeURIComponent(fbPageId)}`, {
      fields: 'id,name,fan_count,followers_count,link',
      access_token: pageToken
    });
  } catch (err) {
    pageInfo = { error: err.message };
  }

  const pageMetrics = {};
  for (const metric of [
    'page_views_total',
    'page_post_engagements',
    'page_video_views',
    'page_daily_follows_unique',
    'page_follows'
  ]) {
    try {
      const m = await graphGet(`/${encodeURIComponent(fbPageId)}/insights`, {
        metric,
        period: 'day',
        since,
        until,
        access_token: pageToken
      });
      pageMetrics[metric] = sumInsightValues(m?.data?.[0]);
    } catch (err) {
      pageMetrics[metric] = `ERR: ${err.message}`;
    }
  }

  let recentPosts = [];
  try {
    const postsRes = await graphGet(`/${encodeURIComponent(fbPageId)}/published_posts`, {
      fields: 'id,created_time,permalink_url,message,shares,reactions.summary(true),comments.summary(true)',
      limit: 20,
      access_token: pageToken
    });
    recentPosts = await Promise.all((postsRes?.data || []).map(async p => {
      let postReach = null;
      let postImpressions = null;
      try {
        const pi = await graphGet(`/${encodeURIComponent(p.id)}/insights`, {
          metric: 'post_impressions_unique,post_impressions',
          access_token: pageToken
        });
        for (const item of pi?.data || []) {
          if (item.name === 'post_impressions_unique') postReach = item?.values?.[0]?.value ?? 0;
          if (item.name === 'post_impressions') postImpressions = item?.values?.[0]?.value ?? 0;
        }
      } catch (_) {}
      return {
        id: p.id,
        createdTime: p.created_time,
        permalink: p.permalink_url || '',
        title: String(p.message || '').split('\n')[0].slice(0, 80),
        reach: postReach,
        impressions: postImpressions,
        reactions: p.reactions?.summary?.total_count || 0,
        comments: p.comments?.summary?.total_count || 0,
        shares: p.shares?.count || 0
      };
    }));
  } catch (err) {
    recentPosts = [{ error: err.message }];
  }

  let recentReels = [];
  try {
    const reelsRes = await graphGet(`/${encodeURIComponent(fbPageId)}/video_reels`, {
      fields: 'id,created_time,permalink_url,description,views,length,status',
      limit: 20,
      access_token: pageToken
    });
    recentReels = (reelsRes?.data || []).map(v => ({
      id: v.id,
      createdTime: v.created_time,
      permalink: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : '',
      title: String(v.description || '').split('\n')[0].slice(0, 80),
      views: v.views ?? 0,
      status: v.status?.video_status || ''
    }));
  } catch (err) {
    recentReels = [{ error: err.message }];
  }

  let recentVideos = [];
  try {
    const vidsRes = await graphGet(`/${encodeURIComponent(fbPageId)}/videos`, {
      fields: 'id,created_time,permalink_url,description,views,length,status',
      limit: 20,
      access_token: pageToken
    });
    recentVideos = await Promise.all((vidsRes?.data || []).map(async v => {
      let videoInsights = {};
      try {
        const vi = await graphGet(`/${encodeURIComponent(v.id)}/video_insights`, {
          metric: 'total_video_views,total_video_views_unique,total_video_avg_time_watched',
          access_token: pageToken
        });
        for (const item of vi?.data || []) {
          videoInsights[item.name] = item?.values?.[0]?.value ?? 0;
        }
      } catch (_) {}
      return {
        id: v.id,
        createdTime: v.created_time,
        permalink: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : '',
        title: String(v.description || '').split('\n')[0].slice(0, 80),
        lengthSec: v.length || 0,
        status: v.status?.video_status || '',
        views: videoInsights.total_video_views ?? v.views ?? 0,
        uniqueViews: videoInsights.total_video_views_unique ?? null,
        avgWatchMs: videoInsights.total_video_avg_time_watched ?? null
      };
    }));
  } catch (err) {
    recentVideos = [{ error: err.message }];
  }

  return {
    configured: true,
    pageInfo,
    pageMetrics30d: pageMetrics,
    recentPosts,
    recentReels,
    recentVideos
  };
}

async function fetchInstagram30d({ igUserId, accessToken }) {
  if (!igUserId || !accessToken) return { configured: false };
  const since = Math.floor((Date.now() - 30 * 24 * 3600 * 1000) / 1000);
  const until = Math.floor(Date.now() / 1000);

  let profile = {};
  try {
    profile = await graphGet(`/${encodeURIComponent(igUserId)}`, {
      fields: 'id,username,followers_count,media_count',
      access_token: accessToken
    });
  } catch (err) {
    profile = { error: err.message };
  }

  const accountMetrics = {};
  try {
    const m = await graphGet(`/${encodeURIComponent(igUserId)}/insights`, {
      metric: 'reach',
      period: 'day',
      since,
      until,
      access_token: accessToken
    });
    accountMetrics.reach = sumInsightValues(m?.data?.[0]);
  } catch (err) {
    accountMetrics.reach = `ERR: ${err.message}`;
  }
  try {
    const pv = await graphGet(`/${encodeURIComponent(igUserId)}/insights`, {
      metric: 'profile_views',
      period: 'day',
      metric_type: 'total_value',
      since,
      until,
      access_token: accessToken
    });
    accountMetrics.profile_views = pv?.data?.[0]?.total_value?.value ?? sumInsightValues(pv?.data?.[0]);
  } catch (err) {
    accountMetrics.profile_views = `ERR: ${err.message}`;
  }

  let recentMedia = [];
  try {
    const mediaRes = await graphGet(`/${encodeURIComponent(igUserId)}/media`, {
      fields: 'id,media_type,media_product_type,timestamp,permalink,caption,like_count,comments_count',
      limit: 20,
      access_token: accessToken
    });
    recentMedia = await Promise.all((mediaRes?.data || []).map(async m => {
      const insights = {};
      const wanted = m.media_product_type === 'REELS'
        ? 'reach,views,saved,shares'
        : 'reach,saved,shares';
      try {
        const ins = await graphGet(`/${encodeURIComponent(m.id)}/insights`, {
          metric: wanted,
          access_token: accessToken
        });
        for (const item of ins?.data || []) {
          insights[item.name] = item?.values?.[0]?.value ?? 0;
        }
      } catch (_) {}
      return {
        id: m.id,
        type: m.media_product_type || m.media_type,
        timestamp: m.timestamp,
        permalink: m.permalink || '',
        title: String(m.caption || '').split('\n')[0].slice(0, 80),
        likes: m.like_count || 0,
        comments: m.comments_count || 0,
        ...insights
      };
    }));
  } catch (err) {
    recentMedia = [{ error: err.message }];
  }

  return {
    configured: true,
    profile,
    accountMetrics30d: accountMetrics,
    recentMedia
  };
}

async function fetchYoutubeSummary(channel) {
  if (!isYoutubeConfigured(process.env, channel)) {
    return { configured: false };
  }
  const creds = resolveYoutubeCredentials(process.env, channel);
  try {
    const accessToken = await refreshYoutubeAccessToken(creds);
    const chRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
      { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
    );
    const chData = await chRes.json().catch(() => ({}));
    if (!chRes.ok) throw new Error(chData?.error?.message || `HTTP ${chRes.status}`);
    const ch = chData?.items?.[0];
    const uploadsId = ch?.contentDetails?.relatedPlaylists?.uploads;
    let recentVideos = [];
    if (uploadsId) {
      const plRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=15&playlistId=${encodeURIComponent(uploadsId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
      );
      const plData = await plRes.json().catch(() => ({}));
      const ids = (plData?.items || []).map(i => i?.contentDetails?.videoId).filter(Boolean);
      if (ids.length) {
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ids.join(','))}`,
          { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }
        );
        const vData = await vRes.json().catch(() => ({}));
        recentVideos = (vData?.items || []).map(v => ({
          id: v.id,
          publishedAt: v.snippet?.publishedAt,
          title: String(v.snippet?.title || '').slice(0, 80),
          views: Number(v.statistics?.viewCount || 0),
          likes: Number(v.statistics?.likeCount || 0),
          comments: Number(v.statistics?.commentCount || 0)
        }));
      }
    }
    return {
      configured: true,
      channelTitle: ch?.snippet?.title || '',
      subscribers: Number(ch?.statistics?.subscriberCount || 0),
      totalViews: Number(ch?.statistics?.viewCount || 0),
      videoCount: Number(ch?.statistics?.videoCount || 0),
      recentVideos
    };
  } catch (err) {
    return { configured: true, error: err.message };
  }
}

function buildMarkdownSummary(report) {
  const lines = ['# EnrootOne 30-Day Insights & Diagnostics', ''];
  for (const [chId, ch] of Object.entries(report.channels)) {
    lines.push(`## Channel: \`${chId}\` (${ch.postingBrand})`);
    const fb = ch.facebook;
    if (!fb.configured) {
      lines.push('- **Facebook:** Not configured');
    } else {
      lines.push(`- **Facebook Page:** ${fb.pageInfo?.name || fb.pageInfo?.id || 'Unknown'} | Followers: **${fb.pageInfo?.followers_count ?? 'N/A'}** | Fans: **${fb.pageInfo?.fan_count ?? 'N/A'}**`);
      lines.push(`  - 30d Page Views: **${fb.pageMetrics30d?.page_views_total ?? 'N/A'}** | Engagement: **${fb.pageMetrics30d?.page_post_engagements ?? 'N/A'}** | Video Views: **${fb.pageMetrics30d?.page_video_views ?? 'N/A'}** | New Follows: **${fb.pageMetrics30d?.page_daily_follows_unique ?? 'N/A'}**`);
      if (Array.isArray(fb.recentPosts) && fb.recentPosts.length && !fb.recentPosts[0]?.error) {
        lines.push(`  - **Recent FB Feed Posts (${fb.recentPosts.length}):**`);
        for (const p of fb.recentPosts.slice(0, 15)) {
          lines.push(`    - ${p.createdTime?.slice(0, 10) || ''} | reach=${p.reach ?? 'N/A'} impr=${p.impressions ?? 'N/A'} react=${p.reactions} comm=${p.comments} shares=${p.shares} | ${p.title}`);
        }
      }
      if (Array.isArray(fb.recentReels) && fb.recentReels.length && !fb.recentReels[0]?.error) {
        lines.push(`  - **Recent FB Explicit Reels (${fb.recentReels.length}):**`);
        for (const r of fb.recentReels.slice(0, 15)) {
          lines.push(`    - ${r.createdTime?.slice(0, 10) || ''} | views=**${r.views}** status=${r.status} | ${r.title}`);
        }
      }
      if (Array.isArray(fb.recentVideos) && fb.recentVideos.length && !fb.recentVideos[0]?.error) {
        lines.push(`  - **Recent FB Videos (${fb.recentVideos.length}):**`);
        for (const v of fb.recentVideos.slice(0, 15)) {
          lines.push(`    - ${v.createdTime?.slice(0, 10) || ''} | views=**${v.views}** (unique=${v.uniqueViews ?? 'N/A'}) | avgWatchMs=${v.avgWatchMs ?? 'N/A'} | ${v.title}`);
        }
      }
    }

    const ig = ch.instagram;
    if (!ig.configured) {
      lines.push('- **Instagram:** Not configured');
    } else {
      lines.push(`- **Instagram:** @${ig.profile?.username || 'Unknown'} | Followers: **${ig.profile?.followers_count ?? 'N/A'}** | 30d Reach: **${ig.accountMetrics30d?.reach ?? 'N/A'}** | Profile Views: **${ig.accountMetrics30d?.profile_views ?? 'N/A'}**`);
      if (Array.isArray(ig.recentMedia) && ig.recentMedia.length && !ig.recentMedia[0]?.error) {
        lines.push(`  - **Recent IG Media (${ig.recentMedia.length}):**`);
        for (const m of ig.recentMedia.slice(0, 15)) {
          lines.push(`    - ${m.timestamp?.slice(0, 10) || ''} [${m.type}] | reach=**${m.reach ?? 'N/A'}** views=**${m.views ?? 'N/A'}** likes=${m.likes} saved=${m.saved ?? 0} shares=${m.shares ?? 0} | ${m.title}`);
        }
      }
    }

    const yt = ch.youtube;
    if (!yt.configured) {
      lines.push('- **YouTube:** Not configured');
    } else if (yt.error) {
      lines.push(`- **YouTube Error:** \`${yt.error}\``);
    } else {
      lines.push(`- **YouTube:** ${yt.channelTitle} | Subscribers: **${yt.subscribers}** | Total Views: **${yt.totalViews}** | Videos: **${yt.videoCount}**`);
      for (const v of (yt.recentVideos || []).slice(0, 5)) {
        lines.push(`  - ${v.publishedAt?.slice(0, 10) || ''} | views=**${v.views}** likes=${v.likes} | ${v.title}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function main() {
  const report = { generatedAt: new Date().toISOString(), channels: {} };
  for (const chId of ['ts-ap', 'india']) {
    const cfg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'config/channels', `${chId}.json`), 'utf8'));
    const prefix = cfg.envPrefix || 'TSAP';
    const isDefault = chId === 'ts-ap';
    const accessToken = String(process.env[`META_PAGE_ACCESS_TOKEN_${prefix}`] || (isDefault ? process.env.META_PAGE_ACCESS_TOKEN : '') || '').trim();
    const igUserId = String(process.env[`META_IG_USER_ID_${prefix}`] || (isDefault ? process.env.META_IG_USER_ID : '') || '').trim();
    const fbPageId = String(process.env[`META_FB_PAGE_ID_${prefix}`] || (isDefault ? process.env.META_FB_PAGE_ID : '') || '').trim();

    const [facebook, instagram, youtube] = await Promise.all([
      fetchFacebook30d({ fbPageId, accessToken }),
      fetchInstagram30d({ igUserId, accessToken }),
      fetchYoutubeSummary(cfg)
    ]);

    report.channels[chId] = {
      postingBrand: cfg.postingBrand,
      facebook,
      instagram,
      youtube
    };
  }

  await fs.mkdir(path.join(REPO_ROOT, 'out'), { recursive: true });
  await fs.writeFile(path.join(REPO_ROOT, 'out/insights-30d.json'), JSON.stringify(report, null, 2), 'utf8');
  const md = buildMarkdownSummary(report);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${md}\n`, 'utf8');
  }
}

main().catch(err => {
  console.error('Insights check failed:', err);
  process.exit(1);
});

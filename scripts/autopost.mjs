import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectUnseenStories,
  downloadIncidentVideo,
  enrichStoryFromArticlePage,
  isPostSubmodeEnabled,
  loadChannelConfig,
  loadState,
  normalizeChannelId,
  pickBalancedBatch,
  resolveStoryMediaNode,
  saveState
} from '../src/automation/sheet_collector.mjs';
import { pickChannelMaxReelSeconds, rankStoriesForReach, shouldPublishToFacebookFeed } from '../src/automation/reach_router.mjs';
import { classifyTonePolicy, formatStoryForPublish } from '../src/automation/story_formatter.mjs';
import { createBatchRenderer, removeDirSafe } from '../src/automation/render_carousel.mjs';
import { CLIP_DURATION_FRAMES, createVideoRenderer, extractVideoPosterJpeg } from '../src/automation/render_video.mjs';
import { buildCloudinaryStoryImageUrl, destroyCloudinaryAssets, destroySourceCloudinaryVideo, isCloudinaryConfigured, uploadTempPngsToCloudinary, uploadTempVideoToCloudinary } from '../src/automation/cloudinary_host.mjs';
import { getInstagramPermalink, postFacebookFirstComment, postInstagramFirstComment, publishFacebookCarousel, publishFacebookReel, publishFacebookSinglePhoto, publishFacebookVideo, publishInstagramCarousel, publishInstagramReel, publishInstagramStory, verifyMetaAccessToken } from '../src/automation/meta_publisher.mjs';
import { isYoutubeConfigured, postYoutubeFirstComment, publishYoutubeShort } from '../src/automation/youtube_publisher.mjs';
import { loadLocalEnv, resolveChannelCredentials, resolveChannelSheetSource } from '../src/automation/env_loader.mjs';
import { buildSocialWebLinks, optimizeWebImageUrl, publishStoryToWebArchive, resolveWebSiteOrigin, saveWebArticlePosterFile } from '../src/automation/web_publisher.mjs';
import {
  loadPendingQueue,
  normalizeTelegramErrorKey,
  notifyTelegramApproval,
  notifyTelegramEmptyQueue,
  notifyTelegramError,
  notifyTelegramPublished,
  assessCoverInfo,
  runQualityGate,
  savePendingQueue,
  shouldHoldForHumanApproval,
  upsertTelegramErrorAlert,
  upsertTelegramRunSummary
} from '../src/automation/quality_gate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(REPO_ROOT, 'out');

function parseFlags(argv) {
  const flags = {
    channelId: normalizeChannelId(process.env.CHANNEL_ID || 'telugu'),
    dryRun: argv.includes('--dry-run'),
    skipRender: argv.includes('--skip-render'),
    carouselOnly: argv.includes('--carousel'),
    mode: process.env.POST_MODE?.trim() || '',
    maxPosts: null,
    approveId: process.env.APPROVE_ID?.trim() || ''
  };
  for (const arg of argv) {
    if (arg.startsWith('--channel=')) flags.channelId = normalizeChannelId(arg.slice(10));
    if (arg.startsWith('--mode=')) flags.mode = arg.slice(7).trim();
    if (arg.startsWith('--max=')) flags.maxPosts = Math.max(1, Number(arg.slice(6)) || 1);
    if (arg.startsWith('--approve=')) flags.approveId = arg.slice(10).trim();
  }
  return flags;
}

export { resolveChannelCredentials, resolveChannelSheetSource };

async function cleanupOldOutputDirs(dirPath = OUT_ROOT) {
  try {
    await fs.rm(dirPath, { recursive: true, force: true });
  } catch (_) {}
}

function buildRetrySkipSet(failedList, maxRetries = 2) {
  const counts = {};
  for (const entry of failedList || []) {
    if (!entry?.id) continue;
    counts[entry.id] = (counts[entry.id] || 0) + 1;
  }
  const skip = new Set();
  for (const [id, count] of Object.entries(counts)) {
    if (count >= maxRetries) skip.add(id);
  }
  return skip;
}

function validatePublishConfig({ accessToken, igUserId, fbPageId }, channel, mode = 'carousel') {
  const prefix = channel?.envPrefix || 'TELUGU';
  const ytOnlyReady = mode === 'video' && isYoutubeConfigured(process.env, channel) && !accessToken && !igUserId && !fbPageId;
  if (ytOnlyReady) return;
  if (!accessToken || (!igUserId && !fbPageId)) {
    throw new Error(`Failure check [${channel?.id || 'telugu'}]: Missing META_PAGE_ACCESS_TOKEN_${prefix} or target IG/FB ID.`);
  }
  if (igUserId && !isCloudinaryConfigured()) {
    throw new Error('Failure check: Instagram publishing requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }
}

function buildCarouselAltTexts(item, slideCount) {
  const card = item?.cardData || {};
  const sig = item?.locationSignals;
  const headline = String(card.headline || item?.story?.title || '').trim();
  const summary = String(card.summary || '').trim();
  const brand = String(card.brandBadge || channelBrandFallback(item)).trim();
  const kwList = Array.isArray(item?.story?.customKeywords) ? item.story.customKeywords.slice(0, 4).join(', ') : '';
  const kwSuffix = kwList ? ` | Keywords: ${kwList}` : '';
  const geoSuffix = sig?.locationDisplay ? ` | ${sig.locationDisplay}, India (${sig.beatEn || 'News'})` : '';
  const out = [`${headline} — ${summary}${geoSuffix}${kwSuffix} | ${brand}`.slice(0, 900)];
  const slides = Array.isArray(card.slides) ? card.slides : [];
  for (let i = 1; i < slideCount; i++) {
    const s = slides[i - 1] || {};
    const excerpt = String(s.body || '').replace(/\s+/g, ' ').trim().slice(0, 520);
    out.push(`${headline} | ${excerpt}${geoSuffix}${kwSuffix} | ${brand}`.slice(0, 900));
  }
  return out;
}

function formatIstStamp(ms = Date.now()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date(ms));
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}`;
  } catch (_) {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatLiveLinks(publishedResults = {}) {
  const parts = [];
  if (publishedResults.instagramPermalink) {
    parts.push(`IG:${String(publishedResults.instagramPermalink).trim()}`);
  } else if (publishedResults.instagramId) {
    parts.push(`IG:id=${publishedResults.instagramId}`);
  }
  if (publishedResults.facebookPermalink) {
    const fb = String(publishedResults.facebookPermalink).trim();
    parts.push(`FB:${fb.startsWith('http') ? fb : `https://www.facebook.com${fb}`}`);
  } else if (publishedResults.facebookPostId || publishedResults.facebookId) {
    parts.push(`FB:id=${publishedResults.facebookPostId || publishedResults.facebookId}`);
  }
  if (publishedResults.youtubeUrl) parts.push(`YT:${publishedResults.youtubeUrl}`);
  return parts.join(' | ').slice(0, 480);
}

function resolvePlatformDirectUrls(pubRes = {}) {
  const igUrl = pubRes?.instagramPermalink ? String(pubRes.instagramPermalink).trim() : '';
  let fbUrl = '';
  if (pubRes?.facebookPermalink) {
    const fb = String(pubRes.facebookPermalink).trim();
    fbUrl = fb.startsWith('http') ? fb : `https://www.facebook.com${fb}`;
  } else if (pubRes?.facebookPostId || pubRes?.facebookId) {
    fbUrl = `https://www.facebook.com/${encodeURIComponent(String(pubRes.facebookPostId || pubRes.facebookId))}`;
  }
  const ytUrl = pubRes?.youtubeUrl ? String(pubRes.youtubeUrl).trim() : '';
  return { igUrl, fbUrl, ytUrl };
}

async function notifySheetStatus(story, status, statusField = 'status', webhookOverride = '', meta = {}) {
  const hook = String(webhookOverride || '').trim();
  if (!hook || story?.sourceType !== 'sheet_curator') return;
  const col = statusField || story.statusField || 'status';
  const payload = {
    action: 'markStatus',
    rowNumber: story.sheetRow || null,
    articleUrl: story.link,
    headline: story.title,
    status,
    statusColumn: col
  };
  if (meta?.reason) payload.decisionReason = String(meta.reason).slice(0, 240);
  if (meta?.postedAt) payload.postedAt = String(meta.postedAt).slice(0, 40);
  if (meta?.liveLinks) payload.liveLinks = String(meta.liveLinks).slice(0, 480);
  if (meta?.companionColumn && meta?.companionStatus) {
    payload.companionColumn = String(meta.companionColumn);
    payload.companionStatus = String(meta.companionStatus);
  }
  try {
    const res = await fetch(hook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      console.warn(`  Sheet status sync warning (${status}): HTTP ${res.status}`);
      return;
    }
    const text = await res.text();
    try {
      const parsed = JSON.parse(text);
      if (parsed && parsed.ok === false) {
        console.warn(`  Sheet status sync warning (${status}): ${parsed.error || 'Apps Script returned ok=false'}`);
      }
    } catch (_) {}
  } catch (err) {
    console.warn(`  Sheet status sync warning (${status}): ${err.message}`);
  }
}

function advanceSheetCursor(state, story) {
  if (story?.hasExactRowNumber && Number(story.sheetRow) > (state.lastSheetRow || 1)) {
    state.lastSheetRow = Number(story.sheetRow);
  }
}

function channelBrandFallback(item) {
  return item?.story?.publisher || 'EnrootOne';
}

async function prepareWebPosterForArchive({
  repoRoot,
  story,
  media = null,
  cardData = null,
  pubRes = null,
  mode = 'carousel',
  files = [],
  videoSourcePath = ''
} = {}) {
  const existing = optimizeWebImageUrl(
    media?.resolvedImageUrl || '',
    pubRes?.youtubeId || pubRes?.youtubeUrl || '',
    story?.imageUrl || '',
    cardData?.imageUrl || ''
  );
  if (existing.url) return '';

  const safeId = String(story?.id || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!safeId) return '';

  if (mode === 'video') {
    const srcVideo = videoSourcePath || files?.[0]?.filePath || '';
    if (srcVideo) {
      const absOut = path.join(repoRoot, 'data', 'web', 'media', `${safeId}.jpg`);
      const ok = await extractVideoPosterJpeg({
        videoPath: srcVideo,
        outPath: absOut,
        repoRoot,
        durationSeconds: files?.[0]?.durationSeconds || 6
      });
      if (ok) return `data/web/media/${safeId}.jpg`;
    }
    return '';
  }

  const dataUrlCandidate = /^data:image\//i.test(String(media?.imageUrl || ''))
    ? media.imageUrl
    : (/^data:image\//i.test(String(cardData?.imageUrl || '')) ? cardData.imageUrl : '');
  if (dataUrlCandidate) {
    return saveWebArticlePosterFile({ repoRoot, storyId: safeId, dataUrl: dataUrlCandidate });
  }
  return '';
}

async function maybeRenderStoryCrosspostFile({ renderer, postMode, files, outDir, channel }) {
  if (!renderer || typeof renderer.renderStoryFrame !== 'function') return null;
  if (postMode === 'video' || !files?.[0]?.buffer || channel?.igStoryCrosspost === false) return null;
  try {
    const footerLabel = files.length > 1
      ? 'FULL CAROUSEL BRIEFING ON OUR FEED'
      : 'READ FULL BRIEFING ON OUR FEED';
    return await renderer.renderStoryFrame({
      coverBuffer: files[0].buffer,
      outDir,
      footerLabel
    });
  } catch (err) {
    console.warn(`  9:16 Story frame render fallback active: ${err.message}`);
    return null;
  }
}

async function publishItemWithChecks({
  channelId,
  channel = null,
  item,
  files,
  storyFile = null,
  mode = 'carousel',
  accessToken,
  igUserId,
  fbPageId,
  state,
  statePath
}) {
  let cloudUploads = [];
  const publishedResults = {};
  const platformErrors = [];

  try {
    let publicUrls = [];
    let storyImageUrl = '';
    const needCloudMedia = Boolean(igUserId) || (Boolean(fbPageId) && isCloudinaryConfigured());
    if (needCloudMedia) {
      const hasStoryPng = mode !== 'video' && Boolean(igUserId) && channel?.igStoryCrosspost !== false && Boolean(storyFile?.buffer);
      const uploadFiles = hasStoryPng ? [...files, storyFile] : files;
      cloudUploads = mode === 'video'
        ? await uploadTempVideoToCloudinary(files[0], `enrootone/${channelId}/${item.story.id}`)
        : await uploadTempPngsToCloudinary(uploadFiles, `enrootone/${channelId}/${item.story.id}`);
      const slideUploads = hasStoryPng ? cloudUploads.slice(0, files.length) : cloudUploads;
      const storyUpload = hasStoryPng ? cloudUploads[files.length] : null;
      publicUrls = slideUploads.map(u => u.url);
      if (mode !== 'video') {
        storyImageUrl = storyUpload?.url || buildCloudinaryStoryImageUrl(publicUrls[0]);
      }
      console.log(`  Uploaded ${publicUrls.length} temporary ${mode === 'video' ? 'MP4 video' : 'PNGs'}${storyUpload ? ' (+ 9:16 Story PNG)' : ''} to Cloudinary.`);
    }

    const igCaption = item.platformCaptions?.instagram || item.socialCaption;
    const fbCaption = item.platformCaptions?.facebook || item.socialCaption;
    const locSignals = item.locationSignals || null;
    const locationPageId = String(locSignals?.locationPageId || '').trim();
    const siteOrigin = await resolveWebSiteOrigin({ repoRoot: REPO_ROOT });
    const socialWebLinks = buildSocialWebLinks({
      story: item.story,
      channel,
      youtubeDescription: item.platformCaptions?.youtubeDescription || item.socialCaption,
      firstComment: item.firstComment || '',
      toneMode: item.toneMode || '',
      siteOrigin
    });

    const publishTasks = [];
    if (igUserId) {
      if (mode === 'video') {
        const durSec = Number(files[0]?.durationSeconds || 3.1);
        const thumbOffsetMs = durSec > 2.2 ? Math.min(1200, Math.round(durSec * 350)) : 0;
        publishTasks.push(
          publishInstagramReel({
            igUserId,
            accessToken,
            videoUrl: publicUrls[0],
            caption: igCaption,
            thumbOffsetMs,
            locationId: locationPageId
          }).then(igRes => {
            publishedResults.instagramId = igRes.id;
            console.log(`  Published Instagram Reel ID: ${igRes.id}`);
          }).catch(err => {
            publishedResults.instagramError = err.message;
            platformErrors.push(`Instagram: ${err.message}`);
            console.error(`  Instagram Reel publish FAILED: ${err.message}`);
          })
        );
      } else {
        const altTexts = buildCarouselAltTexts(item, publicUrls.length);
        publishTasks.push(
          publishInstagramCarousel({
            igUserId,
            accessToken,
            imageUrls: publicUrls,
            altTexts,
            caption: igCaption,
            locationId: locationPageId
          }).then(igRes => {
            publishedResults.instagramId = igRes.id;
            console.log(`  Published Instagram Carousel ID: ${igRes.id}`);
          }).catch(err => {
            publishedResults.instagramError = err.message;
            platformErrors.push(`Instagram: ${err.message}`);
            console.error(`  Instagram publish FAILED: ${err.message}`);
          })
        );
      }
    }

    if (fbPageId) {
      if (mode === 'video') {
        const useFbReelsApi = channel?.fbReelsEnabled !== false;
        const fbVideoTask = useFbReelsApi
          ? publishFacebookReel({
            fbPageId,
            accessToken,
            videoUrl: publicUrls[0],
            file: files[0],
            caption: fbCaption,
            title: item.platformCaptions?.facebookReelTitle || item.cardData?.headline || item.story?.title || '',
            placeId: locationPageId
          }).then(fbRes => {
            publishedResults.facebookId = fbRes.id;
            publishedResults.facebookVideoId = fbRes.videoId;
            publishedResults.facebookPostId = fbRes.postId;
            publishedResults.facebookPermalink = fbRes.permalinkUrl;
            publishedResults.facebookVideoStatus = fbRes.status;
            console.log(`  Published Facebook Reel: postId=${fbRes.postId} videoId=${fbRes.videoId} status=${fbRes.status}${fbRes.permalinkUrl ? ` url=${fbRes.permalinkUrl}` : ''}`);
          })
          : publishFacebookVideo({
            fbPageId,
            accessToken,
            videoUrl: publicUrls[0],
            file: files[0],
            caption: fbCaption
          }).then(fbRes => {
            publishedResults.facebookId = fbRes.id;
            console.log(`  Published Facebook Video ID: ${fbRes.id}`);
          });
        publishTasks.push(
          fbVideoTask.catch(err => {
            publishedResults.facebookError = err.message;
            platformErrors.push(`Facebook: ${err.message}`);
            console.error(`  Facebook ${useFbReelsApi ? 'Reel' : 'Video'} publish FAILED: ${err.message}`);
          })
        );
      } else {
        const fbFeedGate = shouldPublishToFacebookFeed({ story: item.story, channel, mode });
        if (!fbFeedGate.allow) {
          console.log(`  Facebook Single Photo skipped cleanly: ${fbFeedGate.reason}`);
        } else {
          publishTasks.push(
            publishFacebookSinglePhoto({
              fbPageId,
              accessToken,
              file: files[0],
              publicImageUrl: publicUrls[0],
              caption: fbCaption,
              placeId: locationPageId
            }).then(fbRes => {
              publishedResults.facebookId = fbRes.id;
              console.log(`  Published Facebook Single Photo Post ID: ${fbRes.id}`);
            }).catch(err => {
              publishedResults.facebookError = err.message;
              platformErrors.push(`Facebook: ${err.message}`);
              console.error(`  Facebook publish FAILED: ${err.message}`);
            })
          );
        }
      }
    }

    if (mode === 'video' && isYoutubeConfigured(process.env, channel)) {
      const ytLocation = (locSignals && Number.isFinite(locSignals.latitude) && Number.isFinite(locSignals.longitude))
        ? { latitude: locSignals.latitude, longitude: locSignals.longitude }
        : null;
      publishTasks.push(
        publishYoutubeShort({
          file: files[0],
          title: item.platformCaptions?.youtubeTitle || item.cardData.headline || item.story.title,
          description: socialWebLinks.youtubeDescription || item.platformCaptions?.youtubeDescription || item.socialCaption,
          hashtags: item.platformCaptions?.youtubeTags || item.story.customHashtags,
          defaultLanguage: locSignals?.language || channel?.defaultLanguage || '',
          defaultAudioLanguage: locSignals?.audioLanguage || channel?.defaultAudioLanguage || '',
          location: ytLocation,
          recordingDate: item.story?.publishedAt || '',
          channel
        }).then(ytRes => {
          publishedResults.youtubeId = ytRes.id;
          publishedResults.youtubeUrl = ytRes.url;
          console.log(`  Published YouTube Short ID: ${ytRes.id} (${ytRes.url})`);
        }).catch(err => {
          publishedResults.youtubeError = err.message;
          platformErrors.push(`YouTube: ${err.message}`);
          console.error(`  YouTube Short publish FAILED: ${err.message}`);
        })
      );
    }

    await Promise.all(publishTasks);

    const postEffects = [];
    if (publishedResults.instagramId && accessToken) {
      postEffects.push(
        getInstagramPermalink({ mediaId: publishedResults.instagramId, accessToken })
          .then(url => { if (url) publishedResults.instagramPermalink = url; })
          .catch(() => {})
      );
    }
    const storyCrosspostMediaUrl = mode === 'video' ? publicUrls[0] : storyImageUrl;
    if (publishedResults.instagramId && accessToken && storyCrosspostMediaUrl && channel?.igStoryCrosspost !== false) {
      postEffects.push(
        publishInstagramStory({
          igUserId,
          accessToken,
          ...(mode === 'video' ? { videoUrl: storyCrosspostMediaUrl } : { imageUrl: storyCrosspostMediaUrl })
        }).then(sRes => {
          if (sRes?.id) {
            publishedResults.instagramStoryId = sRes.id;
            console.log(`  Cross-posted Instagram Story ID: ${sRes.id}`);
          }
        }).catch(err => {
          console.warn(`  IG Story cross-post skipped cleanly: ${err.message}`);
        })
      );
    }

    const firstCommentText = String(item.firstComment || '').trim();
    const fbCommentText = String(socialWebLinks.fbFirstComment || firstCommentText).trim();
    if (firstCommentText) {
      if (publishedResults.instagramId && accessToken) {
        postEffects.push(
          postInstagramFirstComment({
            mediaId: publishedResults.instagramId,
            accessToken,
            message: firstCommentText
          }).then(res => {
            if (res?.id) {
              publishedResults.instagramCommentId = res.id;
              console.log(`  Posted IG first comment ID: ${res.id}`);
            }
          }).catch(err => {
            console.warn(`  IG first comment skipped cleanly: ${err.message}`);
          })
        );
      }
      if (publishedResults.youtubeId) {
        postEffects.push(
          postYoutubeFirstComment({
            videoId: publishedResults.youtubeId,
            message: firstCommentText,
            channel
          }).then(res => {
            if (res?.id) {
              publishedResults.youtubeCommentId = res.id;
              console.log(`  Posted YT first comment ID: ${res.id}`);
            }
          }).catch(err => {
            console.warn(`  YT first comment skipped cleanly: ${err.message}`);
          })
        );
      }
    }
    if (fbCommentText && publishedResults.facebookId && fbPageId && accessToken) {
      postEffects.push(
        postFacebookFirstComment({
          postId: publishedResults.facebookId,
          videoId: publishedResults.facebookVideoId || '',
          fbPageId,
          accessToken,
          message: fbCommentText
        }).then(res => {
          if (res?.id) {
            publishedResults.facebookCommentId = res.id;
            console.log(`  Posted FB first comment ID: ${res.id}`);
          }
        }).catch(err => {
          console.warn(`  FB first comment skipped cleanly: ${err.message}`);
        })
      );
    }
    if (postEffects.length) await Promise.all(postEffects);

    const anySucceeded = Boolean(publishedResults.instagramId || publishedResults.facebookId || publishedResults.youtubeId);
    if (anySucceeded) {
      state.seen[item.story.id] = Date.now();
      state.published.unshift({
        id: item.story.id,
        channelId,
        regionHint: item.story.regionHint,
        geo: locSignals?.locationDisplay || '',
        beat: locSignals?.beatEn || '',
        audience: locSignals?.audienceEn || '',
        title: item.cardData.headline,
        link: item.story.link,
        presetId: item.preset.id,
        category: item.cardData.category || '',
        kicker: item.story.kicker || '',
        sheetLocation: item.story.sheetLocation || '',
        viralityAngle: item.story.viralityAngle || '',
        priority: item.story.priority || '',
        formatTarget: item.story.formatTarget || '',
        abVariant: item.story.abVariant || '',
        mode,
        slides: files.length,
        durationSeconds: files[0]?.durationSeconds || null,
        hookTrimSec: files[0]?.hookTrimSec || 0,
        headlineLength: String(item.cardData.headline || '').length,
        istHour: Number(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false })),
        isIncidentVideo: mode === 'video' && Boolean(item.story?.videoUrl),
        aiUsed: item.media?.sourceKind === 'ai_openai' || Boolean(item.aiUsed),
        mediaSource: item.media?.sourceKind || (item.cardData?.imageUrl ? 'news_image' : 'backdrop_only'),
        mediaCredit: item.cardData?.imageCredit || '',
        mediaAudit: Array.isArray(item.media?.verificationLog) ? item.media.verificationLog.slice(0, 2) : [],
        ...publishedResults,
        at: Date.now()
      });
    }

    if (platformErrors.length) {
      state.failed.unshift({
        id: item.story.id,
        title: item.cardData.headline,
        errors: platformErrors,
        partialSuccess: anySucceeded,
        at: Date.now()
      });
      await saveState(statePath, state);
      const err = new Error(`Partial/Full platform failure: ${platformErrors.join(' | ')}`);
      err.partialSuccess = anySucceeded;
      err.alreadyLoggedFailure = true;
      throw err;
    }

    await saveState(statePath, state);
    return publishedResults;
  } finally {
    if (cloudUploads.length) {
      const cleaned = await destroyCloudinaryAssets(cloudUploads);
      console.log(`  Auto-deleted ${cleaned}/${cloudUploads.length} temporary Cloudinary asset(s).`);
    }
  }
}

export function isAuthOrTokenError(errOrMessage) {
  const msg = typeof errOrMessage === 'string' ? errOrMessage : (errOrMessage?.message || '');
  return /token|oauth|expired|session|invalid_grant|permission|unauthorized/i.test(msg);
}

async function verifyMetaTokenOrNotify(accessToken, channel, postMode) {
  try {
    return await verifyMetaAccessToken(accessToken);
  } catch (err) {
    await notifyTelegramError({
      channel,
      mode: postMode,
      stage: 'Meta Token Pre-Check',
      errorMessage: err.message
    });
    throw err;
  }
}

export function shouldAbortMissingIncidentVideo(postMode, story, downloaded, { skipRender = false } = {}) {
  return postMode === 'video' && Boolean(story?.videoUrl) && !skipRender && !downloaded?.filePath;
}

/**
 * Compute per-run post count cap and inter-post cooldown from queue urgency and mode.
 * Video runs drain all READY clips up to maxVideoPostsPerRun; Carousels cap at 1 normally
 * and auto-burst to urgentBurstMaxPosts (2) when 2+ 1-URGENT items are waiting.
 */
export function resolveRunLimits(freshPool = [], channel = {}, {
  postMode = 'carousel',
  flagsMaxPosts = null,
  env = process.env,
  isDryRun = false
} = {}) {
  const c = channel?.constraints || {};
  const explicitMax = flagsMaxPosts || (Number(env?.MAX_POSTS_PER_RUN) || null);
  const explicitDelay = (env?.POST_DELAY_SECONDS !== undefined && env?.POST_DELAY_SECONDS !== '')
    ? Number(env.POST_DELAY_SECONDS)
    : null;

  if (postMode === 'video') {
    const drainAll = channel?.drainAllVideos !== false;
    const maxPosts = explicitMax || (drainAll ? (Number(c.maxVideoPostsPerRun) || 25) : (Number(c.maxPostsPerRun) || 1));
    const cooldownSeconds = explicitDelay ?? Number(channel?.videoCooldownSeconds ?? channel?.postCooldownSeconds ?? 60);
    return {
      maxPosts,
      cooldownSeconds,
      postDelayMs: isDryRun ? 0 : Math.max(0, cooldownSeconds) * 1000,
      urgentCount: 0,
      isUrgentBurst: false
    };
  }

  const urgentCount = (Array.isArray(freshPool) ? freshPool : [])
    .filter(s => Number(s?.priorityRank) === 1).length;
  const isUrgentBurst = !explicitMax && urgentCount >= 2;
  const maxPosts = isUrgentBurst
    ? (Number(c.urgentBurstMaxPosts) || 2)
    : (explicitMax || Number(c.maxPostsPerRun) || 1);
  const cooldownSeconds = explicitDelay ?? (
    isUrgentBurst
      ? Number(channel?.urgentCooldownSeconds ?? 180)
      : Number(channel?.postCooldownSeconds ?? 15)
  );
  return {
    maxPosts,
    cooldownSeconds,
    postDelayMs: isDryRun ? 0 : Math.max(0, cooldownSeconds) * 1000,
    urgentCount,
    isUrgentBurst
  };
}

async function run() {
  await loadLocalEnv(path.join(REPO_ROOT, '.env'));
  const flags = parseFlags(process.argv.slice(2));
  const channel = await loadChannelConfig(REPO_ROOT, flags.channelId);
  const c = channel.constraints || {};
  if (!flags.dryRun && !flags.approveId && !process.argv.includes('--force') && channel.automationEnabled === false) {
    console.log(`Channel [${channel.id}] (${channel.postingBrand}) skipped: automationEnabled=false.`);
    return;
  }

  const postMode = flags.carouselOnly
    ? 'carousel'
    : ((flags.mode || process.env.POST_MODE || channel.postMode || 'carousel').toLowerCase() === 'video' ? 'video' : 'carousel');
  if (!flags.approveId && !isPostSubmodeEnabled(channel, postMode)) {
    console.log(`Channel [${channel.id}] (${channel.postingBrand}) stopped at initial check: ${postMode} mode is OFF in Admin.`);
    return;
  }
  const { sheetId: channelSheetId, webhookUrl: channelWebhookUrl } = resolveChannelSheetSource(channel);
  if (!flags.approveId && !channelSheetId && !channelWebhookUrl) {
    console.log(`Channel [${channel.id}] (${channel.postingBrand}) stopped at initial check: no Sheet ID or Webhook configured yet.`);
    return;
  }
  const statusField = postMode === 'video'
    ? (channel.videoStatusColumn || 'video_status')
    : (channel.imageStatusColumn || 'status');
  const stateKey = postMode === 'video' ? `${channel.id}-video` : channel.id;
  const statePath = path.join(REPO_ROOT, 'data', 'state', `${stateKey}.json`);
  const pendingPath = path.join(REPO_ROOT, 'data', 'pending', `${stateKey}.json`);
  const outChannelRoot = path.join(OUT_ROOT, stateKey);

  const retentionHours = Number(process.env.RETENTION_HOURS) || 72;
  const videoFrames = Math.max(93, Math.round((Number(channel.videoDurationSeconds) || 3.1) * 30));
  const keepLocal = flags.dryRun || process.env.KEEP_LOCAL_PNGS === 'true';
  const useBalanced = process.env.BALANCED_REGIONS === 'true' || Boolean(channel.balancedRegions);
  const allowLivePublish = !flags.dryRun && process.env.REQUIRE_APPROVAL !== 'true' && channel.autoPostEnabled !== false;

  if (!keepLocal) await cleanupOldOutputDirs(outChannelRoot);

  const state = await loadState(statePath, retentionHours);
  let pendingQueue = await loadPendingQueue(pendingPath, retentionHours);

  const { accessToken, igUserId, fbPageId } = resolveChannelCredentials(channel);
  const ytReady = postMode === 'video' && isYoutubeConfigured(process.env, channel);
  const credsMissingCompletely = !accessToken && !igUserId && !fbPageId && !ytReady;

  if (allowLivePublish) {
    if (process.env.SKIP_IF_UNCONFIGURED === 'true' && credsMissingCompletely) {
      console.log(`Channel [${channel.id}] (${channel.postingBrand}): META_*_${channel.envPrefix} secrets not added yet — running live RSS/render/gatekeeper verification without posting.`);
    } else {
      validatePublishConfig({ accessToken, igUserId, fbPageId }, channel, postMode);
      if (accessToken) await verifyMetaTokenOrNotify(accessToken, channel, postMode);
    }
  }

  // Approval release flow: publish an item previously held in pending queue
  if (flags.approveId) {
    const target = flags.approveId === 'all'
      ? pendingQueue[0]
      : pendingQueue.find(p => p.id === flags.approveId);
    if (!target) {
      throw new Error(`Approval failure [${channel.id}]: story "${flags.approveId}" not found in pending queue (${pendingQueue.length} pending).`);
    }
    if (!flags.dryRun) {
      validatePublishConfig({ accessToken, igUserId, fbPageId }, channel, postMode);
      if (accessToken) await verifyMetaTokenOrNotify(accessToken, channel, postMode);
    }

    const storyDir = path.join(outChannelRoot, target.id);
    const renderer = (!flags.skipRender && postMode !== 'video') ? await createBatchRenderer(REPO_ROOT) : null;
    const vidRenderer = (!flags.skipRender && postMode === 'video') ? await createVideoRenderer(REPO_ROOT) : null;
    let incidentVideoPath = '';
    try {
      const renderCard = { ...target.cardData };
      if (postMode === 'video' && target.story?.videoUrl && !flags.skipRender) {
        const downloaded = await downloadIncidentVideo(target.story.videoUrl, storyDir);
        if (downloaded?.filePath) {
          incidentVideoPath = downloaded.filePath;
        } else if (shouldAbortMissingIncidentVideo(postMode, target.story, downloaded, { skipRender: flags.skipRender })) {
          throw new Error(`Incident video download failed (${target.story.videoUrl.slice(0, 72)}) — aborting static fallback so retry can recover`);
        }
      }
      if (!incidentVideoPath && renderCard.imageUrl && !renderCard.imageUrl.startsWith('data:')) {
        const refreshedMedia = await resolveStoryMediaNode(target.story || {});
        if (refreshedMedia.imageUrl) renderCard.imageUrl = refreshedMedia.imageUrl;
      }
      let files = [];
      if (vidRenderer) {
        files = await vidRenderer.renderVideoOne({
          presetId: target.preset.id,
          cardData: renderCard,
          outDir: storyDir,
          durationFrames: videoFrames,
          incidentVideoPath,
          maxClipSeconds: pickChannelMaxReelSeconds(channel, process.env)
        });
      } else if (renderer) {
        files = await renderer.renderOne({ presetId: target.preset.id, cardData: renderCard, outDir: storyDir });
      }
      const gate = runQualityGate({
        story: target.story,
        cardData: target.cardData,
        socialCaption: target.socialCaption,
        files,
        skipRender: flags.skipRender,
        constraints: c,
        mode: postMode,
        toneMode: target.toneMode || '',
        firstComment: target.firstComment || '',
        platformCaptions: target.platformCaptions || null
      });
      if (!gate.passed) {
        throw new Error(`Gatekeeper blocked approved story [${target.id}]: ${gate.reasons.join('; ')}`);
      }
      if (!flags.dryRun) {
        const storyFile = await maybeRenderStoryCrosspostFile({
          renderer,
          postMode,
          files,
          outDir: storyDir,
          channel
        });
        const approveRes = await publishItemWithChecks({
          channelId: channel.id,
          channel,
          item: target,
          files,
          storyFile,
          mode: postMode,
          accessToken,
          igUserId,
          fbPageId,
          state,
          statePath
        });
        pendingQueue = pendingQueue.filter(p => p.id !== target.id);
        await savePendingQueue(pendingPath, pendingQueue);
        const webPosterPath = await prepareWebPosterForArchive({
          repoRoot: REPO_ROOT,
          story: target.story,
          cardData: target.cardData,
          pubRes: approveRes,
          mode: postMode,
          files
        });
        try {
          const webRes = await publishStoryToWebArchive({
            repoRoot: REPO_ROOT,
            story: target.story,
            cardData: target.cardData,
            polished: target,
            pubRes: { ...approveRes, ...(webPosterPath ? { webPosterPath } : {}) },
            channel,
            mode: postMode
          });
          if (webRes.written) {
            console.log(`  Saved website article shard -> data/web/${webRes.fileName} (${webRes.record.slug})`);
          }
        } catch (webErr) {
          console.warn(`  Web archive sync skipped (non-fatal): ${webErr.message}`);
        }
        const approvedPlatforms = [
          approveRes?.instagramId ? 'IG' : '',
          approveRes?.facebookId ? 'FB' : '',
          approveRes?.youtubeId ? 'YT' : ''
        ].filter(Boolean).join('+');
        const sendPhotos = process.env.TELEGRAM_SEND_PHOTOS === 'true';
        await notifyTelegramPublished({
          channel,
          mode: postMode,
          story: target.story,
          headline: target.cardData?.headline,
          platforms: approvedPlatforms,
          liveLinks: formatLiveLinks(approveRes || {}),
          ...resolvePlatformDirectUrls(approveRes || {}),
          storyPublished: Boolean(approveRes?.instagramStoryId),
          commentsPosted: [approveRes?.instagramCommentId, approveRes?.facebookCommentId, approveRes?.youtubeCommentId].filter(Boolean).length,
          locationDisplay: target.locationSignals?.locationDisplay || '',
          abVariant: target.story?.abVariant || '',
          photoBuffer: (sendPhotos && postMode !== 'video') ? files?.[0]?.buffer : null,
          disableNotification: true
        });
      } else {
        console.log(`[DRY-RUN][${channel.id}] Approved story [${target.id}] passed gatekeeper (${files.length} asset(s)).`);
      }
    } finally {
      if (renderer) await renderer.close();
      if (vidRenderer) await vidRenderer.close();
      if (!keepLocal) await removeDirSafe(storyDir);
    }
    return;
  }

  const maxAgeHours = Number(process.env.MAX_STORY_AGE_HOURS ?? c.maxStoryAgeHours ?? 72);
  const maxRetries = Math.max(1, Number(process.env.MAX_STORY_RETRIES ?? 2));
  const retrySkipIds = buildRetrySkipSet(state.failed, maxRetries);

  const { stories, warnings, sourceOk, scannedLastRow } = await collectUnseenStories({
    sheetId: channelSheetId,
    webhookUrl: channelWebhookUrl,
    sinceRow: 1,
    statusField,
    seen: state.seen,
    recentPublished: state.published,
    pendingItems: pendingQueue,
    skipIds: retrySkipIds,
    maxAgeHours
  });
  if (warnings.length) {
    console.warn(`[${channel.id}] Sheet warnings:`, warnings.join(' | '));
  }
  if (!sourceOk && warnings.length && !flags.dryRun) {
    throw new Error(`[${channel.id}] Google Sheet read failed: ${warnings.join(' | ')}`);
  }

  const pendingIds = new Set(pendingQueue.map(p => p.id));
  const modeAllowedStories = stories.filter(s => isPostSubmodeEnabled(channel, postMode, s));
  const heldByModeCount = stories.length - modeAllowedStories.length;
  if (heldByModeCount > 0) {
    console.log(`[${channel.id}] Ignored ${heldByModeCount} row(s) at initial check because their format toggle is OFF in Admin.`);
  }
  const freshPool = modeAllowedStories.filter(s => !pendingIds.has(s.id));

  if (!freshPool.length) {
    if (scannedLastRow > (state.lastSheetRow || 1)) state.lastSheetRow = scannedLastRow;
    console.log(`[${channel.id}] No READY stories remaining in Google Sheet — done cleanly.`);
    if (!flags.dryRun) {
      await saveState(statePath, state);
      await savePendingQueue(pendingPath, pendingQueue);
      if (process.env.GITHUB_ACTIONS === 'true' && postMode === 'carousel' && sourceOk) {
        await notifyTelegramEmptyQueue({ channel, mode: postMode });
      }
    }
    return;
  }

  const { maxPosts, cooldownSeconds, postDelayMs, urgentCount, isUrgentBurst } = resolveRunLimits(freshPool, channel, {
    postMode,
    flagsMaxPosts: flags.maxPosts,
    env: process.env,
    isDryRun: flags.dryRun
  });
  if (isUrgentBurst) {
    console.log(`[${channel.id}] Urgent burst active (${urgentCount} 1-URGENT stories queued) -> max=${maxPosts}, cooldown=${cooldownSeconds}s.`);
  }
  const targetCount = Math.min(freshPool.length, maxPosts);
  const useChronologicalOnly = process.env.CHRONOLOGICAL_ONLY === 'true';
  let learnings = null;
  try {
    learnings = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'data', 'growth', 'learnings.json'), 'utf8'));
  } catch (_) {}
  const rankedPool = useChronologicalOnly ? freshPool : rankStoriesForReach(freshPool, { channel, learnings });
  const candidatePool = useBalanced
    ? pickBalancedBatch(rankedPool, rankedPool.length, state)
    : rankedPool;
  console.log(`[${channel.id}] (${channel.postingBrand || channel.brandName}) Draining up to ${targetCount} READY stories (${freshPool.length} queued, mode=${postMode}, cooldown=${cooldownSeconds}s, dryRun=${flags.dryRun}).`);

  const needsBatchRenderer = !flags.skipRender && candidatePool.some(s => !s.videoUrl);
  const batchRenderer = needsBatchRenderer ? await createBatchRenderer(REPO_ROOT) : null;
  const videoRenderer = (!flags.skipRender && postMode === 'video') ? await createVideoRenderer(REPO_ROOT) : null;
  const sendPhotos = process.env.TELEGRAM_SEND_PHOTOS === 'true';
  let failureCount = 0;
  let succeededCount = 0;
  let liveCount = 0;
  let heldCount = 0;
  let skippedCount = 0;
  let igCount = 0;
  let fbCount = 0;
  let ytCount = 0;
  let runSummaryMsgId = null;
  const errorGroups = new Map();
  let topError = '';
  let topErrorCount = 0;
  const useLiveRunCard = !flags.dryRun && postMode === 'video' && targetCount > 1;

  const updateRunCard = async (status = 'RUNNING') => {
    if (flags.dryRun) return;
    const shouldSend = Boolean(runSummaryMsgId)
      || (postMode === 'video' && (liveCount > 1 || (status === 'DONE' && (liveCount + failureCount + heldCount > 1 || failureCount > 0))));
    if (!shouldSend) return;
    const res = await upsertTelegramRunSummary({
      channel,
      mode: postMode,
      status,
      liveCount,
      failedCount: failureCount,
      heldCount,
      skippedCount,
      igCount,
      fbCount,
      ytCount,
      topError,
      topErrorCount,
      editMessageId: runSummaryMsgId
    });
    if (res?.messageId) runSummaryMsgId = res.messageId;
  };

  const reportRunError = async (stage, storyObj, errorMessage) => {
    const key = normalizeTelegramErrorKey(stage, errorMessage);
    let grp = errorGroups.get(key);
    if (!grp) {
      grp = { count: 0, storyIds: [], messageId: null, stage, errorMessage };
      errorGroups.set(key, grp);
    }
    grp.count += 1;
    if (storyObj?.id && !grp.storyIds.includes(storyObj.id)) {
      grp.storyIds.push(storyObj.id);
    }
    if (grp.count >= topErrorCount) {
      topError = errorMessage;
      topErrorCount = grp.count;
    }
    const res = await upsertTelegramErrorAlert({
      channel,
      mode: postMode,
      stage,
      story: storyObj,
      storyIds: grp.storyIds,
      count: grp.count,
      errorMessage,
      editMessageId: grp.messageId
    });
    if (res?.messageId) grp.messageId = res.messageId;
  };

  try {
    for (let idx = 0; idx < candidatePool.length && succeededCount < targetCount; idx++) {
      const rawStory = candidatePool[idx];
      const storyDir = path.join(outChannelRoot, rawStory.id);

      try {
        console.log(`\n[${channel.id} cand ${idx + 1}/${candidatePool.length}] Checking [${rawStory.id}] ${rawStory.title}`);
        // Skip Carousel safely whenever row provides a Cloudinary video_url (handled exclusively by video workflow)
        if (postMode === 'carousel' && rawStory.videoUrl) {
          console.log(`  SKIPPED [${rawStory.id}]: video_url provided — Carousel skipped safely so video workflow handles it.`);
          skippedCount += 1;
          if (!flags.dryRun) {
            state.seen[rawStory.id] = Date.now();
            advanceSheetCursor(state, rawStory);
            await saveState(statePath, state);
            await notifySheetStatus(rawStory, 'SKIPPED', statusField, channelWebhookUrl, {
              reason: 'Skipped carousel: video_url provided (handled by video workflow)'
            });
          }
          continue;
        }

        const preChars = (rawStory.rssParagraphs || []).join(' ').trim().length || (rawStory.snippet || '').trim().length;
        const needTextEnrich = rawStory.sourceType !== 'sheet_curator' || (!rawStory.videoUrl && preChars < 420);
        const story = needTextEnrich ? await enrichStoryFromArticlePage(rawStory) : rawStory;
        const rawSourceChars = (story.rssParagraphs || []).join(' ').trim().length || (story.snippet || '').trim().length;
        const allowMinimalVideoText = postMode === 'video' && Boolean(story.videoUrl);
        if (!allowMinimalVideoText && rawSourceChars < 420) {
          console.log(`  SKIPPED [${story.id}]: Insufficient full-article content (${rawSourceChars} chars < 420 min). Trying next story.`);
          skippedCount += 1;
          state.blocked.unshift({
            id: story.id,
            title: story.title,
            reasons: [`Insufficient source text (${rawSourceChars} chars)`],
            at: Date.now()
          });
          if (!flags.dryRun) {
            state.seen[story.id] = Date.now();
            advanceSheetCursor(state, story);
            await saveState(statePath, state);
            await notifySheetStatus(story, 'SKIPPED', statusField, channelWebhookUrl, {
              reason: `Skipped: insufficient source text (${rawSourceChars} < 420 chars)`
            });
          }
          continue;
        }

        const toneMode = classifyTonePolicy(story, channel).mode;
        const allowStockFallback = toneMode !== 'STRICT_FACTUAL';
        const verifyVisualFn = batchRenderer && c.rejectWhitePoster !== false
          ? (url, vOpts) => batchRenderer.inspectImageSuitability(url, vOpts)
          : null;
        let incidentVideoPath = '';
        let media = null;
        if (postMode === 'video' && story.videoUrl && !flags.skipRender) {
          const downloaded = await downloadIncidentVideo(story.videoUrl, storyDir);
          if (downloaded?.filePath) {
            incidentVideoPath = downloaded.filePath;
            media = {
              imageUrl: '',
              secondaryImageUrl: '',
              sourceKind: 'cloudinary_video',
              credit: `Video: ${story.publisher || 'Eyewitness'}`,
              verificationLog: [`Cloudinary video READY (${Math.round(downloaded.bytes / 1024)} KB): ${downloaded.urlUsed.slice(0, 72)}`]
            };
          } else if (shouldAbortMissingIncidentVideo(postMode, story, downloaded, { skipRender: flags.skipRender })) {
            throw new Error(`Incident video download failed (${story.videoUrl.slice(0, 72)}) — aborting static fallback so retry can recover`);
          }
        }

        if (!media) {
          media = await resolveStoryMediaNode(story, {
            allowAiImage: c.aiImagePrimary !== false,
            aiImageModel: c.aiImageModel || 'gpt-image-2.5-flare',
            aiImageQuality: c.aiImageQuality || 'low',
            aiImageSize: c.aiImageSize || '1024x1024',
            allowVideoPoster: postMode === 'carousel',
            allowStockFallback,
            verifyVisualFn
          });
        }
        for (const auditLine of media.verificationLog || []) {
          console.log(`  Media Gate: ${auditLine}`);
        }

        const polished = await formatStoryForPublish(story, media, REPO_ROOT, channel);
        console.log(`  Template: ${polished.preset.id} (${polished.preset.name}) | Tone: ${polished.toneMode} | Mode: Direct Sheet (0 API calls)`);

        // Reject thin covers on text/carousel/card runs; incident video clips with minimal text bypass text minimums cleanly.
        const coverGate = (postMode === 'video' && Boolean(story.videoUrl))
          ? { passed: true, reasons: [] }
          : assessCoverInfo(polished.cardData);
        if (!coverGate.passed) {
          console.error(`  GATEKEEPER SKIPPED [${story.id}]: ${coverGate.reasons.join(' | ')}`);
          state.blocked.unshift({
            id: story.id,
            title: story.title,
            reasons: coverGate.reasons,
            at: Date.now()
          });
          if (!flags.dryRun) {
            state.seen[story.id] = Date.now();
            advanceSheetCursor(state, story);
            await saveState(statePath, state);
            await notifySheetStatus(story, 'SKIPPED', statusField, channelWebhookUrl, {
              reason: `Skipped cover gate: ${coverGate.reasons.join('; ')}`
            });
          }
          continue;
        }

        let files = [];
        if (!flags.skipRender) {
          if (postMode === 'video' && videoRenderer) {
            files = await videoRenderer.renderVideoOne({
              presetId: polished.preset.id,
              cardData: polished.cardData,
              outDir: storyDir,
              durationFrames: videoFrames,
              incidentVideoPath,
              maxClipSeconds: pickChannelMaxReelSeconds(channel, process.env)
            });
            const trimNote = files[0]?.hookTrimSec > 0 ? ` (hook-trimmed ${files[0].hookTrimSec}s intro)` : '';
            console.log(`  Rendered ${files[0]?.durationSeconds || 3.1}s MP4 video${trimNote} -> ${files[0]?.filePath}`);
          } else if (batchRenderer) {
            files = await batchRenderer.renderOne({ presetId: polished.preset.id, cardData: polished.cardData, outDir: storyDir });
            console.log(`  Rendered ${files.length} PNG slides -> ${storyDir}`);
          }
        }

        const gate = runQualityGate({
          story,
          cardData: polished.cardData,
          socialCaption: polished.socialCaption,
          files,
          skipRender: flags.skipRender,
          constraints: c,
          mode: postMode,
          toneMode: polished.toneMode,
          firstComment: polished.firstComment,
          platformCaptions: polished.platformCaptions
        });
        if (!gate.passed) {
          const isSparseOnly = gate.reasons.every(r => r.includes('content insufficient') || r.startsWith('Cover '));
          console.error(`  GATEKEEPER ${isSparseOnly ? 'SKIPPED' : 'BLOCKED'} [${story.id}]: ${gate.reasons.join(' | ')}`);
          state.blocked.unshift({
            id: story.id,
            title: story.title,
            reasons: gate.reasons,
            at: Date.now()
          });
          if (!flags.dryRun) {
            state.seen[story.id] = Date.now();
            advanceSheetCursor(state, story);
            await saveState(statePath, state);
            await notifySheetStatus(story, 'SKIPPED', statusField, channelWebhookUrl, {
              reason: `Skipped quality gate: ${gate.reasons.join('; ')}`
            });
          }
          if (!isSparseOnly) failureCount += 1;
          continue;
        }
        console.log('  Gatekeeper: PASSED');

        if (flags.dryRun) {
          await fs.mkdir(storyDir, { recursive: true });
          await maybeRenderStoryCrosspostFile({
            renderer: batchRenderer,
            postMode,
            files,
            outDir: storyDir,
            channel
          });
          await fs.writeFile(path.join(storyDir, 'caption.txt'), polished.socialCaption, 'utf8');
          await fs.writeFile(path.join(storyDir, 'card.json'), JSON.stringify({
            channel: channel.id,
            preset: polished.preset.id,
            cardData: polished.cardData,
            locationSignals: polished.locationSignals || null,
            platformCaptions: polished.platformCaptions || null,
            firstComment: polished.firstComment || ''
          }, null, 2), 'utf8');
          if (polished.locationSignals) {
            const s = polished.locationSignals;
            console.log(`  [DRY-RUN] Geo & Audience Signals: ${s.locationDisplay}, ${s.country} (${s.latitude}, ${s.longitude}) | Beat: ${s.beatEn} | Audience: ${s.audienceEn} | Lang: ${s.language}`);
          }
          console.log('  [DRY-RUN] Caption preview:\n  ' + polished.socialCaption.replace(/\n/g, '\n  '));
          if (polished.firstComment) console.log(`  [DRY-RUN] First comment poll: ${polished.firstComment}`);
          succeededCount += 1;
          continue;
        }

        const holdCheck = shouldHoldForHumanApproval(polished, channel);
        if (holdCheck.hold) {
          console.log(`  GATEKEEPER HOLD [${story.id}]: ${holdCheck.reason}`);
          const leanPendingCard = {
            ...polished.cardData,
            imageUrl: media.imageUrl ? (media.resolvedImageUrl || story.imageUrl || '') : '',
            slides: polished.cardData.slides.map(s => ({
              ...s,
              imageUrl: s.imageUrl && !String(s.imageUrl).startsWith('data:') ? s.imageUrl : ''
            }))
          };
          pendingQueue.unshift({
            id: story.id,
            channelId: channel.id,
            queuedAt: Date.now(),
            holdReason: holdCheck.reason,
            story,
            preset: polished.preset,
            cardData: leanPendingCard,
            socialCaption: polished.socialCaption,
            platformCaptions: polished.platformCaptions || null,
            locationSignals: polished.locationSignals || null,
            firstComment: polished.firstComment || '',
            toneMode: polished.toneMode || '',
            aiUsed: polished.aiUsed
          });
          await savePendingQueue(pendingPath, pendingQueue);
          await notifyTelegramApproval({
            story,
            preset: polished.preset,
            cardData: polished.cardData,
            socialCaption: polished.socialCaption,
            holdReason: `[${channel.postingBrand || channel.id}] ${holdCheck.reason}`,
            channel
          });
          heldCount += 1;
          succeededCount += 1;
          await updateRunCard('RUNNING');
          continue;
        }

        if (process.env.SKIP_IF_UNCONFIGURED === 'true' && credsMissingCompletely) {
          console.log(`  [READY] Passed Gatekeeper (${files.length} PNGs) — add META_*_${channel.envPrefix} & CLOUDINARY_* secrets in GitHub Settings to go 100% auto-live.`);
          succeededCount += 1;
          continue;
        }

        validatePublishConfig({ accessToken, igUserId, fbPageId }, channel, postMode);
        const storyFile = igUserId
          ? await maybeRenderStoryCrosspostFile({
            renderer: batchRenderer,
            postMode,
            files,
            outDir: storyDir,
            channel
          })
          : null;
        const pubRes = await publishItemWithChecks({
          channelId: channel.id,
          channel,
          item: { story, media, ...polished },
          files,
          storyFile,
          mode: postMode,
          accessToken,
          igUserId,
          fbPageId,
          state,
          statePath
        });
        const webPosterPath = await prepareWebPosterForArchive({
          repoRoot: REPO_ROOT,
          story,
          media,
          cardData: polished.cardData,
          pubRes,
          mode: postMode,
          files,
          videoSourcePath: incidentVideoPath
        });
        if (postMode === 'video' && story.videoUrl) {
          const deletedSrc = await destroySourceCloudinaryVideo(story.videoUrl);
          if (deletedSrc) {
            console.log(`  Auto-deleted source Cloudinary video (${story.videoUrl.slice(0, 68)})`);
          }
        }
        advanceSheetCursor(state, story);
        await saveState(statePath, state);
        const publishedPlatforms = [
          pubRes?.instagramId ? 'IG' : '',
          pubRes?.facebookId ? 'FB' : '',
          pubRes?.youtubeId ? 'YT' : ''
        ].filter(Boolean).join('+');
        const markImageVideoNa = postMode === 'carousel'
          && !story.videoUrl
          && channel?.staticVideoEnabled === false
          && channel?.videoStatusColumn;
        await notifySheetStatus(story, 'POSTED', statusField, channelWebhookUrl, {
          reason: `Published ${publishedPlatforms || postMode}${story.abVariant ? ` [${story.abVariant}]` : ''}`,
          postedAt: formatIstStamp(),
          liveLinks: formatLiveLinks(pubRes || {}),
          ...(markImageVideoNa ? { companionColumn: channel.videoStatusColumn, companionStatus: 'N/A' } : {})
        });
        try {
          const webRes = await publishStoryToWebArchive({
            repoRoot: REPO_ROOT,
            story,
            cardData: polished.cardData,
            polished: { ...polished, media },
            pubRes: { ...pubRes, ...(webPosterPath ? { webPosterPath } : {}) },
            channel,
            mode: postMode
          });
          if (webRes.written) {
            console.log(`  Saved website article shard -> data/web/${webRes.fileName} (${webRes.record.slug})`);
          } else {
            console.log(`  Website archive skipped: ${webRes.reason}`);
          }
        } catch (webErr) {
          console.warn(`  Web archive sync skipped (non-fatal): ${webErr.message}`);
        }
        liveCount += 1;
        if (pubRes?.instagramId) igCount += 1;
        if (pubRes?.facebookId) fbCount += 1;
        if (pubRes?.youtubeId) ytCount += 1;
        if (useLiveRunCard) {
          await updateRunCard('RUNNING');
        } else {
          await notifyTelegramPublished({
            channel,
            mode: postMode,
            story,
            headline: polished.cardData?.headline,
            platforms: publishedPlatforms,
            liveLinks: formatLiveLinks(pubRes || {}),
            ...resolvePlatformDirectUrls(pubRes || {}),
            storyPublished: Boolean(pubRes?.instagramStoryId),
            commentsPosted: [pubRes?.instagramCommentId, pubRes?.facebookCommentId, pubRes?.youtubeCommentId].filter(Boolean).length,
            locationDisplay: polished.locationSignals?.locationDisplay || '',
            abVariant: story.abVariant || '',
            photoBuffer: (sendPhotos && postMode !== 'video') ? files?.[0]?.buffer : null,
            disableNotification: true
          });
        }
        succeededCount += 1;

        if (succeededCount < targetCount && idx < candidatePool.length - 1 && postDelayMs > 0) {
          console.log(`  Cooling down ${Math.round(postDelayMs / 1000)}s before next upload...`);
          await new Promise(r => setTimeout(r, postDelayMs));
        }
      } catch (err) {
        failureCount += 1;
        // If one platform (e.g. IG) already published live, count this post toward
        // maxPosts and mark Sheet POSTED so a single-platform failure does not re-queue it.
        if (err.partialSuccess) {
          succeededCount += 1;
          if (!flags.dryRun) {
            advanceSheetCursor(state, rawStory);
            await notifySheetStatus(rawStory, 'POSTED', statusField, channelWebhookUrl, {
              reason: `Partial publish (${err.message.slice(0, 140)})`,
              postedAt: formatIstStamp()
            });
            await reportRunError('Partial Platform Error', rawStory, err.message);
            await updateRunCard('RUNNING');
          }
        }
        console.error(`  Story [${rawStory.id}] FAILED:`, err.message);
        if (!flags.dryRun && !err.alreadyLoggedFailure) {
          state.failed.unshift({
            id: rawStory.id,
            title: rawStory.title,
            errors: [err.message],
            at: Date.now()
          });
          await saveState(statePath, state);
        }
        if (!flags.dryRun && !err.partialSuccess) {
          const failCountForStory = state.failed.filter(f => f?.id === rawStory.id).length;
          const isRenderGate = /tofu|font|glyph|blank|cors/i.test(err.message);
          if (failCountForStory >= maxRetries || isAuthOrTokenError(err) || isRenderGate) {
            await reportRunError(
              isAuthOrTokenError(err)
                ? 'Auth / Token Error'
                : (isRenderGate ? 'Render / Tofu Gatekeeper' : 'Permanent Failure'),
              rawStory,
              err.message
            );
          }
          if (failCountForStory >= maxRetries) {
            await notifySheetStatus(rawStory, 'FAILED', statusField, channelWebhookUrl, {
              reason: `FAILED (${failCountForStory}x): ${err.message.slice(0, 180)}`
            });
          }
          await updateRunCard('RUNNING');
        }
      } finally {
        if (!keepLocal) {
          await removeDirSafe(storyDir);
        }
      }
    }
  } finally {
    if (batchRenderer) await batchRenderer.close();
    if (videoRenderer) await videoRenderer.close();
  }

  if (!flags.dryRun) {
    await saveState(statePath, state);
    await savePendingQueue(pendingPath, pendingQueue);
    await updateRunCard('DONE');
  }
  if (failureCount > 0 && succeededCount === 0) {
    throw new Error(`[${channel.id}] Completed with ${failureCount} failed/blocked story check(s).`);
  }
  if (failureCount > 0) {
    console.warn(`[${channel.id}] Succeeded ${succeededCount} post(s), with ${failureCount} earlier candidate error(s) logged in state.failed.`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  run().catch(err => {
    console.error('Autopost failed:', err.message);
    process.exit(1);
  });
}

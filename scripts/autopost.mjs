import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectUnseenStories,
  enrichStoryFromArticlePage,
  loadChannelConfig,
  loadState,
  pickBalancedBatch,
  rankStoriesByImportance,
  resolveStoryMediaNode,
  saveState
} from '../src/automation/collect.mjs';
import { polishStoryWithSafeAI } from '../src/automation/ai_polish.mjs';
import { createBatchRenderer, removeDirSafe } from '../src/automation/render_carousel.mjs';
import { destroyCloudinaryAssets, isCloudinaryConfigured, uploadTempPngsToCloudinary } from '../src/automation/storage_host.mjs';
import { publishFacebookCarousel, publishInstagramCarousel, verifyMetaAccessToken } from '../src/automation/meta_publisher.mjs';
import {
  loadPendingQueue,
  notifyTelegramApproval,
  assessCoverInfo,
  runQualityGate,
  savePendingQueue,
  shouldHoldForHumanApproval
} from '../src/automation/gatekeeper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(REPO_ROOT, 'out');

async function loadLocalEnvIfPresent(envPath) {
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch (_) {}
}

function parseFlags(argv) {
  const flags = {
    channelId: process.env.CHANNEL_ID?.trim() || 'ts-ap',
    dryRun: argv.includes('--dry-run'),
    skipRender: argv.includes('--skip-render'),
    maxPosts: null,
    approveId: process.env.APPROVE_ID?.trim() || ''
  };
  for (const arg of argv) {
    if (arg.startsWith('--channel=')) flags.channelId = arg.slice(10).trim();
    if (arg.startsWith('--max=')) flags.maxPosts = Math.max(1, Number(arg.slice(6)) || 1);
    if (arg.startsWith('--approve=')) flags.approveId = arg.slice(10).trim();
  }
  return flags;
}

export function resolveChannelCredentials(channel) {
  const prefix = channel?.envPrefix || 'TSAP';
  const isDefault = channel?.id === 'ts-ap';
  return {
    accessToken: (process.env[`META_PAGE_ACCESS_TOKEN_${prefix}`] || (isDefault ? process.env.META_PAGE_ACCESS_TOKEN : '') || '').trim(),
    igUserId: (process.env[`META_IG_USER_ID_${prefix}`] || (isDefault ? process.env.META_IG_USER_ID : '') || '').trim(),
    fbPageId: (process.env[`META_FB_PAGE_ID_${prefix}`] || (isDefault ? process.env.META_FB_PAGE_ID : '') || '').trim()
  };
}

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

function validatePublishConfig({ accessToken, igUserId, fbPageId }, channel) {
  const prefix = channel?.envPrefix || 'TSAP';
  if (!accessToken || (!igUserId && !fbPageId)) {
    throw new Error(`Failure check [${channel?.id || 'ts-ap'}]: Missing META_PAGE_ACCESS_TOKEN_${prefix} or target IG/FB ID.`);
  }
  if (igUserId && !isCloudinaryConfigured()) {
    throw new Error('Failure check: Instagram publishing requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }
}

function buildCarouselAltTexts(item, slideCount) {
  const card = item?.cardData || {};
  const headline = String(card.headline || item?.story?.title || '').trim();
  const summary = String(card.summary || '').trim();
  const brand = String(card.brandBadge || channelBrandFallback(item)).trim();
  const out = [`${headline} — ${summary} | ${brand}`.slice(0, 900)];
  const slides = Array.isArray(card.slides) ? card.slides : [];
  for (let i = 1; i < slideCount; i++) {
    const s = slides[i - 1] || {};
    const excerpt = String(s.body || '').replace(/\s+/g, ' ').trim().slice(0, 520);
    out.push(`${headline} | ${excerpt} | ${brand}`.slice(0, 900));
  }
  return out;
}

function channelBrandFallback(item) {
  return item?.story?.publisher || 'EnrootOne';
}

async function publishItemWithChecks({
  channelId,
  item,
  files,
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
    if (igUserId || isCloudinaryConfigured()) {
      cloudUploads = await uploadTempPngsToCloudinary(files, `enrootone/${channelId}/${item.story.id}`);
      publicUrls = cloudUploads.map(u => u.url);
      console.log(`  Uploaded ${publicUrls.length} temporary PNGs to Cloudinary.`);
    }

    const publishTasks = [];
    if (igUserId) {
      const altTexts = buildCarouselAltTexts(item, publicUrls.length);
      publishTasks.push(
        publishInstagramCarousel({
          igUserId,
          accessToken,
          imageUrls: publicUrls,
          altTexts,
          caption: item.socialCaption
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

    if (fbPageId) {
      publishTasks.push(
        publishFacebookCarousel({
          fbPageId,
          accessToken,
          files,
          publicImageUrls: publicUrls,
          caption: item.socialCaption
        }).then(fbRes => {
          publishedResults.facebookId = fbRes.id;
          console.log(`  Published Facebook Post ID: ${fbRes.id}`);
        }).catch(err => {
          publishedResults.facebookError = err.message;
          platformErrors.push(`Facebook: ${err.message}`);
          console.error(`  Facebook publish FAILED: ${err.message}`);
        })
      );
    }

    await Promise.all(publishTasks);

    const anySucceeded = Boolean(publishedResults.instagramId || publishedResults.facebookId);
    if (anySucceeded) {
      state.seen[item.story.id] = Date.now();
      state.published.unshift({
        id: item.story.id,
        channelId,
        regionHint: item.story.regionHint,
        title: item.cardData.headline,
        link: item.story.link,
        presetId: item.preset.id,
        slides: files.length,
        aiUsed: item.aiUsed,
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
      console.log(`  Auto-deleted ${cleaned}/${cloudUploads.length} temporary Cloudinary images.`);
    }
  }
}

async function run() {
  await loadLocalEnvIfPresent(path.join(REPO_ROOT, '.env'));
  const flags = parseFlags(process.argv.slice(2));
  const channel = await loadChannelConfig(REPO_ROOT, flags.channelId);
  const statePath = path.join(REPO_ROOT, 'data', 'state', `${channel.id}.json`);
  const pendingPath = path.join(REPO_ROOT, 'data', 'pending', `${channel.id}.json`);
  const outChannelRoot = path.join(OUT_ROOT, channel.id);

  const c = channel.constraints || {};
  if (!flags.dryRun && !flags.approveId && !process.argv.includes('--force') && channel.automationEnabled === false) {
    console.log(`Channel [${channel.id}] (${channel.postingBrand}) skipped: automationEnabled=false.`);
    return;
  }

  const includeEnglish = process.env.INCLUDE_ENGLISH !== undefined ? process.env.INCLUDE_ENGLISH !== 'false' : (c.includeEnglish ?? channel.includeEnglish ?? true);
  const retentionHours = Number(process.env.RETENTION_HOURS) || 48;
  const maxPosts = flags.maxPosts || Number(process.env.MAX_POSTS_PER_RUN) || Number(c.maxPostsPerRun) || 1;
  const postDelayMs = flags.dryRun ? 0 : (Number(process.env.POST_DELAY_SECONDS ?? 45) * 1000);
  const keepLocal = flags.dryRun || process.env.KEEP_LOCAL_PNGS === 'true';
  const useBalanced = process.env.BALANCED_REGIONS === 'true' || Boolean(channel.balancedRegions);
  const allowLivePublish = !flags.dryRun && process.env.REQUIRE_APPROVAL !== 'true' && channel.autoPostEnabled !== false;

  if (!keepLocal) await cleanupOldOutputDirs(outChannelRoot);

  const state = await loadState(statePath, retentionHours);
  let pendingQueue = await loadPendingQueue(pendingPath, retentionHours);

  const { accessToken, igUserId, fbPageId } = resolveChannelCredentials(channel);

  const credsMissingCompletely = !accessToken && !igUserId && !fbPageId;

  if (allowLivePublish) {
    if (process.env.SKIP_IF_UNCONFIGURED === 'true' && credsMissingCompletely) {
      console.log(`Channel [${channel.id}] (${channel.postingBrand}): META_*_${channel.envPrefix} secrets not added yet — running live RSS/render/gatekeeper verification without posting.`);
    } else {
      validatePublishConfig({ accessToken, igUserId, fbPageId }, channel);
      await verifyMetaAccessToken(accessToken);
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
      validatePublishConfig({ accessToken, igUserId, fbPageId }, channel);
      await verifyMetaAccessToken(accessToken);
    }

    const storyDir = path.join(outChannelRoot, target.id);
    const renderer = flags.skipRender ? null : await createBatchRenderer(REPO_ROOT);
    try {
      const renderCard = { ...target.cardData };
      if (renderCard.imageUrl && !renderCard.imageUrl.startsWith('data:')) {
        const refreshedMedia = await resolveStoryMediaNode(target.story || {});
        if (refreshedMedia.imageUrl) renderCard.imageUrl = refreshedMedia.imageUrl;
      }
      const files = renderer
        ? await renderer.renderOne({ presetId: target.preset.id, cardData: renderCard, outDir: storyDir })
        : [];
      const gate = runQualityGate({
        story: target.story,
        cardData: target.cardData,
        socialCaption: target.socialCaption,
        files,
        skipRender: flags.skipRender
      });
      if (!gate.passed) {
        throw new Error(`Gatekeeper blocked approved story [${target.id}]: ${gate.reasons.join('; ')}`);
      }
      if (!flags.dryRun) {
        await publishItemWithChecks({ channelId: channel.id, item: target, files, accessToken, igUserId, fbPageId, state, statePath });
        pendingQueue = pendingQueue.filter(p => p.id !== target.id);
        await savePendingQueue(pendingPath, pendingQueue);
      } else {
        console.log(`[DRY-RUN][${channel.id}] Approved story [${target.id}] passed gatekeeper (${files.length} PNGs).`);
      }
    } finally {
      if (renderer) await renderer.close();
      if (!keepLocal) await removeDirSafe(storyDir);
    }
    return;
  }

  const maxAgeHours = Number(process.env.MAX_STORY_AGE_HOURS ?? c.maxStoryAgeHours ?? 36);
  const maxRetries = Math.max(1, Number(process.env.MAX_STORY_RETRIES ?? 2));
  const retrySkipIds = buildRetrySkipSet(state.failed, maxRetries);

  const { stories, warnings, feedCount } = await collectUnseenStories({
    feeds: channel.feeds,
    includeEnglish,
    seen: state.seen,
    recentPublished: state.published,
    pendingItems: pendingQueue,
    skipIds: retrySkipIds,
    maxAgeHours
  });
  if (warnings.length) {
    console.warn(`[${channel.id}] Feed warnings:`, warnings.join(' | '));
  }
  if (!stories.length && feedCount > 0 && warnings.length >= feedCount && !flags.dryRun) {
    throw new Error(`[${channel.id}] All ${feedCount} RSS feeds failed: ${warnings.join(' | ')}`);
  }

  const pendingIds = new Set(pendingQueue.map(p => p.id));
  const freshPool = stories.filter(s => !pendingIds.has(s.id));

  if (!freshPool.length) {
    console.log(`[${channel.id}] No fresh unseen stories available.`);
    await saveState(statePath, state);
    await savePendingQueue(pendingPath, pendingQueue);
    return;
  }

  const useChronologicalOnly = process.env.CHRONOLOGICAL_ONLY === 'true';
  const rankedPool = useChronologicalOnly ? freshPool : rankStoriesByImportance(freshPool);
  const candidatePool = useBalanced
    ? pickBalancedBatch(rankedPool, Math.min(rankedPool.length, maxPosts * 6), state)
    : rankedPool.slice(0, Math.min(rankedPool.length, maxPosts * 6));
  console.log(`[${channel.id}] (${channel.postingBrand || channel.brandName}) Target=${maxPosts} from ${freshPool.length} unseen (dryRun=${flags.dryRun}, ranked=${!useChronologicalOnly}).`);

  const batchRenderer = flags.skipRender ? null : await createBatchRenderer(REPO_ROOT);
  let failureCount = 0;
  let succeededCount = 0;

  try {
    for (let idx = 0; idx < candidatePool.length && succeededCount < maxPosts; idx++) {
      const rawStory = candidatePool[idx];
      const storyDir = path.join(outChannelRoot, rawStory.id);

      try {
        console.log(`\n[${channel.id} cand ${idx + 1}/${candidatePool.length}] Checking [${rawStory.id}] ${rawStory.title}`);
        const story = await enrichStoryFromArticlePage(rawStory);
        const rawSourceChars = (story.rssParagraphs || []).join(' ').trim().length || (story.snippet || '').trim().length;
        if (rawSourceChars < 420) {
          console.log(`  SKIPPED [${story.id}]: Insufficient full-article content (${rawSourceChars} chars < 420 min). Trying next story.`);
          state.blocked.unshift({
            id: story.id,
            title: story.title,
            reasons: [`Insufficient source text (${rawSourceChars} chars)`],
            at: Date.now()
          });
          if (!flags.dryRun) {
            state.seen[story.id] = Date.now();
            await saveState(statePath, state);
          }
          continue;
        }

        const media = await resolveStoryMediaNode(story);
        let secondaryAudit = null;
        if (batchRenderer && media.secondaryImageUrl) {
          secondaryAudit = await batchRenderer.inspectImageSuitability(media.secondaryImageUrl);
          if (!secondaryAudit.suitable) media.secondaryImageUrl = '';
        }
        if (batchRenderer && c.rejectWhitePoster !== false && media.imageUrl) {
          const imgAudit = await batchRenderer.inspectImageSuitability(media.imageUrl);
          if (!imgAudit.suitable) {
            if (media.secondaryImageUrl && secondaryAudit?.suitable) {
              console.log(`  Primary photo rejected (${imgAudit.reason}) -> promoted suitable secondary photo.`);
              media.imageUrl = media.secondaryImageUrl;
              media.secondaryImageUrl = '';
            } else {
              console.log(`  Photo rejected (${imgAudit.reason}) -> switching cleanly to text-first layout.`);
              media.imageUrl = '';
              media.sourceKind = 'backdrop_only';
              media.credit = '';
            }
          }
        }

        const polished = await polishStoryWithSafeAI(story, media, REPO_ROOT, channel);
        const aiTag = polished.aiUsed
          ? `${polished.provider} | ${polished.toneMode} | ${polished.totalTokens || 0} tokens`
          : polished.reason;
        console.log(`  Template: ${polished.preset.id} (${polished.preset.name}) | AI: ${aiTag}`);

        // Reject thin covers before rendering PNGs or attempting publication.
        const coverGate = assessCoverInfo(polished.cardData);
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
            await saveState(statePath, state);
          }
          continue;
        }

        const files = batchRenderer
          ? await batchRenderer.renderOne({ presetId: polished.preset.id, cardData: polished.cardData, outDir: storyDir })
          : [];
        if (batchRenderer) console.log(`  Rendered ${files.length} PNG slides -> ${storyDir}`);

        const gate = runQualityGate({
          story,
          cardData: polished.cardData,
          socialCaption: polished.socialCaption,
          files,
          skipRender: flags.skipRender,
          constraints: c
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
            await saveState(statePath, state);
          }
          if (!isSparseOnly) failureCount += 1;
          continue;
        }
        console.log('  Gatekeeper: PASSED');

        if (flags.dryRun) {
          await fs.mkdir(storyDir, { recursive: true });
          await fs.writeFile(path.join(storyDir, 'caption.txt'), polished.socialCaption, 'utf8');
          await fs.writeFile(path.join(storyDir, 'card.json'), JSON.stringify({ channel: channel.id, preset: polished.preset.id, cardData: polished.cardData }, null, 2), 'utf8');
          console.log('  [DRY-RUN] Caption preview:\n  ' + polished.socialCaption.replace(/\n/g, '\n  '));
          succeededCount += 1;
          continue;
        }

        const holdCheck = shouldHoldForHumanApproval(polished, channel);
        if (holdCheck.hold) {
          console.log(`  GATEKEEPER HOLD [${story.id}]: ${holdCheck.reason}`);
          const leanPendingCard = {
            ...polished.cardData,
            imageUrl: media.imageUrl ? (story.imageUrl || '') : '',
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
            aiUsed: polished.aiUsed
          });
          await savePendingQueue(pendingPath, pendingQueue);
          await notifyTelegramApproval({
            story,
            preset: polished.preset,
            cardData: polished.cardData,
            socialCaption: polished.socialCaption,
            holdReason: `[${channel.postingBrand || channel.id}] ${holdCheck.reason}`
          });
          succeededCount += 1;
          continue;
        }

        if (process.env.SKIP_IF_UNCONFIGURED === 'true' && credsMissingCompletely) {
          console.log(`  [READY] Passed Gatekeeper (${files.length} PNGs) — add META_*_${channel.envPrefix} & CLOUDINARY_* secrets in GitHub Settings to go 100% auto-live.`);
          succeededCount += 1;
          continue;
        }

        validatePublishConfig({ accessToken, igUserId, fbPageId }, channel);
        await publishItemWithChecks({
          channelId: channel.id,
          item: { story, ...polished },
          files,
          accessToken,
          igUserId,
          fbPageId,
          state,
          statePath
        });
        succeededCount += 1;

        if (succeededCount < maxPosts && idx < candidatePool.length - 1 && postDelayMs > 0) {
          console.log(`  Cooling down ${Math.round(postDelayMs / 1000)}s before next upload...`);
          await new Promise(r => setTimeout(r, postDelayMs));
        }
      } catch (err) {
        failureCount += 1;
        // If one platform (e.g. IG) already published live, count this post toward
        // maxPosts so a single-platform failure does not spam the other platform.
        if (err.partialSuccess) succeededCount += 1;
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
      } finally {
        if (!keepLocal) {
          await removeDirSafe(storyDir);
        }
      }
    }
  } finally {
    if (batchRenderer) await batchRenderer.close();
  }

  if (!flags.dryRun) {
    await saveState(statePath, state);
    await savePendingQueue(pendingPath, pendingQueue);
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

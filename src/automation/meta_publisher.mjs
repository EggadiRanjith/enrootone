const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

function isTransientMetaStatus(status, payload) {
  if (status >= 500 || status === 429) return true;
  const code = payload?.error?.code;
  return code === 1 || code === 2 || payload?.error?.is_transient === true;
}

export async function checkMetaTokenHealth({ accessToken }) {
  const token = String(accessToken || '').trim();
  if (!token) return { ok: false, error: 'Missing token' };
  try {
    const res = await fetch(
      `${GRAPH_BASE}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(12000) }
    );
    const payload = await res.json().catch(() => ({}));
    const d = payload?.data;
    if (!res.ok || payload?.error || !d) {
      return { ok: false, error: payload?.error?.message || `HTTP ${res.status}` };
    }
    const rawExp = Number(d.data_access_expires_at || d.expires_at || 0);
    if (!rawExp || rawExp === 0) {
      return { ok: Boolean(d.is_valid !== false), expiresAtMs: null, daysRemaining: null, isExpiringSoon: false };
    }
    const expMs = rawExp * 1000;
    const daysRemaining = Number(((expMs - Date.now()) / 86400000).toFixed(1));
    return {
      ok: Boolean(d.is_valid !== false) && daysRemaining > 0,
      expiresAtMs: expMs,
      daysRemaining,
      isExpiringSoon: daysRemaining <= 7
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function getInstagramPermalink({ mediaId, accessToken }) {
  const cleanId = String(mediaId || '').trim();
  const token = String(accessToken || '').trim();
  if (!cleanId || !token) return '';
  try {
    const res = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(cleanId)}?fields=permalink&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    const payload = await res.json().catch(() => ({}));
    return (res.ok && payload?.permalink) ? String(payload.permalink).trim() : '';
  } catch (_) {
    return '';
  }
}

export async function verifyMetaAccessToken(accessToken) {
  const token = String(accessToken || '').trim();
  if (!token) throw new Error('Failure check: META_PAGE_ACCESS_TOKEN is empty.');
  const res = await fetch(`${GRAPH_BASE}/me?fields=id,name&access_token=${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(12000)
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.error || !payload.id) {
    throw new Error(`Meta token pre-check failed: ${payload?.error?.message || `HTTP ${res.status}`}`);
  }
  return payload;
}

async function graphPost(endpoint, paramsOrForm, isForm = false, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${GRAPH_BASE}${endpoint}`, {
        method: 'POST',
        headers: isForm ? undefined : { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: isForm ? paramsOrForm : new URLSearchParams(paramsOrForm),
        signal: AbortSignal.timeout(30000)
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok && !payload.error) return payload;

      const msg = `Meta Graph API error on ${endpoint}: ${payload?.error?.message || res.status}`;
      if (attempt < retries && isTransientMetaStatus(res.status, payload)) {
        await new Promise(r => setTimeout(r, 4000));
        continue;
      }
      throw new Error(msg);
    } catch (err) {
      if (attempt < retries && (err.name === 'TimeoutError' || err.name === 'AbortError' || err.cause?.code)) {
        await new Promise(r => setTimeout(r, 4000));
        continue;
      }
      throw err;
    }
  }
}

async function waitForIgContainer(containerId, token, maxWaitMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    try {
      const res = await fetch(`${GRAPH_BASE}/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(token)}`, {
        signal: AbortSignal.timeout(15000)
      });
      const info = await res.json().catch(() => ({}));
      if (info.status_code === 'FINISHED') return true;
      if (info.status_code === 'ERROR' || info.status_code === 'EXPIRED') {
        throw new Error(`IG container ${containerId} failed: ${info.status || info.status_code}`);
      }
    } catch (err) {
      // Fail immediately on explicit IG container rejection; tolerate transient poll/network errors until timeout
      if (err.message.includes('IG container ')) throw err;
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  throw new Error(`Timed out waiting for IG container ${containerId}`);
}

function isLocationParamError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('location_id') || msg.includes('invalid_location') || msg.includes('place') || msg.includes('(#100)');
}

export async function publishInstagramCarousel({ igUserId, accessToken, imageUrls, altTexts = [], caption, locationId = '' }) {
  if (!Array.isArray(imageUrls) || imageUrls.length < 2) {
    throw new Error('Instagram carousel requires at least 2 public HTTPS image URLs.');
  }

  const children = await Promise.all(imageUrls.map(async (imgUrl, idx) => {
    const params = {
      image_url: imgUrl,
      is_carousel_item: 'true',
      access_token: accessToken
    };
    const alt = String(altTexts?.[idx] || '').trim().slice(0, 950);
    if (alt) params.alt_text = alt;
    const child = await graphPost(`/${encodeURIComponent(igUserId)}/media`, params);
    await waitForIgContainer(child.id, accessToken);
    return child.id;
  }));

  const cleanLocationId = String(locationId || '').trim();
  const carouselParams = {
    media_type: 'CAROUSEL',
    children: children.join(','),
    caption,
    access_token: accessToken
  };
  if (cleanLocationId) carouselParams.location_id = cleanLocationId;

  let carousel;
  try {
    carousel = await graphPost(`/${encodeURIComponent(igUserId)}/media`, carouselParams);
  } catch (err) {
    if (!cleanLocationId || !isLocationParamError(err)) throw err;
    console.warn(`  IG carousel location_id (${cleanLocationId}) rejected, retrying without location_id: ${err.message}`);
    delete carouselParams.location_id;
    carousel = await graphPost(`/${encodeURIComponent(igUserId)}/media`, carouselParams);
  }
  await waitForIgContainer(carousel.id, accessToken);

  const published = await graphPost(`/${encodeURIComponent(igUserId)}/media_publish`, {
    creation_id: carousel.id,
    access_token: accessToken
  });
  return { id: published.id };
}

export async function resolvePageAccessToken(fbPageId, accessToken) {
  const token = String(accessToken || '').trim();
  const pageId = String(fbPageId || '').trim();
  if (!token || !pageId) return token;
  try {
    const res = await fetch(`${GRAPH_BASE}/${encodeURIComponent(pageId)}?fields=access_token&access_token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(12000)
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && payload?.access_token) return String(payload.access_token).trim();
  } catch (_) {}
  return token;
}

export async function publishFacebookSinglePhoto({ fbPageId, accessToken, file, publicImageUrl, caption, placeId = '' }) {
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);
  const cleanPlaceId = String(placeId || '').trim();
  if (publicImageUrl) {
    const params = {
      url: publicImageUrl,
      message: caption,
      published: 'true',
      access_token: pageToken
    };
    if (cleanPlaceId) params.place = cleanPlaceId;
    try {
      const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, params);
      return { id: res.post_id || res.id, photoId: res.id };
    } catch (err) {
      if (!cleanPlaceId || !isLocationParamError(err)) throw err;
      console.warn(`  FB photo place (${cleanPlaceId}) rejected, retrying without place: ${err.message}`);
      delete params.place;
      const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, params);
      return { id: res.post_id || res.id, photoId: res.id };
    }
  }
  const makeForm = (withPlace) => {
    const form = new FormData();
    form.append('source', new Blob([file.buffer], { type: 'image/png' }), file.fileName || 'slide-01.png');
    form.append('message', caption);
    form.append('published', 'true');
    if (withPlace && cleanPlaceId) form.append('place', cleanPlaceId);
    form.append('access_token', pageToken);
    return form;
  };
  try {
    const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, makeForm(true), true);
    return { id: res.post_id || res.id, photoId: res.id };
  } catch (err) {
    if (!cleanPlaceId || !isLocationParamError(err)) throw err;
    console.warn(`  FB photo place (${cleanPlaceId}) rejected, retrying without place: ${err.message}`);
    const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, makeForm(false), true);
    return { id: res.post_id || res.id, photoId: res.id };
  }
}

export async function publishFacebookCarousel({ fbPageId, accessToken, files, publicImageUrls, caption }) {
  // Exchange a System User or User token for the Page's own token so Meta does not
  // reject unpublished photo uploads with "(#200) must be posted as the page itself".
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);
  const mediaIds = await Promise.all(files.map(async (file, i) => {
    const url = publicImageUrls?.[i];
    if (url) {
      const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, {
        url,
        published: 'false',
        access_token: pageToken
      });
      return res.id;
    }
    const form = new FormData();
    form.append('source', new Blob([file.buffer], { type: 'image/png' }), file.fileName);
    form.append('published', 'false');
    form.append('access_token', pageToken);
    const res = await graphPost(`/${encodeURIComponent(fbPageId)}/photos`, form, true);
    return res.id;
  }));

  const feedParams = {
    message: caption,
    access_token: pageToken
  };
  mediaIds.forEach((id, idx) => {
    feedParams[`attached_media[${idx}]`] = JSON.stringify({ media_fbid: id });
  });

  const post = await graphPost(`/${encodeURIComponent(fbPageId)}/feed`, feedParams);
  return { id: post.id };
}

export async function publishInstagramReel({ igUserId, accessToken, videoUrl, caption, thumbOffsetMs = 0, locationId = '' }) {
  if (!videoUrl || !/^https:\/\//i.test(videoUrl)) {
    throw new Error('Instagram Reel requires a public HTTPS video URL.');
  }
  const cleanLocationId = String(locationId || '').trim();
  const params = {
    media_type: 'REELS',
    video_url: videoUrl,
    share_to_feed: 'true',
    caption,
    access_token: accessToken
  };
  if (Number.isFinite(thumbOffsetMs) && thumbOffsetMs > 0) {
    params.thumb_offset = String(Math.round(thumbOffsetMs));
  }
  if (cleanLocationId) params.location_id = cleanLocationId;

  let container;
  try {
    container = await graphPost(`/${encodeURIComponent(igUserId)}/media`, params);
  } catch (err) {
    if (!cleanLocationId || !isLocationParamError(err)) throw err;
    console.warn(`  IG Reel location_id (${cleanLocationId}) rejected, retrying without location_id: ${err.message}`);
    delete params.location_id;
    container = await graphPost(`/${encodeURIComponent(igUserId)}/media`, params);
  }
  await waitForIgContainer(container.id, accessToken, 120000);

  const published = await graphPost(`/${encodeURIComponent(igUserId)}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken
  });
  return { id: published.id };
}

async function verifyFacebookVideoStatus({ videoId, pageToken, maxWaitMs = 90000 }) {
  const started = Date.now();
  let lastPayload = {};
  while (Date.now() - started < maxWaitMs) {
    const res = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(videoId)}?fields=status,permalink_url,published&access_token=${encodeURIComponent(pageToken)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    const payload = await res.json().catch(() => ({}));
    lastPayload = payload;
    if (res.ok && !payload.error) {
      const st = payload.status || {};
      const videoStatus = String(st.video_status || '').toLowerCase();
      const procStatus = String(st.processing_phase?.status || '').toLowerCase();
      const pubStatus = String(st.publishing_phase?.status || '').toLowerCase();
      if (videoStatus === 'error' || procStatus === 'error' || pubStatus === 'error') {
        throw new Error(`Facebook Reel processing failed (${videoId}): ${JSON.stringify(st)}`);
      }
      if (videoStatus === 'ready' || (procStatus === 'complete' && (payload.published === true || pubStatus === 'complete'))) {
        return {
          videoStatus: st.video_status || 'ready',
          published: Boolean(payload.published ?? true),
          permalinkUrl: payload.permalink_url ? String(payload.permalink_url) : ''
        };
      }
    }
    await new Promise(r => setTimeout(r, 4000));
  }
  const fallbackSt = lastPayload?.status || {};
  return {
    videoStatus: fallbackSt.video_status || 'processing_timeout',
    published: Boolean(lastPayload?.published),
    permalinkUrl: lastPayload?.permalink_url ? String(lastPayload.permalink_url) : ''
  };
}

/**
 * Publishes an explicit Facebook Page Reel via Meta's 3-step video_reels protocol:
 * START -> UPLOAD (binary buffer preferred, HTTPS file_url fallback) -> FINISH -> Status Verification.
 */
export async function publishFacebookReel({ fbPageId, accessToken, videoUrl, file, caption, title = '', placeId = '' }) {
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);

  // 1. START phase
  const startRes = await graphPost(`/${encodeURIComponent(fbPageId)}/video_reels`, {
    upload_phase: 'start',
    access_token: pageToken
  });
  const videoId = String(startRes.video_id || '').trim();
  const uploadUrl = String(startRes.upload_url || '').trim();
  if (!videoId || !uploadUrl) {
    throw new Error(`Facebook Reel START failed: missing video_id or upload_url (${JSON.stringify(startRes)})`);
  }

  // 2. UPLOAD phase (prefer direct binary upload to rupload.facebook.com so remote URL cleanup never races)
  const hasBuffer = Boolean(file?.buffer && file.buffer.length > 0);
  if (!hasBuffer && (!videoUrl || !/^https:\/\//i.test(videoUrl))) {
    throw new Error('Facebook Reel UPLOAD requires either a binary MP4 buffer or a public HTTPS videoUrl.');
  }
  const uploadHeaders = hasBuffer
    ? {
      Authorization: `OAuth ${pageToken}`,
      offset: '0',
      file_size: String(file.buffer.length)
    }
    : {
      Authorization: `OAuth ${pageToken}`,
      file_url: videoUrl
    };
  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: uploadHeaders,
    body: hasBuffer ? file.buffer : undefined,
    signal: AbortSignal.timeout(90000)
  });
  const uploadPayload = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || uploadPayload?.error || uploadPayload?.success === false) {
    throw new Error(`Facebook Reel UPLOAD failed (${uploadRes.status}): ${uploadPayload?.error?.message || uploadPayload?.debug_info?.message || JSON.stringify(uploadPayload)}`);
  }

  // 3. FINISH phase (explicit PUBLISHED Reel state + title + optional place)
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  const cleanPlaceId = String(placeId || '').trim();
  const finishParams = {
    upload_phase: 'finish',
    video_id: videoId,
    video_state: 'PUBLISHED',
    description: caption,
    access_token: pageToken
  };
  if (cleanTitle) finishParams.title = cleanTitle;
  if (cleanPlaceId) finishParams.place = cleanPlaceId;

  let finishRes;
  try {
    finishRes = await graphPost(`/${encodeURIComponent(fbPageId)}/video_reels`, finishParams);
  } catch (err) {
    if (!cleanPlaceId || !isLocationParamError(err)) throw err;
    console.warn(`  FB Reel place (${cleanPlaceId}) rejected on FINISH, retrying without place: ${err.message}`);
    delete finishParams.place;
    finishRes = await graphPost(`/${encodeURIComponent(fbPageId)}/video_reels`, finishParams);
  }
  const postId = String(finishRes.post_id || '').trim();

  // 4. VERIFY processing & published state + permalink
  const verification = await verifyFacebookVideoStatus({ videoId, pageToken, maxWaitMs: 90000 });
  return {
    id: postId || videoId,
    videoId,
    postId: postId || videoId,
    permalinkUrl: verification.permalinkUrl,
    status: verification.videoStatus,
    published: verification.published
  };
}

export async function publishFacebookVideo({ fbPageId, accessToken, videoUrl, file, caption }) {
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);
  if (videoUrl && /^https:\/\//i.test(videoUrl)) {
    const res = await graphPost(`/${encodeURIComponent(fbPageId)}/videos`, {
      file_url: videoUrl,
      description: caption,
      access_token: pageToken
    });
    return { id: res.id };
  }
  const form = new FormData();
  form.append('source', new Blob([file.buffer], { type: 'video/mp4' }), file.fileName || 'clip.mp4');
  form.append('description', caption);
  form.append('access_token', pageToken);
  const res = await graphPost(`/${encodeURIComponent(fbPageId)}/videos`, form, true);
  return { id: res.id };
}

export async function publishInstagramStory({ igUserId, accessToken, imageUrl = '', videoUrl = '' }) {
  const cleanImg = String(imageUrl || '').trim();
  const cleanVid = String(videoUrl || '').trim();
  if (!igUserId || !accessToken) {
    throw new Error('Instagram Story requires igUserId and accessToken.');
  }
  if ((!cleanImg && !cleanVid) || (cleanVid && !/^https:\/\//i.test(cleanVid)) || (!cleanVid && !/^https:\/\//i.test(cleanImg))) {
    throw new Error('Instagram Story requires a public HTTPS imageUrl or videoUrl.');
  }

  const params = {
    media_type: 'STORIES',
    access_token: accessToken
  };
  if (cleanVid) params.video_url = cleanVid;
  else params.image_url = cleanImg;

  const container = await graphPost(`/${encodeURIComponent(igUserId)}/media`, params, false, 0);
  await waitForIgContainer(container.id, accessToken, cleanVid ? 120000 : 60000);
  const published = await graphPost(`/${encodeURIComponent(igUserId)}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken
  }, false, 0);
  return { id: published.id };
}

export async function postInstagramFirstComment({ mediaId, accessToken, message }) {
  const cleanMsg = String(message || '').trim();
  if (!mediaId || !cleanMsg) return null;
  const res = await graphPost(`/${encodeURIComponent(mediaId)}/comments`, {
    message: cleanMsg,
    access_token: accessToken
  }, false, 0);
  return { id: res.id };
}

export async function postFacebookFirstComment({ postId, videoId = '', fbPageId = '', accessToken, message }) {
  const cleanMsg = String(message || '').trim();
  const cleanVideoId = String(videoId || '').trim();
  const cleanPostId = String(postId || '').trim();
  const cleanPageId = String(fbPageId || '').trim();
  if ((!cleanVideoId && !cleanPostId) || !cleanMsg) return null;

  const hasUnderscore = cleanPostId.includes('_');
  const compoundPostId = (cleanPostId && cleanPageId && !cleanPostId.startsWith(`${cleanPageId}_`))
    ? `${cleanPageId}_${cleanPostId}`
    : cleanPostId;
  const orderedPostIds = hasUnderscore
    ? [cleanPostId, compoundPostId]
    : [compoundPostId, cleanPostId];
  const targetCandidates = [...new Set([cleanVideoId, ...orderedPostIds].filter(Boolean))];
  const pageToken = await resolvePageAccessToken(fbPageId, accessToken);

  let lastErr = null;
  for (const targetId of targetCandidates) {
    try {
      const res = await graphPost(`/${encodeURIComponent(targetId)}/comments`, {
        message: cleanMsg,
        access_token: pageToken
      }, false, 0);
      return { id: res.id, targetId };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

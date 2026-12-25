const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const YOUTUBE_RESUMABLE_UPLOAD_BASE = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable';
const YOUTUBE_COMMENTS_URL = 'https://www.googleapis.com/youtube/v3/commentThreads?part=snippet';

export function resolveYoutubeCredentials(env = process.env, channel = null) {
  const prefix = String(channel?.envPrefix || 'TELUGU').trim().toUpperCase();
  const isTeluguDefault = !channel || channel?.id === 'telugu' || channel?.id === 'ts-ap';
  const legacyPrefix = isTeluguDefault ? 'TSAP' : '';
  return {
    clientId: String(env[`YOUTUBE_CLIENT_ID_${prefix}`] || (legacyPrefix ? env[`YOUTUBE_CLIENT_ID_${legacyPrefix}`] : '') || env.YOUTUBE_CLIENT_ID || '').trim(),
    clientSecret: String(env[`YOUTUBE_CLIENT_SECRET_${prefix}`] || (legacyPrefix ? env[`YOUTUBE_CLIENT_SECRET_${legacyPrefix}`] : '') || env.YOUTUBE_CLIENT_SECRET || '').trim(),
    refreshToken: String(env[`YOUTUBE_REFRESH_TOKEN_${prefix}`] || (legacyPrefix ? env[`YOUTUBE_REFRESH_TOKEN_${legacyPrefix}`] : '') || (isTeluguDefault ? env.YOUTUBE_REFRESH_TOKEN : '') || '').trim(),
    privacyStatus: String(env[`YOUTUBE_PRIVACY_STATUS_${prefix}`] || (legacyPrefix ? env[`YOUTUBE_PRIVACY_STATUS_${legacyPrefix}`] : '') || env.YOUTUBE_PRIVACY_STATUS || 'public').trim().toLowerCase() || 'public'
  };
}

export function isYoutubeConfigured(env = process.env, channel = null) {
  const { clientId, clientSecret, refreshToken } = resolveYoutubeCredentials(env, channel);
  return Boolean(clientId && clientSecret && refreshToken);
}

// YouTube rejects titles > 100 chars or containing '<' / '>'
export function buildYoutubeShortTitle(headline = '', channel = null) {
  const clean = String(headline || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const suffix = ' #Shorts';
  const base = clean || (channel?.id === 'india' ? 'India News Update' : 'Telugu News Update');
  if ((base + suffix).length <= 100) {
    return /#shorts\b/i.test(base) ? base : `${base}${suffix}`;
  }
  const maxBase = 100 - suffix.length - 1;
  return `${base.slice(0, maxBase).trimEnd()}…${suffix}`;
}

function buildYoutubeTags(hashtags = []) {
  const seen = new Set();
  const tags = [];
  let totalChars = 0;
  for (const raw of hashtags) {
    const clean = String(raw || '').replace(/^#+/, '').replace(/[<>,"]/g, '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    if (totalChars + clean.length + 2 > 420) break;
    seen.add(key);
    tags.push(clean);
    totalChars += clean.length + 2;
  }
  if (!seen.has('shorts')) tags.push('Shorts');
  return tags;
}

export async function refreshYoutubeAccessToken({ clientId, clientSecret, refreshToken }) {
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Missing YouTube OAuth credentials (YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN).');
  }
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000)
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  if (!res.ok || !json?.access_token) {
    const msg = json?.error_description || json?.error || text.slice(0, 160) || `HTTP ${res.status}`;
    throw new Error(`YouTube OAuth refresh failed: ${msg}`);
  }
  return json.access_token;
}

export async function publishYoutubeShort({
  file,
  title,
  description = '',
  hashtags = [],
  categoryId = '25',
  defaultLanguage = '',
  defaultAudioLanguage = '',
  location = null,
  recordingDate = '',
  privacyStatus,
  clientId,
  clientSecret,
  refreshToken,
  channel = null
}) {
  if (!file?.buffer || !Buffer.isBuffer(file.buffer) || file.buffer.length < 10000) {
    throw new Error('YouTube Short requires a rendered MP4 buffer.');
  }

  const creds = resolveYoutubeCredentials(process.env, channel);
  const cId = clientId || creds.clientId;
  const cSecret = clientSecret || creds.clientSecret;
  const rToken = refreshToken || creds.refreshToken;
  const statusMode = ['public', 'unlisted', 'private'].includes(String(privacyStatus || creds.privacyStatus))
    ? String(privacyStatus || creds.privacyStatus)
    : 'public';

  const accessToken = await refreshYoutubeAccessToken({
    clientId: cId,
    clientSecret: cSecret,
    refreshToken: rToken
  });

  const safeTitle = buildYoutubeShortTitle(title, channel);
  const safeDesc = String(description || '').replace(/[<>]/g, '').trim().slice(0, 4800);
  const tags = buildYoutubeTags(hashtags);

  const lang = String(defaultLanguage || channel?.defaultLanguage || (channel?.id === 'india' ? 'en' : 'te')).trim();
  const audioLang = String(defaultAudioLanguage || channel?.defaultAudioLanguage || (lang === 'en' ? 'en-IN' : lang)).trim();
  const snippet = {
    title: safeTitle,
    description: safeDesc,
    tags,
    categoryId: String(categoryId || '25')
  };
  if (lang) snippet.defaultLanguage = lang;
  if (audioLang) snippet.defaultAudioLanguage = audioLang;

  const recordingDetails = {};
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    recordingDetails.location = { latitude: lat, longitude: lng };
  }
  if (recordingDate) {
    const dt = new Date(recordingDate);
    if (!Number.isNaN(dt.getTime()) && dt.getTime() <= Date.now() + 3600000) {
      recordingDetails.recordingDate = dt.toISOString();
    }
  }
  const hasRecordingDetails = Object.keys(recordingDetails).length > 0;
  const parts = hasRecordingDetails ? 'snippet,status,recordingDetails' : 'snippet,status';
  const payloadBody = {
    snippet,
    status: {
      privacyStatus: statusMode,
      selfDeclaredMadeForKids: false
    }
  };
  if (hasRecordingDetails) payloadBody.recordingDetails = recordingDetails;

  // Step 1: Initiate resumable upload session
  const initRes = await fetch(`${YOUTUBE_RESUMABLE_UPLOAD_BASE}&part=${parts}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(file.buffer.length),
      'X-Upload-Content-Type': 'video/mp4'
    },
    body: JSON.stringify(payloadBody),
    signal: AbortSignal.timeout(20000)
  });

  const initText = await initRes.text();
  let initJson = null;
  try { initJson = JSON.parse(initText); } catch (_) {}
  const uploadUrl = initRes.headers?.get?.('location') || '';
  if (!initRes.ok || !uploadUrl) {
    const errMsg = initJson?.error?.message || initText.slice(0, 180) || `HTTP ${initRes.status}`;
    throw new Error(`YouTube resumable init failed: ${errMsg}`);
  }

  // Step 2: Upload MP4 bytes
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(file.buffer.length)
    },
    body: file.buffer,
    signal: AbortSignal.timeout(90000)
  });
  const putText = await putRes.text();
  let putJson = null;
  try { putJson = JSON.parse(putText); } catch (_) {}
  if (!putRes.ok || !putJson?.id) {
    const errMsg = putJson?.error?.message || putText.slice(0, 180) || `HTTP ${putRes.status}`;
    throw new Error(`YouTube video upload failed: ${errMsg}`);
  }

  return {
    id: putJson.id,
    url: `https://youtube.com/shorts/${putJson.id}`
  };
}

export async function postYoutubeFirstComment({
  videoId,
  message,
  clientId,
  clientSecret,
  refreshToken,
  channel = null
}) {
  const cleanVid = String(videoId || '').trim();
  const cleanMsg = String(message || '').trim();
  if (!cleanVid || !cleanMsg) return null;

  const creds = resolveYoutubeCredentials(process.env, channel);
  const accessToken = await refreshYoutubeAccessToken({
    clientId: clientId || creds.clientId,
    clientSecret: clientSecret || creds.clientSecret,
    refreshToken: refreshToken || creds.refreshToken
  });

  const res = await fetch(YOUTUBE_COMMENTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8'
    },
    body: JSON.stringify({
      snippet: {
        videoId: cleanVid,
        topLevelComment: {
          snippet: { textOriginal: cleanMsg.slice(0, 1000) }
        }
      }
    }),
    signal: AbortSignal.timeout(15000)
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  if (!res.ok || !json?.id) {
    const errMsg = json?.error?.message || text.slice(0, 180) || `HTTP ${res.status}`;
    throw new Error(`YouTube first comment failed: ${errMsg}`);
  }
  return { id: json.id };
}

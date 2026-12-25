import crypto from 'node:crypto';

function signCloudinary(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== '')
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim()
    && process.env.CLOUDINARY_API_KEY?.trim()
    && process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

export function buildCloudinaryStoryImageUrl(rawUrl = '') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i);
  if (!match) return clean;
  const [, prefix, rest] = match;
  if (/w_1080,h_1920/i.test(rest)) return clean;
  return `${prefix}c_fit,w_984,h_1230/c_pad,w_1080,h_1920,b_rgb:171917,f_png/${rest}`;
}

function isTransientUploadFailure(status, data) {
  if (status === 429 || status >= 500) return true;
  const msg = String(data?.error?.message || '').toLowerCase();
  return msg.includes('timeout') || msg.includes('temporarily') || msg.includes('try again');
}

async function fetchCloudinaryUpload(endpointUrl, makeForm, timeoutMs, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        body: makeForm(),
        signal: AbortSignal.timeout(timeoutMs)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.secure_url) return data;
      if (attempt < retries && isTransientUploadFailure(res.status, data)) {
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }
      throw new Error(`Cloudinary upload failed: ${data?.error?.message || `HTTP ${res.status}`}`);
    } catch (err) {
      if (attempt < retries && (err.name === 'TimeoutError' || err.name === 'AbortError' || err.cause?.code)) {
        await new Promise(r => setTimeout(r, 2500));
        continue;
      }
      throw err;
    }
  }
}

export async function uploadTempPngsToCloudinary(files, folderTag = 'enrootone_temp') {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  const results = await Promise.allSettled(files.map(async (file) => {
    const data = await fetchCloudinaryUpload(uploadUrl, () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = signCloudinary({ folder: folderTag, timestamp }, apiSecret);
      const form = new FormData();
      form.append('file', new Blob([file.buffer], { type: 'image/png' }), file.fileName);
      form.append('api_key', apiKey);
      form.append('timestamp', String(timestamp));
      form.append('folder', folderTag);
      form.append('signature', signature);
      return form;
    }, 25000, 1);
    return {
      url: data.secure_url,
      publicId: data.public_id,
      fileName: file.fileName,
      resourceType: 'image'
    };
  }));

  const uploaded = results.filter(r => r.status === 'fulfilled').map(r => r.value);
  const firstFailure = results.find(r => r.status === 'rejected');
  if (firstFailure) {
    if (uploaded.length) await destroyCloudinaryAssets(uploaded).catch(() => 0);
    throw firstFailure.reason;
  }
  return uploaded;
}

export async function uploadTempVideoToCloudinary(file, folderTag = 'enrootone_temp') {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/video/upload`;

  const data = await fetchCloudinaryUpload(uploadUrl, () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinary({ folder: folderTag, timestamp }, apiSecret);
    const form = new FormData();
    form.append('file', new Blob([file.buffer], { type: file.mimeType || 'video/mp4' }), file.fileName || 'clip.mp4');
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folderTag);
    form.append('signature', signature);
    return form;
  }, 120000, 1);
  return [{
    url: data.secure_url,
    publicId: data.public_id,
    fileName: file.fileName || 'clip.mp4',
    resourceType: 'video'
  }];
}

export function extractCloudinaryAssetFromUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  const m = clean.match(/^https?:\/\/res\.cloudinary\.com\/([^/]+)\/(video|image)\/upload\/(.+)$/i);
  if (!m) return null;
  const cloudName = m[1];
  const resourceType = m[2].toLowerCase();
  const segments = m[3].split('/').filter(Boolean);
  while (segments.length > 1) {
    const first = segments[0];
    if (/^v\d+$/i.test(first)) {
      segments.shift();
      break;
    }
    if (first.includes(',') || /^(?:f|q|vc|so|w|h|c|e|l|g)_/i.test(first)) {
      segments.shift();
    } else {
      break;
    }
  }
  const tail = segments.join('/').split('?')[0];
  const publicId = tail.replace(/\.[a-z0-9]+$/i, '');
  if (!publicId) return null;
  return { cloudName, resourceType, publicId };
}

export async function destroySourceCloudinaryVideo(videoUrl) {
  if (!isCloudinaryConfigured()) return false;
  const asset = extractCloudinaryAssetFromUrl(videoUrl);
  const configuredCloud = process.env.CLOUDINARY_CLOUD_NAME.trim();
  if (!asset || asset.cloudName !== configuredCloud) return false;
  const count = await destroyCloudinaryAssets([asset]);
  return count > 0;
}

export async function destroyCloudinaryAssets(uploaded) {
  if (!Array.isArray(uploaded) || !uploaded.length || !isCloudinaryConfigured()) return 0;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();

  const counts = await Promise.all(uploaded.map(async (item) => {
    if (!item?.publicId) return 0;
    const resType = item.resourceType === 'video' ? 'video' : 'image';
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = signCloudinary({ public_id: item.publicId, timestamp }, apiSecret);
      const form = new FormData();
      form.append('public_id', item.publicId);
      form.append('api_key', apiKey);
      form.append('timestamp', String(timestamp));
      form.append('signature', signature);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resType}/destroy`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000)
      });
      return res.ok ? 1 : 0;
    } catch (_) {
      return 0;
    }
  }));
  return counts.reduce((sum, n) => sum + n, 0);
}

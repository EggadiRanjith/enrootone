import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { getImageDimensions } from './collect.mjs';

const execFileAsync = promisify(execFile);

const DEFAULT_FPS = 30;
const VIDEO_INCIDENT_FPS = 24;
const MAX_INCIDENT_CLIP_SEC = 178; // Fits IG Reels (<=15m), FB Video, AND YouTube Shorts (<=3m)
// 93 frames @ 30fps = 3.10s (strictly satisfies Meta IG Reels >= 3.0s minimum without rounding failures)
export const CLIP_DURATION_FRAMES = 93;

async function findFfprobeBinary(repoRoot) {
  const candidates = [
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe'),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-linux-x64-gnu', 'ffprobe'),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-linux-arm64-gnu', 'ffprobe'),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-darwin-arm64', 'ffprobe'),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-darwin-x64', 'ffprobe'),
    'ffprobe'
  ];
  for (const bin of candidates) {
    if (bin === 'ffprobe') return bin;
    try {
      await fs.access(bin);
      return bin;
    } catch (_) {}
  }
  return 'ffprobe';
}

export async function probeVideoMeta(filePath, repoRoot = process.cwd()) {
  const ffprobe = await findFfprobeBinary(repoRoot);
  try {
    const { stdout } = await execFileAsync(ffprobe, [
      '-v', 'error',
      '-show_entries', 'stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation:format=duration',
      '-of', 'json',
      filePath
    ], { timeout: 15000 });
    const parsed = JSON.parse(stdout || '{}');
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const vStream = streams.find(s => s.codec_type === 'video') || {};
    const aStream = streams.find(s => s.codec_type === 'audio');
    const dur = Number.parseFloat(parsed?.format?.duration || '0');
    let width = Number(vStream.width) || 1280;
    let height = Number(vStream.height) || 720;

    // Handle phone portrait videos stored as 1920x1080 with 90/-90 display matrix rotation
    const tagRot = Number(vStream?.tags?.rotate || 0);
    const sideRot = Number(
      (Array.isArray(vStream?.side_data_list)
        ? vStream.side_data_list.find(d => d?.rotation !== undefined)?.rotation
        : 0) || 0
    );
    const rot = Math.abs(Math.round(sideRot || tagRot)) % 360;
    if (rot === 90 || rot === 270) {
      [width, height] = [height, width];
    }

    return {
      width,
      height,
      durationSeconds: Number.isFinite(dur) && dur > 0 ? dur : 10,
      hasAudio: Boolean(aStream)
    };
  } catch (_) {
    return { width: 1280, height: 720, durationSeconds: 10, hasAudio: true };
  }
}

async function serveLocalVideoFile(filePath) {
  const stat = await fs.stat(filePath);
  const total = stat.size;

  const server = http.createServer((req, res) => {
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      const start = m ? Number(m[1]) : 0;
      const end = (m && m[2]) ? Math.min(total - 1, Number(m[2])) : total - 1;
      const chunkSize = Math.max(0, end - start + 1);
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'video/mp4'
      });
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': total,
      'Content-Type': 'video/mp4'
    });
    createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  return {
    url: `http://127.0.0.1:${addr.port}/incident.mp4`,
    close: () => new Promise(res => server.close(() => res()))
  };
}

function loadTemplatesFromRegistry(repoRoot) {
  return fs.readFile(path.join(repoRoot, 'src/engine/registry.js'), 'utf8').then(code => {
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);
    return ctx.window.PRESSROOM_TEMPLATES || [];
  });
}

function findLocalChromeExecutable() {
  const envPath = process.env.PLAYWRIGHT_EXECUTABLE_PATH?.trim();
  if (envPath) return envPath;
  if (process.platform === 'win32') {
    return 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  }
  return null;
}

export async function createVideoRenderer(repoRoot) {
  const templates = await loadTemplatesFromRegistry(repoRoot);
  const entryPoint = path.join(repoRoot, 'src/video/index.jsx');
  const bundleTmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'enrootone-remotion-bundle-'));
  const serveUrl = await bundle({
    entryPoint,
    outDir: bundleTmpDir
  });

  const candidateExec = findLocalChromeExecutable();
  let browserExecutable = null;
  if (candidateExec) {
    try {
      await fs.access(candidateExec);
      browserExecutable = candidateExec;
    } catch (_) {}
  }

  async function renderVideoOne({
    presetId,
    cardData,
    outDir,
    durationFrames = CLIP_DURATION_FRAMES,
    incidentVideoPath = ''
  }) {
    await fs.mkdir(outDir, { recursive: true });
    const tpl = templates.find(t => t.id === presetId) || templates[0] || {};
    const fullBody = (cardData.slides || [])
      .map(s => String(s?.body || '').trim())
      .filter(Boolean)
      .join('\n\n');

    const rawImg = String(cardData.imageUrl || '').trim();
    let imageWidth = 0;
    let imageHeight = 0;
    const dataMatch = rawImg.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i);
    if (dataMatch) {
      const dims = getImageDimensions(Buffer.from(dataMatch[1], 'base64'));
      if (dims?.width && dims?.height) {
        imageWidth = dims.width;
        imageHeight = dims.height;
      }
    }

    let videoServer = null;
    let incidentVideoUrl = '';
    let videoWidth = 0;
    let videoHeight = 0;
    let hasIncidentAudio = true;
    let targetFps = DEFAULT_FPS;
    let targetFrames = durationFrames;

    if (incidentVideoPath) {
      const meta = await probeVideoMeta(incidentVideoPath, repoRoot);
      videoWidth = meta.width;
      videoHeight = meta.height;
      hasIncidentAudio = meta.hasAudio;
      const clippedSec = Math.min(MAX_INCIDENT_CLIP_SEC, Math.max(3.1, meta.durationSeconds));
      targetFps = VIDEO_INCIDENT_FPS;
      targetFrames = Math.max(Math.round(3.1 * targetFps), Math.round(clippedSec * targetFps));
      videoServer = await serveLocalVideoFile(incidentVideoPath);
      incidentVideoUrl = videoServer.url;
    }

    try {
      const inputProps = {
        brandSuffix: cardData.brandSuffix || 'telugu.news',
        kicker: cardData.kicker || 'TELANGANA',
        headline: cardData.headline || '',
        summary: cardData.summary || '',
        fullBody,
        source: cardData.source || 'EnrootOne Desk',
        imageUrl: incidentVideoUrl ? '' : rawImg,
        imageWidth,
        imageHeight,
        incidentVideoUrl,
        videoWidth,
        videoHeight,
        hasIncidentAudio,
        style: tpl.style || {},
        photoPalette: tpl.photoPalette || []
      };

      const composition = await selectComposition({
        serveUrl,
        id: 'EnrootNewsClip',
        inputProps,
        ...(browserExecutable ? { browserExecutable } : {})
      });

      const compositionWithFrames = {
        ...composition,
        fps: targetFps,
        durationInFrames: targetFrames
      };

      const fileName = 'clip.mp4';
      const filePath = path.join(outDir, fileName);

      await renderMedia({
        composition: compositionWithFrames,
        serveUrl,
        codec: 'h264',
        audioCodec: 'aac',
        pixelFormat: 'yuv420p',
        enforceAudioTrack: true,
        muted: false,
        crf: 22,
        outputLocation: filePath,
        inputProps,
        ...(browserExecutable ? { browserExecutable } : {})
      });

      const buffer = await fs.readFile(filePath);
      return [{
        fileName,
        filePath,
        buffer,
        durationSeconds: Number((targetFrames / targetFps).toFixed(2)),
        mimeType: 'video/mp4'
      }];
    } finally {
      if (videoServer) await videoServer.close();
    }
  }

  async function close() {
    await fs.rm(bundleTmpDir, { recursive: true, force: true }).catch(() => {});
  }

  return { renderVideoOne, close };
}

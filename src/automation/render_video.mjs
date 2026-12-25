import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { getImageDimensions } from './sheet_collector.mjs';

const execFileAsync = promisify(execFile);

const DEFAULT_FPS = 30;
const VIDEO_INCIDENT_FPS = 24;
const MAX_INCIDENT_CLIP_SEC = Math.max(15, Number(process.env.MAX_REEL_SECONDS) || 58); // Optimal IG/FB Reels & YT Shorts completion cap
// 93 frames @ 30fps = 3.10s (strictly satisfies Meta IG Reels >= 3.0s minimum without rounding failures)
export const CLIP_DURATION_FRAMES = 93;

/**
 * Computes damped center-biased horizontal focus keyframes from sampled 160x90 RGB frames.
 * Anchors tightly to center (0.50) and drifts smoothly toward strong off-center subject/motion.
 */
export function computeCenterFocusKeyframesFromRgb({
  rawRgb,
  frameW = 160,
  frameH = 90,
  sampleFps = 1
}) {
  const frameBytes = frameW * frameH * 3;
  const frameCount = Math.floor((rawRgb?.length || 0) / frameBytes);
  if (frameCount < 1) return [{ tSec: 0, xFrac: 0.50 }];

  const yStart = Math.max(0, Math.floor(frameH * 0.16));
  const yEnd = Math.min(frameH, Math.floor(frameH * 0.78));
  const rawTargets = [];

  for (let f = 0; f < frameCount; f++) {
    const base = f * frameBytes;
    const prevBase = (f - 1) * frameBytes;
    let sumWeightedX = 0;
    let sumWeights = 0;

    for (let x = 1; x < frameW - 1; x++) {
      const xNorm = x / (frameW - 1);
      // Strong center preference keeps balanced wide scenes dead center
      const centerPrior = 1.0 - 0.55 * Math.pow(xNorm - 0.50, 2);
      let colEnergy = 0;
      for (let y = yStart; y < yEnd; y++) {
        const idx = base + (y * frameW + x) * 3;
        const leftIdx = base + (y * frameW + (x - 1)) * 3;
        const lum = 0.299 * rawRgb[idx] + 0.587 * rawRgb[idx + 1] + 0.114 * rawRgb[idx + 2];
        const lumL = 0.299 * rawRgb[leftIdx] + 0.587 * rawRgb[leftIdx + 1] + 0.114 * rawRgb[leftIdx + 2];
        const edge = Math.abs(lum - lumL);
        let motion = 0;
        if (f > 0) {
          const pIdx = prevBase + (y * frameW + x) * 3;
          const pLum = 0.299 * rawRgb[pIdx] + 0.587 * rawRgb[pIdx + 1] + 0.114 * rawRgb[pIdx + 2];
          motion = Math.abs(lum - pLum) * 1.8;
        }
        colEnergy += edge + motion;
      }
      const w = colEnergy * centerPrior;
      sumWeightedX += xNorm * w;
      sumWeights += w;
    }

    const centroid = sumWeights > 0 ? sumWeightedX / sumWeights : 0.50;
    // Center-anchored pull: 50% detected centroid + 50% dead center, clamped [0.34, 0.66]
    const damped = Math.max(0.34, Math.min(0.66, 0.50 * centroid + 0.50 * 0.50));
    rawTargets.push({ tSec: Number((f / sampleFps).toFixed(2)), xFrac: damped });
  }

  const smoothed = [];
  let acc = rawTargets[0].xFrac;
  for (let i = 0; i < rawTargets.length; i++) {
    acc = i === 0 ? rawTargets[i].xFrac : (0.68 * acc + 0.32 * rawTargets[i].xFrac);
    smoothed.push({ tSec: rawTargets[i].tSec, xFrac: Number(acc.toFixed(4)) });
  }
  return smoothed;
}

async function analyzeVideoCenterFocus(filePath, { width = 1280, height = 720, repoRoot = process.cwd() } = {}) {
  const aspect = (Number(width) || 1280) / Math.max(1, Number(height) || 720);
  if (aspect <= 1.05) return [{ tSec: 0, xFrac: 0.50 }];
  try {
    const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
    const { stdout } = await execFileAsync(ffmpeg, [
      '-v', 'error',
      '-i', filePath,
      '-vf', 'fps=1,scale=160:90',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-'
    ], { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, timeout: 12000 });
    if (Buffer.isBuffer(stdout) && stdout.length >= 160 * 90 * 3) {
      return computeCenterFocusKeyframesFromRgb({ rawRgb: stdout, frameW: 160, frameH: 90, sampleFps: 1 });
    }
  } catch (_) {}
  return [{ tSec: 0, xFrac: 0.50 }];
}

/**
 * Picks a safe leading skip offset [0..5s] to trim silent/static CCTV lead-ins without
 * ever cutting active speech at t=0 or trimming clips under 10s.
 */
export function computeSmartHookStartSec({
  rawRgb = null,
  frameW = 160,
  frameH = 90,
  sampleFps = 1,
  durationSeconds = 10,
  hasAudio = true,
  leadingSilenceSec = 0
} = {}) {
  const dur = Number(durationSeconds) || 0;
  if (dur < 10.0) return 0;

  if (hasAudio) {
    const silent = Number(leadingSilenceSec) || 0;
    if (silent < 1.5) return 0;
    const trim = Math.min(5, Number((silent - 0.3).toFixed(2)));
    return (dur - trim >= 8.0 && trim >= 0.8) ? trim : 0;
  }

  const frameBytes = frameW * frameH * 3;
  const frameCount = Math.floor((rawRgb?.length || 0) / frameBytes);
  if (frameCount < 3) return 0;

  const yStart = Math.max(0, Math.floor(frameH * 0.15));
  const yEnd = Math.min(frameH, Math.floor(frameH * 0.80));
  const motionScores = [0];
  for (let f = 1; f < frameCount; f++) {
    const base = f * frameBytes;
    const prevBase = (f - 1) * frameBytes;
    let diffSum = 0;
    for (let y = yStart; y < yEnd; y += 2) {
      for (let x = 0; x < frameW; x += 2) {
        const idx = base + (y * frameW + x) * 3;
        const pIdx = prevBase + (y * frameW + x) * 3;
        const lum = 0.299 * rawRgb[idx] + 0.587 * rawRgb[idx + 1] + 0.114 * rawRgb[idx + 2];
        const pLum = 0.299 * rawRgb[pIdx] + 0.587 * rawRgb[pIdx + 1] + 0.114 * rawRgb[pIdx + 2];
        diffSum += Math.abs(lum - pLum);
      }
    }
    motionScores.push(diffSum);
  }

  const peakWindow = motionScores.slice(1, Math.min(motionScores.length, Math.round(8 * sampleFps) + 1));
  const peakMotion = peakWindow.length ? Math.max(...peakWindow) : 0;
  if (peakMotion <= 150) return 0;

  const maxSkipIdx = Math.min(motionScores.length - 2, Math.floor(5 * sampleFps));
  let firstActiveIdx = 0;
  for (let i = 1; i <= maxSkipIdx; i++) {
    if (motionScores[i] >= peakMotion * 0.38) {
      firstActiveIdx = i;
      break;
    }
  }
  if (firstActiveIdx <= 1) return 0;
  const staticLead = motionScores.slice(1, firstActiveIdx).every(m => m < peakMotion * 0.22);
  if (!staticLead) return 0;

  const candidateSec = Number(((firstActiveIdx - 0.5) / sampleFps).toFixed(2));
  return (candidateSec >= 0.8 && candidateSec <= 5.0 && dur - candidateSec >= 8.0) ? candidateSec : 0;
}

async function detectLeadingSilenceSeconds(filePath, repoRoot) {
  try {
    const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
    const { stderr } = await execFileAsync(ffmpeg, [
      '-ss', '0',
      '-t', '7',
      '-i', filePath,
      '-af', 'silencedetect=noise=-30dB:d=1.2',
      '-f', 'null',
      '-'
    ], { timeout: 12000 });
    const startMatch = String(stderr || '').match(/silence_start:\s*([0-9.]+)/);
    const endMatch = String(stderr || '').match(/silence_end:\s*([0-9.]+)/);
    if (startMatch && endMatch && Number(startMatch[1]) <= 0.35) {
      return Number(endMatch[1]) || 0;
    }
  } catch (_) {}
  return 0;
}

async function detectSmartClipStartSec(rawPath, { durationSeconds = 10, hasAudio = true, repoRoot = process.cwd() } = {}) {
  if (process.env.DISABLE_SMART_HOOK_TRIM === 'true' || durationSeconds < 10.0) {
    return 0;
  }
  if (hasAudio) {
    const leadingSilenceSec = await detectLeadingSilenceSeconds(rawPath, repoRoot);
    return computeSmartHookStartSec({ durationSeconds, hasAudio: true, leadingSilenceSec });
  }
  try {
    const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
    const { stdout } = await execFileAsync(ffmpeg, [
      '-v', 'error',
      '-ss', '0',
      '-t', '8',
      '-i', rawPath,
      '-vf', 'fps=1,scale=160:90',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-'
    ], { encoding: 'buffer', maxBuffer: 8 * 1024 * 1024, timeout: 10000 });
    if (Buffer.isBuffer(stdout) && stdout.length >= 160 * 90 * 3) {
      return computeSmartHookStartSec({ rawRgb: stdout, frameW: 160, frameH: 90, sampleFps: 1, durationSeconds, hasAudio: false });
    }
  } catch (_) {}
  return 0;
}

async function findCompositorBinary(repoRoot, exeName) {
  const isWin = process.platform === 'win32';
  const binFile = isWin ? `${exeName}.exe` : exeName;
  const candidates = [
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', binFile),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-linux-x64-gnu', binFile),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-linux-arm64-gnu', binFile),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-darwin-arm64', binFile),
    path.join(repoRoot, 'node_modules', '@remotion', 'compositor-darwin-x64', binFile),
    exeName
  ];
  for (const bin of candidates) {
    if (bin === exeName) return bin;
    try {
      await fs.access(bin);
      return bin;
    } catch (_) {}
  }
  return exeName;
}

async function encodeStillImageToLoopMp4({ stillPngPath, outMp4Path, durationSeconds, fps, repoRoot }) {
  const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
  await execFileAsync(ffmpeg, [
    '-y',
    '-loop', '1',
    '-framerate', String(fps),
    '-i', stillPngPath,
    '-f', 'lavfi',
    '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-t', durationSeconds.toFixed(2),
    '-r', String(fps),
    '-c:v', 'libx264',
    '-tune', 'stillimage',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-g', String(fps),
    '-keyint_min', String(fps),
    '-sc_threshold', '0',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-shortest',
    '-movflags', '+faststart',
    outMp4Path
  ], { timeout: 45000 });
}

async function normalizeIncidentVideoToCfr(rawPath, outDir, repoRoot, { startSec = 0, maxClipSec = MAX_INCIDENT_CLIP_SEC, hasAudio = true } = {}) {
  const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
  const cfrPath = path.join(outDir, 'incident_cfr.mp4');
  const seekArgs = startSec >= 0.5 ? ['-ss', startSec.toFixed(2)] : [];
  const videoBaseArgs = [
    '-y',
    ...seekArgs,
    '-i', rawPath,
    '-t', String(maxClipSec),
    '-r', String(VIDEO_INCIDENT_FPS),
    '-fps_mode', 'cfr',
    '-g', '12',
    '-keyint_min', '12',
    '-sc_threshold', '0',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p'
  ];

  const audioProfiles = hasAudio
    ? [
      ['-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-ar', '44100', '-ac', '2'],
      ['-c:a', 'aac', '-ar', '44100', '-ac', '2'],
      ['-an']
    ]
    : [['-an']];

  for (const audioArgs of audioProfiles) {
    try {
      await execFileAsync(ffmpeg, [
        ...videoBaseArgs,
        ...audioArgs,
        '-movflags', '+faststart',
        cfrPath
      ], { timeout: 60000 });
      return cfrPath;
    } catch (_) {}
  }
  return rawPath;
}

export async function probeVideoMeta(filePath, repoRoot = process.cwd()) {
  const ffprobe = await findCompositorBinary(repoRoot, 'ffprobe');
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

function loadEditorialPresets(repoRoot) {
  return fs.readFile(path.join(repoRoot, 'src/engine/theme_preset.js'), 'utf8').then(code => {
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);
    return ctx.window.ENROOTONE_TEMPLATES || [];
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
  const templates = await loadEditorialPresets(repoRoot);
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
    incidentVideoPath = '',
    maxClipSeconds = MAX_INCIDENT_CLIP_SEC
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

    let normalizedCfrPath = '';
    let focusKeyframes = null;
    let hookTrimSec = 0;
    const capSec = Math.max(15, Math.min(MAX_INCIDENT_CLIP_SEC, Number(maxClipSeconds) || MAX_INCIDENT_CLIP_SEC));
    if (incidentVideoPath) {
      const rawMeta = await probeVideoMeta(incidentVideoPath, repoRoot);
      hookTrimSec = await detectSmartClipStartSec(incidentVideoPath, {
        durationSeconds: rawMeta.durationSeconds,
        hasAudio: rawMeta.hasAudio,
        repoRoot
      });
      normalizedCfrPath = await normalizeIncidentVideoToCfr(incidentVideoPath, outDir, repoRoot, {
        startSec: hookTrimSec,
        maxClipSec: capSec,
        hasAudio: rawMeta.hasAudio
      });
      const meta = await probeVideoMeta(normalizedCfrPath, repoRoot);
      videoWidth = meta.width;
      videoHeight = meta.height;
      hasIncidentAudio = meta.hasAudio;
      focusKeyframes = await analyzeVideoCenterFocus(normalizedCfrPath, {
        width: videoWidth,
        height: videoHeight,
        repoRoot
      });
      const safeDur = Math.max(3.1, (meta.durationSeconds || 10) - 0.08);
      const clippedSec = Math.min(capSec, safeDur);
      targetFps = VIDEO_INCIDENT_FPS;
      targetFrames = Math.max(Math.round(3.1 * targetFps), Math.floor(clippedSec * targetFps) - 1);
      videoServer = await serveLocalVideoFile(normalizedCfrPath);
      incidentVideoUrl = videoServer.url;
    }

    try {
      const inputProps = {
        storyId: cardData.storyId || '',
        category: cardData.category || '',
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
        focusKeyframes,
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

      // For static 3.1s news cards (no incident video), render Frame 0 once and loop bit-for-bit via ffmpeg -tune stillimage
      // so there is zero font/subpixel flicker across frames or across Instagram/Facebook loop boundaries.
      let encodedFromStill = false;
      if (!incidentVideoUrl) {
        const stillPath = path.join(outDir, 'still-frame0.png');
        try {
          await renderStill({
            composition: compositionWithFrames,
            serveUrl,
            output: stillPath,
            inputProps,
            frame: 0,
            ...(browserExecutable ? { browserExecutable } : {})
          });
          await encodeStillImageToLoopMp4({
            stillPngPath: stillPath,
            outMp4Path: filePath,
            durationSeconds: targetFrames / targetFps,
            fps: targetFps,
            repoRoot
          });
          encodedFromStill = true;
        } catch (_) {
          encodedFromStill = false;
        } finally {
          await fs.rm(stillPath, { force: true }).catch(() => {});
        }
      }

      if (!encodedFromStill) {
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
      }

      const buffer = await fs.readFile(filePath);
      return [{
        fileName,
        filePath,
        buffer,
        durationSeconds: Number((targetFrames / targetFps).toFixed(2)),
        hookTrimSec,
        mimeType: 'video/mp4'
      }];
    } finally {
      if (videoServer) await videoServer.close();
      if (normalizedCfrPath && normalizedCfrPath !== incidentVideoPath) {
        await fs.rm(normalizedCfrPath, { force: true }).catch(() => {});
      }
    }
  }

  async function close() {
    await fs.rm(bundleTmpDir, { recursive: true, force: true }).catch(() => {});
  }

  return { renderVideoOne, close };
}

/**
 * Extracts a crisp JPEG poster frame from an MP4 clip for permanent website article thumbnails.
 */
export async function extractVideoPosterJpeg({
  videoPath,
  outPath,
  repoRoot = process.cwd(),
  durationSeconds = 6
} = {}) {
  if (!videoPath || !outPath) return false;
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  const ffmpeg = await findCompositorBinary(repoRoot, 'ffmpeg');
  const primarySeek = Math.min(1.6, Math.max(0.25, (Number(durationSeconds) || 6) * 0.2));
  for (const seekSec of [primarySeek, 0.05]) {
    try {
      await execFileAsync(ffmpeg, [
        '-v', 'error',
        '-y',
        '-ss', seekSec.toFixed(2),
        '-i', videoPath,
        '-vframes', '1',
        '-vf', "scale='min(1080,iw)':-2",
        '-q:v', '3',
        outPath
      ], { timeout: 15000 });
      const stat = await fs.stat(outPath).catch(() => null);
      if (stat && stat.size >= 4096) return true;
    } catch (_) {}
  }
  await fs.rm(outPath, { force: true }).catch(() => {});
  return false;
}

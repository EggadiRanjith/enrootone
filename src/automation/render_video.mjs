import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { getImageDimensions } from './collect.mjs';

const DEFAULT_FPS = 30;
// 93 frames @ 30fps = 3.10s (strictly satisfies Meta IG Reels >= 3.0s minimum without rounding failures)
export const CLIP_DURATION_FRAMES = 93;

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

  async function renderVideoOne({ presetId, cardData, outDir, durationFrames = CLIP_DURATION_FRAMES }) {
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

    const inputProps = {
      brandSuffix: cardData.brandSuffix || 'telugu.news',
      kicker: cardData.kicker || 'TELANGANA',
      headline: cardData.headline || '',
      summary: cardData.summary || '',
      fullBody,
      source: cardData.source || 'EnrootOne Desk',
      imageUrl: rawImg,
      imageWidth,
      imageHeight,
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
      fps: DEFAULT_FPS,
      durationInFrames: durationFrames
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
      outputLocation: filePath,
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {})
    });

    const buffer = await fs.readFile(filePath);
    return [{
      fileName,
      filePath,
      buffer,
      durationSeconds: Number((durationFrames / DEFAULT_FPS).toFixed(2)),
      mimeType: 'video/mp4'
    }];
  }

  async function close() {
    await fs.rm(bundleTmpDir, { recursive: true, force: true }).catch(() => {});
  }

  return { renderVideoOne, close };
}

import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function startStaticServer(repoRoot) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (reqPath === '/favicon.ico') {
          res.writeHead(204);
          res.end();
          return;
        }
        if (reqPath === '/__render_harness.html') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700&family=Noto+Sans+Telugu:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">
</head>
<body>
  <canvas id="c" width="1080" height="1920"></canvas>
  <script src="/src/engine/registry.js"></script>
  <script src="/src/engine/renderer.js"></script>
</body>
</html>`);
          return;
        }
        const safeRel = path.normalize(reqPath).replace(/^(\.\.[\/\\])+/, '').replace(/^[\/\\]+/, '');
        const fullPath = path.resolve(repoRoot, safeRel);
        if (!fullPath.startsWith(path.resolve(repoRoot))) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const buf = await fs.readFile(fullPath);
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(buf);
      } catch (_) {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchBrowser() {
  const { chromium } = await import('playwright');
  const customExec = process.env.PLAYWRIGHT_EXECUTABLE_PATH?.trim();
  const launchOpts = { headless: true };
  if (customExec) launchOpts.executablePath = customExec;

  try {
    return await chromium.launch(launchOpts);
  } catch (err) {
    // Windows local convenience fallback if downloaded Chromium isn't present
    for (const candidate of [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    ]) {
      try {
        await fs.access(candidate);
        return await chromium.launch({ headless: true, executablePath: candidate });
      } catch (_) {}
    }
    throw err;
  }
}

export async function createBatchRenderer(repoRoot) {
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(`http://127.0.0.1:${port}/__render_harness.html`, { waitUntil: 'networkidle', timeout: 25000 });
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('700 48px "Newsreader"'),
        document.fonts.load('700 48px "Plus Jakarta Sans"'),
        document.fonts.load('600 48px "Noto Sans Telugu"')
      ]);
    }
  });

  async function inspectImageSuitability(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') {
      return { suitable: false, reason: 'Empty image URL' };
    }
    return page.evaluate(async url => {
      const img = await new Promise(resolve => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => resolve(null);
        i.src = url;
      });
      if (!img || !img.naturalWidth || !img.naturalHeight) {
        return { suitable: false, reason: 'Failed to decode image' };
      }
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const ratio = w / h;
      if (w < 400 || h < 220) {
        return { suitable: false, reason: `Low resolution (${w}x${h})` };
      }
      if (ratio > 2.5 || ratio < 0.48) {
        return { suitable: false, reason: `Extreme banner/strip aspect (${ratio.toFixed(2)})` };
      }

      const sampleW = 64;
      const sampleH = 64;
      const probe = document.createElement('canvas');
      probe.width = sampleW;
      probe.height = sampleH;
      const pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0, sampleW, sampleH);
      const { data } = pctx.getImageData(0, 0, sampleW, sampleH);

      let whitePixels = 0;
      let edgeTotal = 0;
      let edgeFlatLight = 0;
      let lumSum = 0;
      let lumSqSum = 0;
      const total = sampleW * sampleH;

      for (let y = 0; y < sampleH; y++) {
        for (let x = 0; x < sampleW; x++) {
          const idx = (y * sampleW + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          lumSum += lum;
          lumSqSum += lum * lum;
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const isNearWhite = r >= 232 && g >= 232 && b >= 232 && (maxC - minC) < 20;
          if (isNearWhite) whitePixels += 1;

          if (x < 3 || x >= sampleW - 3 || y < 3 || y >= sampleH - 3) {
            edgeTotal += 1;
            if (isNearWhite) edgeFlatLight += 1;
          }
        }
      }

      const whiteRatio = whitePixels / total;
      const edgeWhiteRatio = edgeFlatLight / Math.max(1, edgeTotal);
      const meanLum = lumSum / total;
      const stdLum = Math.sqrt(Math.max(0, (lumSqSum / total) - meanLum * meanLum));

      if (whiteRatio >= 0.46) {
        return { suitable: false, reason: `White-background document/poster graphic (${Math.round(whiteRatio * 100)}% white)` };
      }
      if (edgeWhiteRatio >= 0.72 && whiteRatio >= 0.28) {
        return { suitable: false, reason: `Framed text/PDF card with white borders (${Math.round(edgeWhiteRatio * 100)}% white edge)` };
      }
      if (stdLum < 16) {
        return { suitable: false, reason: `Flat placeholder/solid graphic (contrast ${stdLum.toFixed(1)})` };
      }

      return { suitable: true, width: w, height: h, whiteRatio: Number(whiteRatio.toFixed(2)) };
    }, dataUrl);
  }

  async function renderOne({ presetId, cardData, outDir }) {
    await fs.mkdir(outDir, { recursive: true });
    const dataUrls = await page.evaluate(async ({ targetId, rawData }) => {
      const ENGINE = window.PRESSROOM_ENGINE;
      const TEMPLATES = window.PRESSROOM_TEMPLATES || [];
      const tpl = TEMPLATES.find(t => t.id === targetId) || TEMPLATES[0];
      const normalized = ENGINE.normalizeData(rawData);
      const total = 1 + normalized.slides.length;
      const canvas = document.getElementById('c');
      const fontCtx = canvas.getContext('2d');

      const allText = `${normalized.headline} ${normalized.summary} ${normalized.slides.map(s => s.body).join(' ')}`;
      if (/[\u0C00-\u0C7F]/.test(allText)) {
        const hasWebFont = Boolean(document.fonts?.check?.('600 48px "Noto Sans Telugu"'));
        fontCtx.font = '600 48px "Noto Sans Telugu", "Nirmala UI", "Gautami", "Noto Sans", sans-serif';
        const teluguW = fontCtx.measureText('తెలుగు').width;
        const missingW = fontCtx.measureText('\uFFFF\uFFFF\uFFFF\uFFFF\uFFFF\uFFFF').width;
        if (!hasWebFont && Math.abs(teluguW - missingW) < 1) {
          throw new Error('Telugu font missing in headless Chromium (install fonts-noto-core or check Google Fonts)');
        }
      }
      const out = [];

      for (let i = 0; i < total; i++) {
        const slideObj = i === 0 ? null : normalized.slides[i - 1];
        const { corsBlocked } = await ENGINE.renderToCanvas(canvas, tpl, normalized, i, total, slideObj);
        if (corsBlocked) {
          throw new Error(`Slide ${i + 1} tainted by CORS image`);
        }
        out.push(canvas.toDataURL('image/png'));
      }
      return out;
    }, { targetId: presetId, rawData: cardData });

    const files = [];
    for (let i = 0; i < dataUrls.length; i++) {
      const b64 = dataUrls[i].replace(/^data:image\/png;base64,/, '');
      const fileName = `slide-${String(i + 1).padStart(2, '0')}.png`;
      const filePath = path.join(outDir, fileName);
      const buffer = Buffer.from(b64, 'base64');
      await fs.writeFile(filePath, buffer);
      files.push({ fileName, filePath, buffer });
    }
    return files;
  }

  async function close() {
    await browser.close().catch(() => {});
    await new Promise(resolve => server.close(resolve));
  }

  return { renderOne, inspectImageSuitability, close };
}

export async function renderCarouselToPngs({ repoRoot, presetId, cardData, outDir }) {
  const renderer = await createBatchRenderer(repoRoot);
  try {
    return await renderer.renderOne({ presetId, cardData, outDir });
  } finally {
    await renderer.close();
  }
}

export async function removeDirSafe(dirPath) {
  try {
    await fs.rm(dirPath, { recursive: true, force: true });
  } catch (_) {}
}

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
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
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
  <link rel="stylesheet" href="/public/fonts/english/fonts.css">
  <style>
    @font-face {
      font-family: 'Perandory';
      src: url('/public/fonts/Perandory-Condensed.ttf') format('truetype');
      font-weight: 400 900;
      font-style: normal;
      font-display: block;
    }
    @font-face {
      font-family: 'Playfair Display';
      src: url('/public/fonts/PlayfairDisplay-VariableFont_wght.ttf') format('truetype');
      font-weight: 400 900;
      font-style: normal;
      font-display: block;
    }
    @font-face {
      font-family: 'Noto Sans Telugu';
      src: url('/public/fonts/NotoSansTelugu-VariableFont_wdth,wght.ttf') format('truetype');
      font-weight: 100 900;
      font-style: normal;
      font-display: block;
    }
    @font-face {
      font-family: 'Anek Telugu';
      src: url('/public/fonts/AnekTelugu-VariableFont_wdth,wght.ttf') format('truetype');
      font-weight: 100 800;
      font-style: normal;
      font-display: block;
    }
  </style>
</head>
<body>
  <canvas id="c" width="1080" height="1350"></canvas>
  <script src="/src/engine/design_tokens.js"></script>
  <script src="/src/engine/theme_preset.js"></script>
  <script src="/src/engine/carousel_canvas.js"></script>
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

export function evaluateEnglishFontProbe(probe = {}) {
  if (!probe || typeof probe !== 'object') {
    throw new Error('Gatekeeper BLOCKED: English font probe returned empty result.');
  }
  const required = [
    ['perandory', 'Perandory'],
    ['playfair', 'Playfair Display'],
    ['inter800', 'Inter 800'],
    ['inter500', 'Inter 500'],
    ['newsreader', 'Newsreader'],
    ['bodoni', 'Bodoni Moda']
  ];
  for (const [key, label] of required) {
    if (probe[key] === false) {
      throw new Error(`Gatekeeper BLOCKED: Local webfont "${label}" failed to load.`);
    }
  }
  return true;
}

export function evaluateTeluguFontProbe(probe = {}) {
  const weights = ['800', '500', '400'];
  if (!probe || typeof probe !== 'object') {
    throw new Error('Gatekeeper BLOCKED: Telugu font probe returned empty result.');
  }
  for (const w of weights) {
    if (probe.fontChecks?.[w] === false) {
      throw new Error(`Gatekeeper BLOCKED: "Noto Sans Telugu" weight ${w} failed unicode-range check for Telugu glyphs.`);
    }
  }
  const { ta, ka, ma, notdef } = probe.signatures || {};
  if (!ta || !ka || !ma || ta.inkPixels < 20 || ka.inkPixels < 20 || ma.inkPixels < 20) {
    throw new Error('Gatekeeper BLOCKED: Telugu font rendered blank glyphs (0 ink pixels).');
  }
  if (
    (notdef && (ta.hash === notdef.hash || ka.hash === notdef.hash || ma.hash === notdef.hash))
    || (ta.hash === ka.hash && ka.hash === ma.hash)
  ) {
    throw new Error('Gatekeeper BLOCKED: Telugu glyphs rendered as missing-glyph tofu boxes (□).');
  }
  return true;
}

export async function createBatchRenderer(repoRoot) {
  const { server, port } = await startStaticServer(repoRoot);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.goto(`http://127.0.0.1:${port}/__render_harness.html`, { waitUntil: 'networkidle', timeout: 25000 });
  await page.evaluate(async () => {
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('400 180px "Perandory"', 'BREAKING ALERT'),
        document.fonts.load('900 120px "Bodoni Moda"', 'BREAKING ALERT'),
        document.fonts.load('400 120px "Bebas Neue"', 'BREAKING ALERT'),
        document.fonts.load('700 120px "Playfair Display"', 'POLICY EXCLUSIVE'),
        document.fonts.load('700 56px "Playfair Display"', 'India News Update'),
        document.fonts.load('700 48px "Oswald"', '0123456789'),
        document.fonts.load('800 72px "Noto Sans Telugu"', 'తెలుగు అఆఇఈ కఖగఘ ప్రజా 0123'),
        document.fonts.load('500 36px "Noto Sans Telugu"', 'తెలుగు అఆఇఈ కఖగఘ ప్రజా 0123'),
        document.fonts.load('400 24px "Noto Sans Telugu"', 'తెలుగు అఆఇఈ కఖగఘ ప్రజా 0123'),
        document.fonts.load('700 48px "Anek Telugu"', 'తెలుగు అఆఇఈ కఖగఘ ప్రజా 0123'),
        document.fonts.load('800 72px "Inter"', 'BREAKING NEWS 0123'),
        document.fonts.load('500 36px "Inter"', 'Daily briefing update'),
        document.fonts.load('400 24px "Inter"', 'Credits Source'),
        document.fonts.load('700 48px "Plus Jakarta Sans"', 'Headline'),
        document.fonts.load('700 48px "Newsreader"', 'Editorial Report')
      ]);
    }
    if (document.fonts?.ready) await document.fonts.ready;
  });

  async function inspectImageSuitability(dataUrl, opts = {}) {
    if (!dataUrl || typeof dataUrl !== 'string') {
      return { suitable: false, reason: 'Empty image URL' };
    }
    const strictOwnFallback = Boolean(opts?.strictOwnFallback);
    return page.evaluate(async ({ url, strictFallback }) => {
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
      const minW = strictFallback ? 640 : 520;
      const minH = strictFallback ? 360 : 300;
      if (w < minW || h < minH) {
        return { suitable: false, reason: `Low resolution (${w}x${h}, need ${minW}x${minH}+)` };
      }
      const maxRatio = strictFallback ? 2.15 : 2.35;
      const minRatio = strictFallback ? 0.58 : 0.5;
      if (ratio > maxRatio || ratio < minRatio) {
        return { suitable: false, reason: `Unsuitable banner/strip aspect (${ratio.toFixed(2)})` };
      }

      const sampleW = 96;
      const sampleH = 96;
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
      let topLumSum = 0; let topLumSq = 0; let topCount = 0;
      let botLumSum = 0; let botLumSq = 0; let botCount = 0;
      let centerLumSum = 0; let centerCount = 0;
      const buckets = new Set();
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
          // Quantized 4-bit-per-channel color bucket (0..4095)
          buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));

          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const isNearWhite = r >= 232 && g >= 232 && b >= 232 && (maxC - minC) < 20;
          if (isNearWhite) whitePixels += 1;

          if (x < 5 || x >= sampleW - 5 || y < 5 || y >= sampleH - 5) {
            edgeTotal += 1;
            if (isNearWhite) edgeFlatLight += 1;
          }
          if (y < 6) {
            topLumSum += lum; topLumSq += lum * lum; topCount += 1;
          } else if (y >= sampleH - 6) {
            botLumSum += lum; botLumSq += lum * lum; botCount += 1;
          } else if (y >= 16 && y < sampleH - 16) {
            centerLumSum += lum; centerCount += 1;
          }
        }
      }

      const whiteRatio = whitePixels / total;
      const edgeWhiteRatio = edgeFlatLight / Math.max(1, edgeTotal);
      const meanLum = lumSum / total;
      const stdLum = Math.sqrt(Math.max(0, (lumSqSum / total) - meanLum * meanLum));
      const colorBuckets = buckets.size;

      const topMean = topLumSum / topCount;
      const topStd = Math.sqrt(Math.max(0, (topLumSq / topCount) - topMean * topMean));
      const botMean = botLumSum / botCount;
      const botStd = Math.sqrt(Math.max(0, (botLumSq / botCount) - botMean * botMean));
      const centerMean = centerLumSum / Math.max(1, centerCount);

      if (whiteRatio >= 0.44) {
        return { suitable: false, reason: `White-background document/poster graphic (${Math.round(whiteRatio * 100)}% white)` };
      }
      if (edgeWhiteRatio >= 0.68 && whiteRatio >= 0.24) {
        return { suitable: false, reason: `Framed text/PDF card with white borders (${Math.round(edgeWhiteRatio * 100)}% white edge)` };
      }
      if (meanLum < 16 || meanLum > 238) {
        return { suitable: false, reason: `Over/underexposed image (brightness ${meanLum.toFixed(1)})` };
      }
      if (stdLum < 18) {
        return { suitable: false, reason: `Flat placeholder/solid graphic (contrast ${stdLum.toFixed(1)})` };
      }
      if (topStd < 5 && botStd < 5 && Math.abs(centerMean - topMean) > 18) {
        return { suitable: false, reason: 'Letterboxed screenshot or ticker-bordered capture' };
      }
      const minBuckets = strictFallback ? 42 : 28;
      if (colorBuckets < minBuckets) {
        return { suitable: false, reason: `Synthetic vector/flat graphic (${colorBuckets} color buckets < ${minBuckets})` };
      }

      return {
        suitable: true,
        width: w,
        height: h,
        ratio: Number(ratio.toFixed(2)),
        whiteRatio: Number(whiteRatio.toFixed(2)),
        stdLum: Number(stdLum.toFixed(1)),
        colorBuckets
      };
    }, { url: dataUrl, strictFallback: strictOwnFallback });
  }

  async function renderOne({ presetId, cardData, outDir }) {
    await fs.mkdir(outDir, { recursive: true });
    const evalRes = await page.evaluate(async ({ targetId, rawData }) => {
      const ENGINE = window.ENROOTONE_ENGINE;
      const TEMPLATES = window.ENROOTONE_TEMPLATES || [];
      const tpl = TEMPLATES.find(t => t.id === targetId) || TEMPLATES[0];
      const normalized = ENGINE.normalizeData(rawData);
      const total = 1 + normalized.slides.length;
      const canvas = document.getElementById('c');

      const allText = `${normalized.headline} ${normalized.summary} ${normalized.slides.map(s => s.body).join(' ')}`;
      const englishProbe = {
        perandory: Boolean(document.fonts?.check?.('400 120px "Perandory"', 'BREAKING')),
        playfair: Boolean(document.fonts?.check?.('700 56px "Playfair Display"', 'India News')),
        inter800: Boolean(document.fonts?.check?.('800 48px "Inter"', 'BREAKING')),
        inter500: Boolean(document.fonts?.check?.('500 28px "Inter"', 'Daily briefing')),
        newsreader: Boolean(document.fonts?.check?.('700 48px "Newsreader"', 'Editorial')),
        bodoni: Boolean(document.fonts?.check?.('900 120px "Bodoni Moda"', 'BIG STORY'))
      };
      let teluguProbe = null;
      if (/[\u0C00-\u0C7F]/.test(allText)) {
        if (document.fonts?.load) {
          await Promise.allSettled([
            document.fonts.load('800 48px "Noto Sans Telugu"', 'తెలుగు కమ'),
            document.fonts.load('500 27px "Noto Sans Telugu"', 'తెలుగు కమ'),
            document.fonts.load('400 24px "Noto Sans Telugu"', 'తెలుగు కమ')
          ]);
        }
        const fontChecks = {
          '800': Boolean(document.fonts?.check?.('800 48px "Noto Sans Telugu"', 'తెలుగు')),
          '500': Boolean(document.fonts?.check?.('500 27px "Noto Sans Telugu"', 'తెలుగు')),
          '400': Boolean(document.fonts?.check?.('400 24px "Noto Sans Telugu"', 'తెలుగు'))
        };
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = 120;
        probeCanvas.height = 80;
        const pctx = probeCanvas.getContext('2d');
        const measureCharSig = (ch) => {
          pctx.clearRect(0, 0, 120, 80);
          pctx.fillStyle = '#111111';
          pctx.font = '800 48px "Noto Sans Telugu"';
          pctx.fillText(ch, 20, 56);
          const data = pctx.getImageData(0, 0, 120, 80).data;
          let inkPixels = 0;
          let hash = 0;
          for (let idx = 3; idx < data.length; idx += 4) {
            if (data[idx] > 20) {
              inkPixels += 1;
              hash = (hash * 31 + idx) % 1000000007;
            }
          }
          return { inkPixels, hash };
        };
        teluguProbe = {
          fontChecks,
          signatures: {
            ta: measureCharSig('త'),
            ka: measureCharSig('క'),
            ma: measureCharSig('మ'),
            notdef: measureCharSig('\uE001')
          }
        };
      }
      const out = [];

      for (let i = 0; i < total; i++) {
        const slideObj = i === 0 ? null : normalized.slides[i - 1];
        const { corsBlocked } = await ENGINE.renderToCanvas(canvas, tpl, normalized, i, total, slideObj);
        if (corsBlocked) {
          throw new Error(`Slide ${i + 1} tainted by CORS image`);
        }
        // Quick post-render canvas sanity check: reject flat/blank rendered slides
        const checkCanvas = document.createElement('canvas');
        checkCanvas.width = 48;
        checkCanvas.height = 60;
        const cctx = checkCanvas.getContext('2d');
        cctx.drawImage(canvas, 0, 0, 48, 60);
        const px = cctx.getImageData(0, 0, 48, 60).data;
        let lSum = 0; let lSq = 0;
        const nPx = 48 * 60;
        for (let k = 0; k < px.length; k += 4) {
          const lum = 0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2];
          lSum += lum; lSq += lum * lum;
        }
        const mLum = lSum / nPx;
        const sLum = Math.sqrt(Math.max(0, (lSq / nPx) - mLum * mLum));
        if (sLum < 6) {
          throw new Error(`Slide ${i + 1} rendered blank/uniform canvas (contrast ${sLum.toFixed(1)})`);
        }
        out.push(canvas.toDataURL('image/png'));
      }
      return { out, teluguProbe, englishProbe };
    }, { targetId: presetId, rawData: cardData });

    if (evalRes.englishProbe) {
      evaluateEnglishFontProbe(evalRes.englishProbe);
    }
    if (evalRes.teluguProbe) {
      evaluateTeluguFontProbe(evalRes.teluguProbe);
    }
    const dataUrls = evalRes.out;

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

  async function renderStoryFrame({
    coverBuffer,
    outDir,
    fileName = 'story-9x16.png',
    footerLabel = 'READ FULL BRIEFING ON OUR FEED'
  } = {}) {
    if (!Buffer.isBuffer(coverBuffer) || !coverBuffer.length) {
      throw new Error('renderStoryFrame requires a non-empty PNG coverBuffer');
    }
    await fs.mkdir(outDir, { recursive: true });
    const coverDataUrl = `data:image/png;base64,${coverBuffer.toString('base64')}`;
    const dataUrl = await page.evaluate(async ({ srcUrl, cueText }) => {
      const loadImg = (url) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to decode cover PNG for 9:16 Story frame'));
        img.src = url;
      });
      if (document.fonts?.load) {
        await document.fonts.load('600 19px "Inter"', cueText || 'READ FULL BRIEFING ON OUR FEED').catch(() => {});
      }
      const img = await loadImg(srcUrl);
      const W = 1080;
      const H = 1920;
      const storyCanvas = document.createElement('canvas');
      storyCanvas.width = W;
      storyCanvas.height = H;
      const ctx = storyCanvas.getContext('2d');

      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#141614');
      bgGrad.addColorStop(0.5, '#1b1d1a');
      bgGrad.addColorStop(1, '#121412');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const radial = ctx.createRadialGradient(W / 2, 880, 120, W / 2, 880, 720);
      radial.addColorStop(0, 'rgba(247, 245, 239, 0.06)');
      radial.addColorStop(1, 'rgba(247, 245, 239, 0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, W, H);

      // Keep 4:5 card safely inside IG 9:16 vertical UI safe zones and 20:9 screen side margins
      const maxCardW = 984;
      const maxCardH = 1230;
      const imgRatio = (img.naturalWidth || 1080) / Math.max(1, img.naturalHeight || 1350);
      let cardW = maxCardW;
      let cardH = Math.round(cardW / imgRatio);
      if (cardH > maxCardH) {
        cardH = maxCardH;
        cardW = Math.round(cardH * imgRatio);
      }
      const cardX = Math.round((W - cardW) / 2);
      const cardY = 276 + Math.round((maxCardH - cardH) / 2);
      const radius = 14;

      const traceRoundedRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      };

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = 44;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = '#f7f5ef';
      traceRoundedRect(cardX, cardY, cardW, cardH, radius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      traceRoundedRect(cardX, cardY, cardW, cardH, radius);
      ctx.clip();
      ctx.fillStyle = '#f7f5ef';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, cardX, cardY, cardW, cardH);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(247, 245, 239, 0.22)';
      ctx.lineWidth = 2;
      traceRoundedRect(cardX, cardY, cardW, cardH, radius);
      ctx.stroke();
      ctx.restore();

      if (cueText) {
        const cleanCue = String(cueText).trim().toUpperCase();
        ctx.save();
        ctx.font = '600 19px "Inter", sans-serif';
        ctx.textBaseline = 'middle';
        const textWidth = ctx.measureText(cleanCue).width;
        const dotGap = 14;
        const dotRadius = 4.5;
        const padX = 28;
        const pillW = Math.min(860, Math.round(textWidth + padX * 2 + dotRadius * 2 + dotGap));
        const pillH = 48;
        const pillX = Math.round((W - pillW) / 2);
        const pillY = Math.max(cardY + cardH + 46, 1554);

        ctx.fillStyle = 'rgba(247, 245, 239, 0.07)';
        traceRoundedRect(pillX, pillY, pillW, pillH, pillH / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(247, 245, 239, 0.16)';
        ctx.lineWidth = 1.5;
        traceRoundedRect(pillX, pillY, pillW, pillH, pillH / 2);
        ctx.stroke();

        const dotCx = pillX + padX + dotRadius;
        const midY = pillY + pillH / 2;
        ctx.fillStyle = '#d9483b';
        ctx.beginPath();
        ctx.arc(dotCx, midY, dotRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e7e4da';
        ctx.fillText(cleanCue, dotCx + dotRadius + dotGap, midY + 1);
        ctx.restore();
      }

      return storyCanvas.toDataURL('image/png');
    }, { srcUrl: coverDataUrl, cueText: footerLabel });

    const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    const buffer = Buffer.from(b64, 'base64');
    const filePath = path.join(outDir, fileName);
    await fs.writeFile(filePath, buffer);
    return { fileName, filePath, buffer };
  }

  async function close() {
    await browser.close().catch(() => {});
    await new Promise(resolve => server.close(resolve));
  }

  return { renderOne, renderStoryFrame, inspectImageSuitability, close };
}

export async function renderCarouselToPngs({ repoRoot, presetId, cardData, outDir }) {
  const renderer = await createBatchRenderer(repoRoot);
  try {
    return await renderer.renderOne({ presetId, cardData, outDir });
  } finally {
    await renderer.close();
  }
}

export async function renderStoryFrameToPng({ repoRoot, coverBuffer, outDir, fileName = 'story-9x16.png', footerLabel = 'READ FULL BRIEFING ON OUR FEED' }) {
  const renderer = await createBatchRenderer(repoRoot);
  try {
    return await renderer.renderStoryFrame({ coverBuffer, outDir, fileName, footerLabel });
  } finally {
    await renderer.close();
  }
}

export async function removeDirSafe(dirPath) {
  try {
    await fs.rm(dirPath, { recursive: true, force: true });
  } catch (_) {}
}

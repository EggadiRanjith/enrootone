(() => {
  const W = 1080;
  const H = 1350;
  const HEADER_H = 84;
  const FOOTER_Y = 1280;
  const STAGE_H = FOOTER_Y - HEADER_H; // 1196px (full-bleed 4:5 mobile IG & FB feed size)
  const SAFE_L = 76; // Extra left safe margin so headlines never clip on IG grid crops
  const SAFE_R = 60;
  const SAFE_W = W - SAFE_L - SAFE_R; // 944px

  const FIXED_CHROME = {
    bg: '#f7f5ef',
    ink: '#171917',
    muted: '#5d615a',
    subtle: '#8b8f87',
    rule: '#dad6ca',
    accent: '#ad342b'
  };

  const LIMITS = {
    kicker: 24,
    headline: 96,
    summary: 210,
    source: 26,
    meta: 40,
    cta: 22,
    score: 18,
    statValue: 16,
    statLabel: 22,
    slideTitle: 34,
    slideBody: 900,
    fullStoryBody: 900,
    slideMetric: 8,
    slideCaption: 72,
    imageCredit: 54
  };

  const DEFAULT_DATA = {
    imageUrl: '',
    imageCredit: '',
    kicker: 'SPECIAL REPORT',
    headline: 'Clear Editorial Headline Framed Within Strict Bounds',
    summary: 'Concise supporting context designed to keep every editorial card layout balanced, informative, legible, and ready to publish cleanly.',
    source: 'ENROOTONE DESK',
    meta: 'HYDERABAD · EDITION 01',
    cta: 'SWIPE FOR MORE →',
    score: 'IND 184/4 · 19.2 OV',
    statValue: '74%',
    statLabel: 'KEY METRIC',
    slides: [
      {
        type: 'point',
        title: 'Story Report',
        body: 'State officials outlined the rollout timeline this morning after reviewing district-level capacity and citizen feedback across Telangana and Andhra Pradesh.\n\nUnder the revised plan, phase-one implementation begins next week with dedicated monitoring desks and real-time public grievance tracking across major hubs.',
        textOnly: true
      },
      {
        type: 'quote',
        title: 'Direct Quote',
        body: '“Every district unit will follow the published schedule cleanly, with transparent updates shared publicly at each milestone.”',
        caption: 'Spokesperson / Official Record',
        textOnly: true
      },
      {
        type: 'stat',
        title: 'By The Numbers',
        metric: '74%',
        body: 'Share of regional centres already cleared for phase-one operations, up sharply from 42% recorded during last quarter’s readiness audit.',
        textOnly: true
      },
      {
        type: 'cta',
        title: 'Follow Daily Updates',
        body: 'Save this carousel for reference or follow EnrootOne for verified regional briefings across Telangana and Andhra Pradesh.',
        caption: 'Credits · Source: EnrootOne Desk',
        textOnly: true
      }
    ]
  };

  const GRAPHEME_SEGMENTER = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
    ? new Intl.Segmenter('te', { granularity: 'grapheme' })
    : null;

  function splitGraphemes(str) {
    const val = String(str ?? '');
    if (!val) return [];
    if (GRAPHEME_SEGMENTER) {
      return Array.from(GRAPHEME_SEGMENTER.segment(val), seg => seg.segment);
    }
    return Array.from(val);
  }

  function stripSlidePrefix(title) {
    return String(title || '').replace(/^\d{1,2}\s*[·•:\-]\s*/, '').trim();
  }

  function clampText(value, maxChars, preserveNewlines = false) {
    const raw = String(value ?? '').replace(/\r\n/g, '\n');
    const clean = preserveNewlines
      ? raw.split(/\n+/).map(p => p.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n\n')
      : raw.replace(/\s+/g, ' ').trim();
    const graphemes = splitGraphemes(clean);
    if (!clean || graphemes.length <= maxChars) return clean;
    const slice = graphemes.slice(0, Math.max(1, maxChars - 1)).join('');
    const lastSpace = slice.lastIndexOf(' ');
    const minSnap = Math.floor(slice.length * 0.55);
    const cut = lastSpace > minSnap ? slice.slice(0, lastSpace) : slice;
    return `${cut.replace(/[.,;:!?-]+$/, '')}…`;
  }

  function parseQueryInput() {
    const params = new URLSearchParams(window.location.search);
    let parsed = {};
    const dataParam = params.get('data');
    if (dataParam) {
      try {
        const obj = JSON.parse(dataParam);
        if (obj && typeof obj === 'object') parsed = obj;
      } catch (_) {}
    }
    const direct = {};
    for (const key of ['storyId', 'category', 'imageUrl', 'imageCredit', 'kicker', 'headline', 'summary', 'source', 'meta', 'cta', 'score', 'statValue', 'statLabel']) {
      const v = params.get(key);
      if (v !== null) direct[key] = v;
    }
    const slidesParam = params.get('slides');
    if (slidesParam) {
      try {
        const arr = JSON.parse(slidesParam);
        if (Array.isArray(arr)) direct.slides = arr;
      } catch (_) {
        direct.slides = slidesParam.split('|').map(txt => ({
          type: 'point',
          title: 'Key Detail',
          body: txt.trim(),
          textOnly: true
        })).filter(s => s.body);
      }
    }
    return { ...parsed, ...direct };
  }

  function normalizeData(raw = {}) {
    const merged = { ...DEFAULT_DATA, ...(window.PRESSROOM_INPUT || {}), ...(window.ENROOTONE_INPUT || {}), ...raw };
    const DESIGN = globalThis.ENROOTONE_DESIGN;
    const slidesRaw = Array.isArray(merged.slides) && merged.slides.length ? merged.slides : DEFAULT_DATA.slides;
    const headlineClean = clampText(merged.headline || DEFAULT_DATA.headline, LIMITS.headline);
    const summaryClean = clampText(merged.summary || DEFAULT_DATA.summary, LIMITS.summary);
    const resolvedCategory = DESIGN?.classifyEditorialCategory
      ? DESIGN.classifyEditorialCategory({
        category: merged.category,
        kicker: merged.kicker,
        headline: headlineClean,
        summary: summaryClean
      })
      : 'TRENDING';
    return {
      storyId: String(merged.storyId || '').trim(),
      category: resolvedCategory,
      brandBadge: clampText(merged.brandBadge || 'ENROOTONE', 28),
      brandSuffix: clampText(merged.brandSuffix || '', 24),
      imageUrl: String(merged.imageUrl || '').trim(),
      imageCredit: clampText(merged.imageCredit || '', LIMITS.imageCredit),
      kicker: clampText(merged.kicker || DEFAULT_DATA.kicker, LIMITS.kicker),
      headline: headlineClean,
      summary: summaryClean,
      source: clampText(merged.source || DEFAULT_DATA.source, LIMITS.source),
      meta: clampText(merged.meta || DEFAULT_DATA.meta, LIMITS.meta),
      cta: clampText(merged.cta || DEFAULT_DATA.cta, LIMITS.cta),
      score: clampText(merged.score || DEFAULT_DATA.score, LIMITS.score),
      statValue: clampText(merged.statValue || DEFAULT_DATA.statValue, LIMITS.statValue),
      statLabel: clampText(merged.statLabel || DEFAULT_DATA.statLabel, LIMITS.statLabel),
      slides: slidesRaw.map(s => {
        const type = s.type || 'point';
        const maxBody = type === 'full-story' ? LIMITS.fullStoryBody : LIMITS.slideBody;
        const cleanTitle = stripSlidePrefix(s.title) || (type === 'full-story' ? 'Full Story' : 'Key Update');
        return {
          type,
          title: clampText(cleanTitle, LIMITS.slideTitle),
          body: clampText(s.body || '', maxBody, type === 'point' || type === 'full-story'),
          metric: clampText(s.metric || '', LIMITS.slideMetric),
          caption: clampText(s.caption || '', LIMITS.slideCaption),
          imageUrl: String(s.imageUrl || '').trim(),
          imageTreatment: String(s.imageTreatment || '').trim(),
          textOnly: Boolean(s.textOnly)
        };
      })
    };
  }

  const MAX_IMAGE_CACHE = 40;
  const imageCache = new Map();
  function loadImage(url) {
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl) return Promise.resolve({ img: null, corsBlocked: false });
    if (imageCache.has(cleanUrl)) {
      const existing = imageCache.get(cleanUrl);
      imageCache.delete(cleanUrl);
      imageCache.set(cleanUrl, existing);
      return existing;
    }

    const promise = new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve({ img: null, corsBlocked: false }), 14000);
      img.onload = () => { clearTimeout(timer); resolve({ img, corsBlocked: false }); };
      img.onerror = () => {
        const fallback = new Image();
        fallback.onload = () => { clearTimeout(timer); resolve({ img: fallback, corsBlocked: true }); };
        fallback.onerror = () => { clearTimeout(timer); resolve({ img: null, corsBlocked: false }); };
        fallback.src = cleanUrl;
      };
      img.src = cleanUrl;
    });
    imageCache.set(cleanUrl, promise);
    while (imageCache.size > MAX_IMAGE_CACHE) {
      const oldestKey = imageCache.keys().next().value;
      imageCache.delete(oldestKey);
    }
    return promise;
  }

  function clearImageCache() {
    imageCache.clear();
  }

  // Disciplined EnrootOne dual-script typography:
  // Telugu: Noto Sans Telugu ExtraBold (800) headlines, Medium (500) story details, Regular (400) labels
  // English: Inter / Plus Jakarta Sans ExtraBold (800) headlines, Medium (500) details, Regular (400) labels
  function fontStack(fontType, weight, size, sampleText = '') {
    const numW = Number(weight) || 400;
    const hasTelugu = /[\u0C00-\u0C7F]/.test(String(sampleText || ''));
    const normW = numW >= 750 ? 800 : (numW >= 650 ? 700 : (numW >= 480 ? 500 : 400));

    if (hasTelugu) {
      return `${normW} ${size}px "Noto Sans Telugu", "Nirmala UI", sans-serif`;
    }
    if (fontType === 'serif') {
      return `${normW} ${size}px "Newsreader", Georgia, serif`;
    }
    return `${normW} ${size}px "Inter", "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return `rgba(173,52,43,${alpha})`;
    const n = parseInt(clean, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  function roundedRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, Math.max(0, r));
    } else {
      ctx.rect(x, y, w, h);
    }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function drawColoredPhotoSlot(ctx, x, y, w, h, tpl) {
    const s = tpl.style || {};
    const accent = s.accent || '#b3342a';
    const pal = Array.isArray(tpl.photoPalette) && tpl.photoPalette.length >= 2
      ? tpl.photoPalette
      : ['#0f172a', '#1e293b', accent];

    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.56, pal[1]);
    grad.addColorStop(1, '#090b10');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Dual ambient color blooms from template palette
    const radTop = ctx.createRadialGradient(x + w * 0.85, y + h * 0.16, 12, x + w * 0.85, y + h * 0.16, Math.max(w, h) * 0.68);
    radTop.addColorStop(0, hexToRgba(accent, 0.34));
    radTop.addColorStop(0.55, hexToRgba(accent, 0.08));
    radTop.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radTop;
    ctx.fillRect(x, y, w, h);

    const radBot = ctx.createRadialGradient(x + w * 0.15, y + h * 0.86, 8, x + w * 0.15, y + h * 0.86, Math.max(w, h) * 0.56);
    radBot.addColorStop(0, hexToRgba(pal[2] || accent, 0.2));
    radBot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radBot;
    ctx.fillRect(x, y, w, h);

    ctx.save();
    // Fine Swiss grid + subtle diagonal geometric rays
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    const step = 72;
    for (let gx = x + step; gx < x + w; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
    }
    for (let gy = y + step; gy < y + h; gy += step) {
      ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.72); ctx.lineTo(x + w * 0.75, y);
    ctx.moveTo(x + w * 0.25, y + h); ctx.lineTo(x + w, y + h * 0.25);
    ctx.stroke();

    // Art-directed framing marks + studio monogram emblem when no photo is loaded
    if (w >= 480 && h >= 300) {
      const cx = x + w * 0.5;
      const cy = y + Math.max(h * 0.45, HEADER_H + (h - HEADER_H) * 0.44);
      const pad = 76;
      const mLen = 30;
      ctx.strokeStyle = hexToRgba(accent, 0.55);
      ctx.lineWidth = 2.2;
      const topY = y + HEADER_H + 30;
      const botY = y + h - 38;
      const leftX = x + pad;
      const rightX = x + w - 60;
      ctx.beginPath();
      ctx.moveTo(leftX, topY + mLen); ctx.lineTo(leftX, topY); ctx.lineTo(leftX + mLen, topY);
      ctx.moveTo(rightX - mLen, topY); ctx.lineTo(rightX, topY); ctx.lineTo(rightX, topY + mLen);
      ctx.moveTo(leftX, botY - mLen); ctx.lineTo(leftX, botY); ctx.lineTo(leftX + mLen, botY);
      ctx.moveTo(rightX - mLen, botY); ctx.lineTo(rightX, botY); ctx.lineTo(rightX, botY - mLen);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 94, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.font = '700 20px "Newsreader", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ENROOTONE', cx, cy - 10);
      ctx.fillStyle = hexToRgba(accent, 0.9);
      ctx.font = '700 13px "JetBrains Mono", "Plus Jakarta Sans", monospace';
      ctx.fillText('EDITORIAL FRAME', cx, cy + 16);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  function drawImageSlot(ctx, img, x, y, w, h, tpl, radius = 0) {
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function' && radius > 0) {
      ctx.roundRect(x, y, w, h, radius);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.clip();

    if (img) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const imgRatio = img.width / img.height;
      const boxRatio = w / h;
      // Always render crisp full-bleed image without blur bars; bias vertical crop upward (0.24) to preserve faces/subjects
      const scale = Math.max(w / img.width, h / img.height);
      const sw = w / scale;
      const sh = h / scale;
      const sx = (img.width - sw) / 2;
      const sy = imgRatio < boxRatio ? (img.height - sh) * 0.24 : (img.height - sh) / 2;
      ctx.drawImage(img, sx, Math.max(0, sy), sw, sh, x, y, w, h);
    } else {
      drawColoredPhotoSlot(ctx, x, y, w, h, tpl);
    }
    ctx.restore();
  }

  function drawGradient(ctx, x, y, w, h, stops) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    for (const [pos, col] of stops) g.addColorStop(pos, col);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }

  function wrapParagraphs(ctx, textVal, maxWidth) {
    const paras = String(textVal || '').replace(/\r\n/g, '\n').split(/\n+/).map(p => p.trim()).filter(Boolean);
    const items = [];
    const pushBrokenToken = (token) => {
      let cur = '';
      for (const ch of splitGraphemes(token)) {
        const test = cur + ch;
        if (ctx.measureText(test).width > maxWidth && cur) {
          items.push({ text: cur, paraEnd: false });
          cur = ch;
        } else {
          cur = test;
        }
      }
      return cur;
    };

    paras.forEach((para, pIdx) => {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth) {
          if (line) {
            items.push({ text: line, paraEnd: false });
            line = '';
          }
          line = ctx.measureText(word).width > maxWidth ? pushBrokenToken(word) : word;
        } else {
          line = test;
        }
      }
      if (line) items.push({ text: line, paraEnd: pIdx < paras.length - 1 });
    });
    return items;
  }

  function computeTextLayout(ctx, value, width, opts = {}) {
    const {
      size = 60,
      min = 36,
      maxLines = 4,
      maxHeight = Infinity,
      weight = 700,
      lineHeight = 1.2,
      font = 'sans',
      paraGapRatio = 0.42
    } = opts;

    let current = Math.max(min, size);
    let items = [];
    let totalH = 0;

    const calcHeight = (list, fSize) => {
      let h = 0;
      const step = fSize * lineHeight;
      const pGap = fSize * paraGapRatio;
      for (let i = 0; i < list.length; i++) {
        h += step;
        if (list[i].paraEnd && i < list.length - 1) h += pGap;
      }
      return h;
    };

    while (current >= min) {
      ctx.font = fontStack(font, weight, current, value);
      items = wrapParagraphs(ctx, value, width);
      totalH = calcHeight(items, current);
      if (items.length <= maxLines && totalH <= maxHeight) break;
      if (current - 2 < min) break;
      current -= 2;
    }

    ctx.font = fontStack(font, weight, current, value);
    if (items.length > maxLines) {
      items = items.slice(0, maxLines);
    }
    while (items.length > 1 && calcHeight(items, current) > maxHeight) {
      items.pop();
    }
    if (items.length && calcHeight(wrapParagraphs(ctx, value, width), current) > Math.min(calcHeight(items, current) + 1, maxHeight)) {
      let last = items[items.length - 1].text;
      if (!last.endsWith('…')) {
        while (ctx.measureText(`${last}…`).width > width && last.length > 2) last = last.slice(0, -1);
        items[items.length - 1] = { text: `${last.replace(/[.,;:!?-]+$/, '')}…`, paraEnd: false };
      }
    }
    totalH = calcHeight(items, current);
    return { size: current, items, lines: items.map(i => i.text), height: totalH, lineHeight, paraGapRatio };
  }

  function measureTextBlock(ctx, value, width, opts = {}) {
    return computeTextLayout(ctx, value, width, opts);
  }

  function drawTextBlock(ctx, value, x, y, width, opts = {}) {
    const {
      color = '#111',
      weight = 700,
      font = 'sans',
      align = 'left',
      shadow = false
    } = opts;

    const layout = computeTextLayout(ctx, value, width, opts);
    const step = layout.size * layout.lineHeight;
    const pGap = layout.size * layout.paraGapRatio;

    ctx.save();
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 3;
    }
    ctx.font = fontStack(font, weight, layout.size, value);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    let curY = y;
    layout.items.forEach((item, idx) => {
      ctx.fillText(item.text, x, curY);
      curY += step;
      if (item.paraEnd && idx < layout.items.length - 1) curY += pGap;
    });
    ctx.restore();
    return { size: layout.size, lines: layout.lines, height: layout.height };
  }

  function drawFittedMetric(ctx, value, x, y, maxWidth, opts = {}) {
    const { maxSize = 128, minSize = 48, font = 'sans', weight = 700, color = '#111', align = 'left' } = opts;
    let size = maxSize;
    const textVal = String(value || '');
    while (size > minSize) {
      ctx.font = fontStack(font, weight, size, textVal);
      if (ctx.measureText(textVal).width <= maxWidth) break;
      size -= 4;
    }
    ctx.font = fontStack(font, weight, size, textVal);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(textVal, x, y, maxWidth);
    ctx.textAlign = 'left';
  }

  // Top-anchored block drawing guarantees Telugu top vowel marks & bottom descenders never overlap neighboring blocks
  function drawBlockTop(ctx, value, x, topY, width, opts = {}) {
    const layout = computeTextLayout(ctx, value, width, opts);
    const firstBaseline = topY + Math.round(layout.size * 0.96);
    drawTextBlock(ctx, value, x, firstBaseline, width, opts);
    const padBottom = Math.round(layout.size * 0.14);
    return { size: layout.size, lines: layout.lines, height: layout.height, bottomY: topY + layout.height + padBottom };
  }

  function measureBlockTop(ctx, value, width, opts = {}) {
    const layout = computeTextLayout(ctx, value, width, opts);
    return { ...layout, totalHeight: layout.height + Math.round(layout.size * 0.14) };
  }

  // Draws kicker badge cleanly inside [topY, topY + 40] regardless of style ('pill', 'box', 'bar', 'dot')
  function drawKickerBadgeTop(ctx, textVal, x, topY, tpl, invert = false) {
    const s = tpl.style;
    const label = clampText(textVal || 'BRIEF', LIMITS.kicker).toUpperCase();
    ctx.save();
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    const tw = ctx.measureText(label).width;
    const fg = invert ? '#ffffff' : s.accent;
    const boxH = 40;

    if (s.badge === 'pill') {
      roundedRect(ctx, x, topY, tw + 34, boxH, 20, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(label, x + 17, topY + 26);
      ctx.restore();
      return { width: tw + 34, height: boxH, bottomY: topY + boxH };
    }
    if (s.badge === 'box') {
      roundedRect(ctx, x, topY + 1, tw + 28, boxH - 2, 6, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(label, x + 14, topY + 26);
      ctx.restore();
      return { width: tw + 28, height: boxH, bottomY: topY + boxH };
    }
    if (s.badge === 'bar') {
      ctx.fillStyle = fg;
      ctx.fillRect(x, topY + 18, 32, 5);
      ctx.fillText(label, x + 44, topY + 26);
      ctx.restore();
      return { width: tw + 44, height: boxH, bottomY: topY + boxH };
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x + 8, topY + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(label, x + 25, topY + 26);
    ctx.restore();
    return { width: tw + 25, height: boxH, bottomY: topY + boxH };
  }

  function drawKickerBadge(ctx, textVal, x, y, tpl, invert = false) {
    return drawKickerBadgeTop(ctx, textVal, x, y - 28, tpl, invert).width;
  }

  // Integrated studio brand header + bottom source credit (adapts cleanly to dark/photo/light zones)
  function drawIntegratedChrome(ctx, tpl, data, slideBadge, opts = {}) {
    const darkSurface = Boolean(opts.darkSurface);
    const subtleGrid = Boolean(opts.subtleGrid);
    const leftTopDark = opts.darkHeaderLeft !== undefined ? opts.darkHeaderLeft : darkSurface;
    const rightTopDark = darkSurface;
    const leftBotDark = opts.darkHeaderLeft !== undefined ? opts.darkHeaderLeft : (opts.darkFooter !== undefined ? !opts.darkFooter : darkSurface);
    const rightBotDark = opts.darkFooter !== undefined ? !opts.darkFooter : darkSurface;

    const accent = tpl.style?.accent || FIXED_CHROME.accent;
    const topFg = leftTopDark ? 'rgba(255,255,255,0.92)' : FIXED_CHROME.ink;
    const topMuted = leftTopDark ? 'rgba(255,255,255,0.68)' : FIXED_CHROME.muted;
    const pillFg = rightTopDark ? 'rgba(255,255,255,0.92)' : FIXED_CHROME.ink;
    const pillBg = rightTopDark ? 'rgba(255,255,255,0.14)' : 'rgba(20,24,20,0.06)';
    const botLeftMuted = leftBotDark ? 'rgba(255,255,255,0.72)' : FIXED_CHROME.muted;
    const botRightMuted = rightBotDark ? 'rgba(255,255,255,0.72)' : FIXED_CHROME.muted;

    ctx.save();
    if (subtleGrid) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 6);
    }

    // Left watermark: enrootone.telugu.news
    ctx.font = '700 22px "Newsreader", Georgia, serif';
    ctx.fillStyle = topFg;
    ctx.fillText('enrootone', SAFE_L, 52);
    const wordW = ctx.measureText('enrootone').width;
    if (data.brandSuffix) {
      ctx.fillStyle = accent;
      ctx.fillText('.', SAFE_L + wordW + 1, 52);
      const dotW = ctx.measureText('.').width;
      ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillStyle = topMuted;
      ctx.fillText(data.brandSuffix, SAFE_L + wordW + dotW + 2, 52);
    }

    // Right slide badge pill
    const badgeStr = slideBadge || `#${tpl.number}`;
    ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
    const bw = ctx.measureText(badgeStr).width + 28;
    roundedRect(ctx, W - SAFE_R - bw, 27, bw, 34, 17, pillBg);
    ctx.textAlign = 'center';
    ctx.fillStyle = pillFg;
    ctx.fillText(badgeStr, W - SAFE_R - bw / 2, 50);
    ctx.textAlign = 'left';

    // Bottom left edition tag + subtle accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(SAFE_L, H - 50, 36, 4);
    ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillStyle = botLeftMuted;
    ctx.fillText(String(data.kicker || 'TELUGU NEWS').toUpperCase(), SAFE_L + 48, H - 43, 460);
    ctx.restore();
  }

  function drawPaperGridBackdrop(ctx, s, darkMode = false) {
    const accent = s.accent || '#b3342a';
    const baseBg = (Boolean(s.dark) === Boolean(darkMode) && s.bg)
      ? s.bg
      : (darkMode ? '#0d1017' : '#f7f4ec');
    ctx.fillStyle = baseBg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    // Soft ambient artist color blooms in opposing corners
    const topGlow = ctx.createRadialGradient(W * 0.9, H * 0.08, 12, W * 0.9, H * 0.08, W * 0.72);
    topGlow.addColorStop(0, hexToRgba(accent, darkMode ? 0.16 : 0.09));
    topGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, W, H);

    const botGlow = ctx.createRadialGradient(W * 0.12, H * 0.92, 10, W * 0.12, H * 0.92, W * 0.6);
    botGlow.addColorStop(0, hexToRgba(accent, darkMode ? 0.11 : 0.06));
    botGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = darkMode ? 'rgba(255,255,255,0.04)' : 'rgba(20,24,20,0.04)';
    ctx.lineWidth = 1;
    for (let x = SAFE_L; x < W; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 96; y < H; y += 96) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore();
  }

  // Fills remaining vertical stage cleanly with an art-directed editorial insight card + max auto-scaled text
  function drawFullEditorialCard(ctx, x, y, w, h, labelText, bodyText, tpl, data, darkMode, ink, muted) {
    const s = tpl.style;
    const cardSurface = darkMode ? (s.surface || 'rgba(255,255,255,0.06)') : (s.surface || '#ffffff');
    const cardBorder = darkMode ? (s.line || 'rgba(255,255,255,0.14)') : (s.line || '#e2ddd1');

    roundedRect(ctx, x, y, w, h, 16, cardSurface, cardBorder, 1.5);
    ctx.save();
    // Vibrant top & left accent bars inside card
    ctx.fillStyle = s.accent;
    ctx.fillRect(x, y + 26, 7, Math.max(40, h - 52));
    ctx.fillRect(x + 36, y + 28, 42, 4);

    // Subtle decorative quotation glyph in top-right of card
    ctx.font = fontStack('serif', 700, 128);
    ctx.fillStyle = hexToRgba(s.accent, darkMode ? 0.16 : 0.09);
    ctx.textAlign = 'right';
    ctx.fillText('”', x + w - 28, y + 104);
    ctx.textAlign = 'left';

    ctx.fillStyle = s.accent;
    ctx.font = '800 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(labelText, x + 90, y + 36);

    const innerPadX = w >= 700 ? 38 : 26;
    const textTop = y + 66;
    const footerStripH = h >= 220 ? 48 : 16;
    const availTextH = Math.max(80, h - 66 - footerStripH);
    const maxStartSize = w >= 700 ? 48 : 34;

    const fitted = measureBlockTop(ctx, bodyText, w - innerPadX * 2, {
      size: maxStartSize, min: 20, maxLines: 10, maxHeight: availTextH, font: s.font, weight: 500, lineHeight: 1.44
    });
    const slack = Math.max(0, availTextH - fitted.totalHeight);
    const drawY = textTop + (slack > 24 ? Math.round(slack * 0.35) : 0);

    drawBlockTop(ctx, bodyText, x + innerPadX, drawY, w - innerPadX * 2, {
      size: fitted.size, min: 20, maxLines: 10, maxHeight: availTextH, color: ink, font: s.font, weight: 500, lineHeight: 1.44
    });

    if (h >= 220) {
      const divY = y + h - 48;
      ctx.fillStyle = darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(20,24,20,0.08)';
      ctx.fillRect(x + innerPadX, divY, w - innerPadX * 2, 1);
      ctx.fillStyle = muted;
      ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(String(data.cta || 'SWIPE FOR MORE →').toUpperCase(), x + innerPadX, y + h - 20);
    }
    ctx.restore();
  }

  // Minimal top-left watermark only (zero slide counters, zero swiper clutter)
  function drawMinimalBrandHeader(ctx, data, darkSurface = false, topStripe = false) {
    const accent = '#b91c1c';
    const fg = darkSurface ? 'rgba(255,255,255,0.95)' : '#0a111f';
    const muted = darkSurface ? 'rgba(255,255,255,0.82)' : '#475569';

    ctx.save();
    if (topStripe) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 5);
    }
    ctx.font = '700 24px Georgia, "Times New Roman", serif';
    ctx.fillStyle = fg;
    ctx.fillText('enrootone', 74, 52);
    const wordW = ctx.measureText('enrootone').width;
    if (data.brandSuffix) {
      ctx.fillStyle = accent;
      ctx.fillText('.', 74 + wordW + 1, 52);
      const dotW = ctx.measureText('.').width;
      ctx.font = '600 19px "Inter", "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillStyle = muted;
      ctx.fillText(data.brandSuffix, 74 + wordW + dotW + 2, 52);
    }
    ctx.restore();
  }

  function layoutAccentHeadline(ctx, headline, maxWidth, opts = {}) {
    const DESIGN = globalThis.ENROOTONE_DESIGN;
    const raw = String(headline || '').replace(/\s+/g, ' ').trim();
    const hasTelugu = /[\u0C00-\u0C7F]/.test(raw);
    const maxSize = opts.size || (hasTelugu ? 72 : 70);
    const minSize = opts.min || 44;
    const maxLines = opts.maxLines || 5;
    const lineHeight = opts.lineHeight || (hasTelugu ? 1.24 : 1.15);

    const words = raw.split(/\s+/).filter(Boolean);
    const range = DESIGN?.pickHighlightRange ? DESIGN.pickHighlightRange(raw, 4) : null;
    const tokenRuns = words.map((w, idx) => ({
      text: w,
      highlighted: Boolean(range && idx >= range.startIdx && idx <= range.endIdx)
    }));

    const buildLines = (fSize) => {
      ctx.font = fontStack('sans', 800, fSize, raw);
      const spaceW = ctx.measureText(' ').width;
      const lines = [];
      let cur = [];
      let curW = 0;
      for (const tok of tokenRuns) {
        const w = ctx.measureText(tok.text).width;
        const addW = cur.length === 0 ? w : spaceW + w;
        if (curW + addW > maxWidth && cur.length > 0) {
          lines.push({ tokens: cur, width: curW });
          cur = [{ ...tok, w }];
          curW = w;
        } else {
          cur.push({ ...tok, w });
          curW += addW;
        }
      }
      if (cur.length) lines.push({ tokens: cur, width: curW });
      return { lines, spaceW };
    };

    let size = maxSize;
    let built = buildLines(size);
    while (size > minSize && built.lines.length > maxLines) {
      size -= 2;
      built = buildLines(size);
    }
    if (built.lines.length > maxLines) {
      built.lines = built.lines.slice(0, maxLines);
      const lastLine = built.lines[built.lines.length - 1];
      const lastTok = lastLine?.tokens?.[lastLine.tokens.length - 1];
      if (lastTok && !lastTok.text.endsWith('…')) {
        lastTok.text = `${lastTok.text.replace(/[.,;:!?-]+$/, '')}…`;
        ctx.font = fontStack('sans', 800, size, raw);
        lastTok.w = ctx.measureText(lastTok.text).width;
        lastLine.width = lastLine.tokens.reduce((s, t, i) => s + t.w + (i > 0 ? built.spaceW : 0), 0);
      }
    }
    const totalHeight = built.lines.length * (size * lineHeight);
    return { size, hasTelugu, lineHeight, lines: built.lines, spaceW: built.spaceW, totalHeight };
  }

  function drawCenteredAccentHeadline(ctx, headline, centerX, centerY, maxWidth, opts = {}) {
    const measured = layoutAccentHeadline(ctx, headline, maxWidth, opts);
    const { size, hasTelugu, lineHeight, lines, spaceW, totalHeight } = measured;
    const baseInk = opts.color || '#0a111f';
    const accentInk = opts.accentColor || '#b91c1c';
    const topY = Math.round(centerY - totalHeight / 2);
    const step = size * lineHeight;

    ctx.save();
    ctx.font = fontStack('sans', 800, size, headline);
    lines.forEach((line, lIdx) => {
      const baselineY = topY + Math.round(size * (hasTelugu ? 0.90 : 0.88)) + lIdx * step;
      let cursor = centerX - line.width / 2;
      line.tokens.forEach((tok, tIdx) => {
        if (tIdx > 0) cursor += spaceW;
        ctx.fillStyle = tok.highlighted ? accentInk : baseInk;
        ctx.fillText(tok.text, cursor, baselineY);
        cursor += tok.w;
      });
    });
    ctx.restore();
    return { size, linesCount: lines.length };
  }

  function resolveCoverCategoryTheme(data) {
    const DESIGN = globalThis.ENROOTONE_DESIGN;
    const category = DESIGN?.classifyEditorialCategory
      ? DESIGN.classifyEditorialCategory({
        category: data?.category,
        kicker: data?.kicker,
        headline: data?.headline,
        summary: data?.summary
      })
      : 'TRENDING';
    const seedKey = `${data?.storyId || ''}|${data?.headline || ''}`;
    const palette = DESIGN?.resolveCategoryPalette
      ? DESIGN.resolveCategoryPalette(category, seedKey)
      : {
        id: 'trending-white',
        category: 'TRENDING',
        bg: '#ffffff',
        surface: '#f5f8ff',
        ink: '#071224',
        mastheadColor: '#1d4ed8',
        accent: '#1d4ed8',
        muted: '#475569',
        border: '#dbeafe',
        dark: false
      };
    const typography = DESIGN?.resolveTypographyTokens
      ? DESIGN.resolveTypographyTokens(category, data?.headline || '', data?.summary || '')
      : null;
    return { category, palette, typography };
  }

  function measureTrackedWordWidth(ctx, word, spacingPx) {
    const chars = Array.from(String(word || ''));
    if (!chars.length) return 0;
    let total = 0;
    for (let i = 0; i < chars.length; i++) {
      total += ctx.measureText(chars[i]).width;
      if (i < chars.length - 1) total += spacingPx;
    }
    return total;
  }

  function fitMastheadDisplay(ctx, word, mastheadSpec, maxWidth, maxCapHeight, baseSize = 220) {
    let size = baseSize;
    let spacingPx = 0;
    let width = 0;
    let ascent = size * 0.72;
    let descent = size * 0.1;

    while (size >= 72) {
      ctx.font = `${mastheadSpec.weight} ${size}px ${mastheadSpec.family}`;
      const charCount = Array.from(String(word || '')).length;
      const naturalWidth = measureTrackedWordWidth(ctx, word, 0);
      spacingPx = mastheadSpec.stretchToFit && charCount > 1
        ? Math.max(0, Math.round((maxWidth - naturalWidth) / (charCount - 1)))
        : Math.round(size * (mastheadSpec.letterSpacingEm || 0));
      width = measureTrackedWordWidth(ctx, word, spacingPx);
      const metrics = ctx.measureText(word);
      ascent = metrics.actualBoundingBoxAscent > 0 ? metrics.actualBoundingBoxAscent : Math.round(size * 0.72);
      descent = metrics.actualBoundingBoxDescent > 0 ? metrics.actualBoundingBoxDescent : Math.round(size * 0.08);
      if (width <= maxWidth && ascent <= maxCapHeight) break;
      size -= 4;
    }
    return { size, spacingPx, width, ascent, descent };
  }

  function drawTrackedMasthead(ctx, word, x, baselineY, fit, mastheadSpec, color, accentColor) {
    const chars = Array.from(String(word || ''));
    const highlightCount = Math.max(0, Math.min(chars.length, Number(mastheadSpec.highlightTailChars) || 0));
    const tailColor = mastheadSpec.highlightColor || accentColor || color;
    ctx.save();
    ctx.font = `${mastheadSpec.weight} ${fit.size}px ${mastheadSpec.family}`;
    ctx.textBaseline = 'alphabetic';
    let cursor = x;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillStyle = (highlightCount && i >= chars.length - highlightCount) ? tailColor : color;
      ctx.fillText(chars[i], cursor, baselineY);
      cursor += ctx.measureText(chars[i]).width + fit.spacingPx;
    }
    ctx.restore();
  }

  function buildCoverHeadlineTokens(headline, typo) {
    const DESIGN = globalThis.ENROOTONE_DESIGN;
    const raw = String(headline || '').replace(/\s+/g, ' ').trim();
    const isPureEnglish = typo?.script === 'english';
    const words = raw.split(/\s+/).filter(Boolean);
    const range = DESIGN?.pickHighlightRange ? DESIGN.pickHighlightRange(raw, 4) : null;

    return words.map((w, idx) => {
      const hasTeluguChars = /[\u0C00-\u0C7F]/.test(w);
      const isStatNum = /^(?:₹|Rs\.?)?\d[\d,.]*(?:%|Cr|Crore|Lakh|K|M|B|st|nd|rd|th)?[!?,.:;]?$/i.test(w);
      const displayWord = isPureEnglish ? w.toUpperCase() : w;
      return {
        text: displayWord,
        highlighted: Boolean(range && idx >= range.startIdx && idx <= range.endIdx),
        hasTelugu: hasTeluguChars,
        isStatNum
      };
    });
  }

  function tokenFontString(tok, fontSize, typo) {
    if (tok.hasTelugu) {
      return `800 ${fontSize}px "Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif`;
    }
    if (tok.isStatNum) {
      const numScale = typo?.script === 'english' ? Math.round(fontSize * 1.04) : fontSize;
      return `700 ${numScale}px ${typo?.number?.family || '"Oswald", "Inter", sans-serif'}`;
    }
    if (typo?.script === 'mixed') {
      return `800 ${fontSize}px "Inter", "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif`;
    }
    const spec = typo?.headline || { family: '"Newsreader", Georgia, serif', weight: 700 };
    return `${spec.weight} ${fontSize}px ${spec.family}`;
  }

  function layoutCoverHeadlineRuns(ctx, tokens, typo, maxWidth, opts = {}) {
    const isTeluguOrMixed = typo?.script !== 'english';
    const maxSize = opts.maxSize || (isTeluguOrMixed ? 58 : 54);
    const minSize = opts.minSize || 34;
    const maxLines = opts.maxLines || 4;
    const maxHeight = opts.maxHeight || 290;
    const lineHeightRatio = typo?.headline?.lineHeight || (isTeluguOrMixed ? 1.24 : 1.16);

    const buildForSize = (fSize) => {
      ctx.font = tokenFontString({ hasTelugu: isTeluguOrMixed, isStatNum: false }, fSize, typo);
      const spaceW = Math.max(ctx.measureText(' ').width, Math.round(fSize * 0.25));
      const lines = [];
      let cur = [];
      let curW = 0;

      for (const tok of tokens) {
        ctx.font = tokenFontString(tok, fSize, typo);
        const w = ctx.measureText(tok.text).width;
        const addW = cur.length === 0 ? w : spaceW + w;
        if (curW + addW > maxWidth && cur.length > 0) {
          lines.push({ tokens: cur, width: curW });
          cur = [{ ...tok, w }];
          curW = w;
        } else {
          cur.push({ ...tok, w });
          curW += addW;
        }
      }
      if (cur.length) lines.push({ tokens: cur, width: curW });
      const totalHeight = lines.length * Math.round(fSize * lineHeightRatio);
      return { size: fSize, lines, spaceW, lineHeightRatio, totalHeight };
    };

    let size = maxSize;
    let built = buildForSize(size);
    while (size > minSize && (built.lines.length > maxLines || built.totalHeight > maxHeight)) {
      size -= 2;
      built = buildForSize(size);
    }

    if (built.lines.length > maxLines) {
      built.lines = built.lines.slice(0, maxLines);
      const lastLine = built.lines[built.lines.length - 1];
      const lastTok = lastLine?.tokens?.[lastLine.tokens.length - 1];
      if (lastTok && !lastTok.text.endsWith('…')) {
        lastTok.text = `${lastTok.text.replace(/[.,;:!?-]+$/, '')}…`;
        ctx.font = tokenFontString(lastTok, built.size, typo);
        lastTok.w = ctx.measureText(lastTok.text).width;
        lastLine.width = lastLine.tokens.reduce((acc, t, idx) => acc + t.w + (idx > 0 ? built.spaceW : 0), 0);
      }
      built.totalHeight = built.lines.length * Math.round(built.size * lineHeightRatio);
    }
    return built;
  }

  function extractCoverDeckText(data) {
    const cleanHead = String(data?.headline || '').replace(/\s+/g, ' ').trim();
    const firstSlideBody = Array.isArray(data?.slides) ? String(data.slides[0]?.body || '') : '';
    const candidateRaw = String(data?.summary || '').trim() || firstSlideBody.split(/\n+/)[0] || '';
    const clean = candidateRaw.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 24) return '';
    if (clean === cleanHead || clean.includes(cleanHead) || cleanHead.includes(clean)) return '';
    const maxChars = 118;
    if (clean.length <= maxChars) return clean;
    const slice = clean.slice(0, maxChars + 1);
    const sentEnd = slice.match(/^([\s\S]{55,}?[.!?।॥])\s/);
    if (sentEnd) return sentEnd[1].trim();
    const wordEnd = slice.slice(0, maxChars).replace(/\s+\S*$/, '').trim();
    return wordEnd ? `${wordEnd}…` : `${clean.slice(0, maxChars - 1)}…`;
  }

  function layoutCoverDeck(ctx, deckText, typo, maxWidth) {
    if (!deckText) return { size: 0, lines: [], step: 0, totalHeight: 0 };
    const isTe = (typo?.supportingScript || typo?.script) !== 'english';
    const fontSize = isTe ? 27 : 26;
    const lineHeight = isTe ? 1.44 : 1.38;
    const step = Math.round(fontSize * lineHeight);
    ctx.save();
    ctx.font = `500 ${fontSize}px ${typo?.supporting?.family || '"Inter", sans-serif'}`;
    let wrapped = wrapParagraphs(ctx, deckText, maxWidth).map(item => item.text);
    if (wrapped.length > 2) {
      wrapped = wrapped.slice(0, 2);
      const last = wrapped[1].replace(/[.,;:!?…-]+$/, '').replace(/\s+\S*$/, '').trim();
      wrapped[1] = last ? `${last}…` : wrapped[1];
    }
    ctx.restore();
    return {
      size: fontSize,
      lines: wrapped,
      step,
      font: `500 ${fontSize}px ${typo?.supporting?.family || '"Inter", sans-serif'}`,
      totalHeight: wrapped.length * step
    };
  }

  function computeAdaptiveSlide1Layout(ctx, img, data, theme) {
    const padX = 56;
    const contentW = W - padX * 2; // 968px
    const { category, palette, typography } = theme;
    const typo = typography;

    // 1. Editorial brand mark + full-width Perandory category masthead
    const mastheadStartSize = category === 'EXCLUSIVE' ? 228 : 238;
    const maxCapHeight = 178;
    const mastheadFit = fitMastheadDisplay(ctx, category, typo.masthead, contentW, maxCapHeight, mastheadStartSize);
    const brandBaselineY = 50;
    const mastheadTop = 76;
    const mastheadBaselineY = mastheadTop + Math.round(mastheadFit.ascent);
    const mediaTop = mastheadBaselineY + Math.round(mastheadFit.descent) + 20;

    // 2. Build bolder Slide 1 headline + crisp optional lead deck first so lower zone fills cleanly
    const tokens = buildCoverHeadlineTokens(data.headline, typo);
    const headlineCharLen = String(data.headline || '').trim().length;
    const isShortHeadline = headlineCharLen <= 46;
    const isLongHeadline = headlineCharLen >= 74;
    const maxHeadSize = isShortHeadline
      ? (typo.script === 'english' ? 74 : 70)
      : (isLongHeadline ? (typo.script === 'english' ? 56 : 54) : (typo.script === 'english' ? 64 : 62));

    const deckText = extractCoverDeckText(data);
    const deckLayout = layoutCoverDeck(ctx, deckText, typo, contentW);
    const deckGap = deckLayout.totalHeight > 0 ? 16 : 0;

    const minMediaH = 540;
    const bottomSafeY = H - 46;
    const maxHeadBudget = Math.max(200, bottomSafeY - (mediaTop + minMediaH) - deckLayout.totalHeight - deckGap - 18);

    const layout = layoutCoverHeadlineRuns(ctx, tokens, typo, contentW, {
      maxSize: maxHeadSize,
      minSize: 38,
      maxLines: 4,
      maxHeight: maxHeadBudget
    });

    const totalTextH = layout.totalHeight + deckGap + deckLayout.totalHeight;
    const headlineTopY = bottomSafeY - totalTextH;

    // 3. Keep photograph aligned with masthead and headline inside editorial side margins (never slammed 0..1080)
    const hasPhoto = Boolean(img && img.width > 0 && img.height > 0);
    const imgRatio = hasPhoto ? (img.width / img.height) : (4 / 3);
    const mediaW = contentW;
    const mediaX = padX;
    const availMediaH = Math.max(520, (headlineTopY + (hasPhoto ? 28 : -28)) - mediaTop);
    const naturalFrameH = imgRatio >= 1.15
      ? Math.round(mediaW / Math.min(imgRatio, 1.65))
      : Math.round(mediaW * 0.68);
    const mediaH = hasPhoto
      ? Math.max(520, Math.min(availMediaH, Math.max(580, Math.min(690, naturalFrameH))))
      : Math.max(360, availMediaH);

    // Center artwork + headline gap cleanly inside vertical frame when shorter landscape image leaves breathing room
    const adjustedHeadTopY = hasPhoto
      ? Math.max(mediaTop + mediaH + 22, headlineTopY)
      : headlineTopY;

    return {
      padX,
      contentW,
      category,
      palette,
      typo,
      hasPhoto,
      brandBaselineY,
      mastheadFit,
      mastheadBaselineY,
      mastheadAlignedX: typo.masthead?.stretchToFit
        ? padX
        : (category === 'TRENDING' ? padX + Math.round((contentW - mastheadFit.width) / 2) : padX),
      mediaX,
      mediaY: mediaTop,
      mediaW,
      mediaH,
      headlineLayout: layout,
      headlineTopY: Math.min(adjustedHeadTopY, bottomSafeY - totalTextH),
      deckGap,
      deckLayout
    };
  }

  // Slide 1 Cover ONLY: Artist editorial full-bleed cover with Perandory masthead, suitable bottom fog, bold headline & deck
  function renderCleanWhiteCover(ctx, tpl, data, img, coverTheme = null) {
    const theme = coverTheme || resolveCoverCategoryTheme(data);
    const slot = computeAdaptiveSlide1Layout(ctx, img, data, theme);
    const { palette, typo } = slot;

    // 1. Clean editorial canvas background
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Top brand mark & edition label
    ctx.save();
    ctx.font = '700 21px Georgia, "Times New Roman", serif';
    ctx.fillStyle = palette.dark ? 'rgba(250,246,238,0.92)' : palette.ink;
    ctx.fillText('enrootone', slot.padX, slot.brandBaselineY);
    const wordW = ctx.measureText('enrootone').width;
    if (data.brandSuffix) {
      ctx.fillStyle = palette.accent;
      ctx.fillText('.', slot.padX + wordW + 1, slot.brandBaselineY);
      const dotW = ctx.measureText('.').width;
      ctx.font = `600 17px ${typo.supporting.family}`;
      ctx.fillStyle = palette.muted;
      ctx.fillText(data.brandSuffix, slot.padX + wordW + dotW + 2, slot.brandBaselineY);
    }
    const edition = String(data.kicker || 'TELUGU NEWS').trim().toUpperCase();
    if (edition) {
      ctx.font = '700 15px "Inter", "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillStyle = palette.muted;
      ctx.textAlign = 'right';
      ctx.fillText(edition, W - slot.padX, slot.brandBaselineY, 360);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    // 3. Edge-to-edge Perandory masthead with category accent on last 3 letters
    drawTrackedMasthead(
      ctx,
      slot.category,
      slot.mastheadAlignedX,
      slot.mastheadBaselineY,
      slot.mastheadFit,
      typo.masthead,
      palette.mastheadColor || palette.ink,
      palette.accent
    );

    // 4. Full-width elevated photograph (zero side margins) + subtle artist mist ONLY at top & bottom seam
    drawImageSlot(ctx, img, slot.mediaX, slot.mediaY, slot.mediaW, slot.mediaH, {
      ...tpl,
      photoPalette: [palette.bg, palette.surface, palette.accent],
      style: { ...tpl?.style, accent: palette.accent }
    }, 0);

    if (slot.hasPhoto) {
      // Subtle bottom mist across lower ~22% blending smoothly into reading canvas
      const mistH = Math.round(slot.mediaH * 0.22);
      const mistY = slot.mediaY + slot.mediaH - mistH;
      drawGradient(ctx, slot.mediaX, mistY, slot.mediaW, mistH, [
        [0, hexToRgba(palette.bg, 0)],
        [0.45, hexToRgba(palette.bg, 0.22)],
        [0.80, hexToRgba(palette.bg, 0.72)],
        [1, palette.bg]
      ]);
    }

    // 5. Bold commanding headline + crisp 1-2 line lead deck below photograph
    const hl = slot.headlineLayout;
    const step = Math.round(hl.size * hl.lineHeightRatio);
    const alignX = slot.padX;
    const baselineOffset = Math.round(hl.size * (typo.script === 'english' ? 0.84 : 0.90));

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    hl.lines.forEach((line, lIdx) => {
      let cursor = alignX;
      const baselineY = slot.headlineTopY + baselineOffset + lIdx * step;
      line.tokens.forEach((tok, tIdx) => {
        if (tIdx > 0) cursor += hl.spaceW;
        ctx.font = tokenFontString(tok, hl.size, typo);
        ctx.fillStyle = tok.highlighted ? palette.accent : palette.ink;
        ctx.fillText(tok.text, cursor, baselineY);
        cursor += tok.w;
      });
    });

    if (slot.deckLayout.lines.length > 0) {
      const deckStartY = slot.headlineTopY + hl.totalHeight + slot.deckGap + Math.round(slot.deckLayout.size * 0.88);
      ctx.font = slot.deckLayout.font;
      ctx.fillStyle = palette.muted;
      slot.deckLayout.lines.forEach((lineText, idx) => {
        ctx.fillText(lineText, alignX, deckStartY + idx * slot.deckLayout.step);
      });
    }
    ctx.restore();
  }

  const POSTURES = {
    'full-photo-cover': renderCleanWhiteCover,
    'photo-above-panel': renderCleanWhiteCover
  };

  function renderCarouselSlide(ctx, tpl, data, slide, slideIdx, totalSlides, slideImg, coverTheme = null) {
    if (slideIdx === 0) {
      renderCleanWhiteCover(ctx, tpl, data, slideImg, coverTheme);
      return;
    }

    // Pure clean #ffffff white across all continuation slides (Slides 2+)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const hasSlideImage = slideIdx === 1 && Boolean(slideImg) && !slide.textOnly;
    const bodyText = String(slide.body || data.summary || '').trim();
    const isTeluguSlide = /[\u0C00-\u0C7F]/.test(bodyText);
    const accent = '#b91c1c';
    const navyInk = '#0a111f';
    const bodySlate = '#1e293b';
    const mutedSlate = '#64748b';
    const ruleCol = '#e5e7eb';
    const marginX = 76;
    const contentW = W - marginX * 2; // 928px

    if (hasSlideImage) {
      const stripH = 380;
      drawImageSlot(ctx, slideImg, 0, 0, W, stripH, tpl, 0);
      drawGradient(ctx, 0, 0, W, 120, [
        [0, 'rgba(10,17,31,0.46)'],
        [1, 'rgba(10,17,31,0)']
      ]);
      drawGradient(ctx, 0, 300, W, stripH - 300, [
        [0, 'rgba(255,255,255,0)'],
        [0.55, 'rgba(255,255,255,0.65)'],
        [0.95, '#ffffff'],
        [1, '#ffffff']
      ]);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, stripH - 2, W, H - stripH + 2);
      drawMinimalBrandHeader(ctx, data, true, true);
    } else {
      drawMinimalBrandHeader(ctx, data, false, true);
    }

    const stageTop = hasSlideImage ? 385 : 128;
    const stageBottom = H - 112;
    const maxStageH = stageBottom - stageTop;
    const paras = bodyText.split(/\n+/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const lhLead = isTeluguSlide ? 1.44 : 1.36;
    const lhBody = isTeluguSlide ? 1.62 : 1.54;

    if (hasSlideImage && paras.length >= 2) {
      const leadText = paras[0];
      const restText = paras.slice(1).join('\n\n');
      let chosenSize = 26;
      let leadM = null;
      let restM = null;
      const divGap = 62;

      for (let trySize = 36; trySize >= 24; trySize -= 2) {
        leadM = measureBlockTop(ctx, leadText, contentW - 34, {
          size: Math.min(42, trySize + 5), min: trySize, maxLines: 10, weight: 800, lineHeight: lhLead
        });
        restM = measureBlockTop(ctx, restText, contentW, {
          size: trySize, min: trySize, maxLines: 20, weight: 500, lineHeight: lhBody, paraGapRatio: 0.48
        });
        chosenSize = trySize;
        if (leadM.totalHeight + divGap + restM.totalHeight <= maxStageH) break;
      }

      const blockH = leadM.totalHeight + divGap + restM.totalHeight;
      const startY = stageTop + Math.max(0, Math.round((maxStageH - blockH) * 0.44));

      ctx.fillStyle = accent;
      ctx.fillRect(marginX, startY + 4, 6, Math.max(40, leadM.height - 4));
      const leadR = drawBlockTop(ctx, leadText, marginX + 34, startY, contentW - 34, {
        size: Math.min(42, chosenSize + 5), min: chosenSize, maxLines: 10, maxHeight: leadM.height + 16, color: navyInk, weight: 800, lineHeight: lhLead
      });

      const lineY = leadR.bottomY + 26;
      ctx.fillStyle = ruleCol;
      ctx.fillRect(marginX, lineY, contentW, 1);

      const restY = lineY + 34;
      drawBlockTop(ctx, restText, marginX, restY, contentW, {
        size: chosenSize, min: 24, maxLines: 20, maxHeight: Math.max(100, stageBottom - restY), color: bodySlate, weight: 500, lineHeight: lhBody, paraGapRatio: 0.48
      });
    } else if (paras.length >= 2) {
      // Spacious pure white continuation: Medium 500 upper paragraphs + bold ExtraBold takeaway with left red bar
      const mainParas = paras.slice(0, -1).join('\n\n');
      const finalTakeaway = paras[paras.length - 1];
      let chosenSize = 26;
      let mainM = null;
      let takeM = null;
      const takeGap = 42;

      for (let trySize = 36; trySize >= 24; trySize -= 2) {
        mainM = measureBlockTop(ctx, mainParas, contentW, {
          size: trySize, min: trySize, maxLines: 20, weight: 500, lineHeight: lhBody, paraGapRatio: 0.52
        });
        takeM = measureBlockTop(ctx, finalTakeaway, contentW - 34, {
          size: trySize, min: trySize, maxLines: 10, weight: 800, lineHeight: lhLead
        });
        chosenSize = trySize;
        if (mainM.totalHeight + takeGap + takeM.totalHeight <= maxStageH) break;
      }

      const blockH = mainM.totalHeight + takeGap + takeM.totalHeight;
      const startY = stageTop + Math.max(0, Math.round((maxStageH - blockH) * 0.45));

      const mainR = drawBlockTop(ctx, mainParas, marginX, startY, contentW, {
        size: chosenSize, min: 24, maxLines: 20, maxHeight: mainM.height + 24, color: navyInk, weight: 500, lineHeight: lhBody, paraGapRatio: 0.52
      });

      const takeY = mainR.bottomY + takeGap - 6;
      ctx.fillStyle = accent;
      ctx.fillRect(marginX, takeY + 4, 6, Math.max(40, takeM.height - 4));
      drawBlockTop(ctx, finalTakeaway, marginX + 34, takeY, contentW - 34, {
        size: chosenSize, min: 24, maxLines: 10, maxHeight: Math.max(80, stageBottom - takeY), color: navyInk, weight: 800, lineHeight: lhLead
      });
    } else {
      const bM = measureBlockTop(ctx, bodyText, contentW - 34, {
        size: hasSlideImage ? 38 : 40, min: 26, maxLines: 20, maxHeight: maxStageH, weight: 500, lineHeight: lhBody, paraGapRatio: 0.50
      });
      const startY = stageTop + Math.max(0, Math.round((maxStageH - bM.totalHeight) * 0.44));
      ctx.fillStyle = accent;
      ctx.fillRect(marginX, startY + 4, 6, Math.min(bM.height - 4, 340));
      drawBlockTop(ctx, bodyText, marginX + 34, startY, contentW - 34, {
        size: bM.size, min: 26, maxLines: 20, maxHeight: maxStageH, color: navyInk, weight: 500, lineHeight: lhBody, paraGapRatio: 0.50
      });
    }

    // Restrained bottom caption / source line (Regular 400, zero bulky pills, zero slide count)
    const isLast = slideIdx === totalSlides - 1;
    ctx.save();
    if (isLast) {
      ctx.fillStyle = ruleCol;
      ctx.fillRect(marginX, H - 80, contentW, 1);
    }
    ctx.font = fontStack('sans', 400, 18, bodyText);
    ctx.fillStyle = mutedSlate;
    const leftCaption = isLast
      ? (slide.caption || `Source: ${data.source || 'EnrootOne Desk'}`)
      : String(data.kicker || (isTeluguSlide ? 'తెలంగాణ · ఆంధ్రప్రదేశ్' : 'INDIA DESK'));
    ctx.fillText(leftCaption, marginX, H - 42, 560);

    if (isLast) {
      ctx.textAlign = 'right';
      ctx.font = fontStack('sans', 700, 18, bodyText);
      ctx.fillStyle = accent;
      ctx.fillText(isTeluguSlide ? 'మీ అభిప్రాయం కామెంట్ చేయండి' : 'Share your take below', W - marginX, H - 42, 340);
    }
    ctx.restore();
  }

  async function renderToCanvas(canvas, tpl, data, slideIdx, totalSlides, slideObj) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const coverTheme = slideIdx === 0 ? resolveCoverCategoryTheme(data) : null;
    const targetUrl = slideIdx === 0
      ? data.imageUrl
      : (slideObj?.textOnly ? '' : (slideObj?.imageUrl || (slideObj?.imageTreatment === 'continuity' ? data.imageUrl : '')));
    if (!targetUrl) {
      renderCarouselSlide(ctx, tpl, data, slideObj, slideIdx, totalSlides, null, coverTheme);
      return { corsBlocked: false };
    }
    const { img, corsBlocked } = await loadImage(targetUrl);
    renderCarouselSlide(ctx, tpl, data, slideObj, slideIdx, totalSlides, img, coverTheme);
    return { corsBlocked };
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error('PNG encoding failed.'));
        resolve(blob);
      }, 'image/png');
    });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const { name, bytes } of files) {
      const nameBytes = encoder.encode(name);
      const crc = crc32(bytes);
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, bytes.length, true);
      lv.setUint32(22, bytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      local.set(nameBytes, 30);

      localParts.push(local, bytes);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, bytes.length, true);
      cv.setUint32(24, bytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);

      offset += local.length + bytes.length;
    }

    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  let sharedExportCanvas = null;
  function getExportCanvas() {
    if (!sharedExportCanvas) {
      sharedExportCanvas = document.createElement('canvas');
      sharedExportCanvas.width = W;
      sharedExportCanvas.height = H;
    }
    return sharedExportCanvas;
  }

  async function renderSlideBlob(tpl, data, slideIdx) {
    const offscreen = getExportCanvas();
    const total = 1 + data.slides.length;
    const slideObj = slideIdx === 0 ? null : data.slides[slideIdx - 1];
    const { corsBlocked } = await renderToCanvas(offscreen, tpl, data, slideIdx, total, slideObj);
    if (corsBlocked) {
      throw new Error('Remote image server blocks CORS export. Use a CORS-enabled URL or leave image empty for colored backdrop.');
    }
    return canvasToBlob(offscreen);
  }

  async function downloadSlide(tpl, data, slideIdx) {
    const blob = await renderSlideBlob(tpl, data, slideIdx);
    triggerBlobDownload(blob, `${tpl.id}-slide-${String(slideIdx + 1).padStart(2, '0')}.png`);
  }

  async function downloadCarouselZip(tpl, data, onProgress) {
    const total = 1 + data.slides.length;
    const files = [];
    for (let i = 0; i < total; i++) {
      if (onProgress) onProgress(i + 1, total);
      const blob = await renderSlideBlob(tpl, data, i);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      files.push({ name: `${tpl.id}-slide-${String(i + 1).padStart(2, '0')}.png`, bytes });
    }
    const zipBlob = buildZipBlob(files);
    triggerBlobDownload(zipBlob, `enrootone-${tpl.id}-carousel.zip`);
  }

  function createCarouselController(opts) {
    const { studioEl, titleEl, metaEl, statusEl, trackEl, editorsEl, onClose, onDataChange } = opts;
    let currentTpl = null;
    let data = normalizeData(parseQueryInput());
    const pendingSlideRepaints = new Set();
    let repaintRafId = 0;
    let studioRenderToken = 0;

    function notifyChange() {
      if (onDataChange) onDataChange(data, currentTpl);
    }

    function setStatus(msg, isError = false) {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.classList.toggle('error', isError);
    }

    function scheduleSlideRepaint(canvasIndex) {
      if (!currentTpl || !trackEl) return;
      notifyChange();
      pendingSlideRepaints.add(canvasIndex);
      if (repaintRafId) return;
      repaintRafId = requestAnimationFrame(async () => {
        repaintRafId = 0;
        if (!currentTpl || !trackEl) return;
        const canvases = trackEl.querySelectorAll('.slide-canvas');
        const total = 1 + data.slides.length;
        const indices = Array.from(pendingSlideRepaints);
        pendingSlideRepaints.clear();
        for (const i of indices) {
          if (canvases[i]) {
            await renderToCanvas(canvases[i], currentTpl, data, i, total, i === 0 ? null : data.slides[i - 1]);
          }
        }
      });
    }

    function addCounterField(container, inputEl, maxLen) {
      const wrap = document.createElement('div');
      wrap.className = 'field-with-counter';
      const counter = document.createElement('span');
      counter.className = 'char-counter';
      const updateCount = () => {
        const len = inputEl.value.length;
        counter.textContent = `${len}/${maxLen}`;
        counter.classList.toggle('at-limit', len >= maxLen);
      };
      inputEl.addEventListener('input', updateCount);
      updateCount();
      wrap.append(inputEl, counter);
      container.append(wrap);
    }

    function renderCoverEditor() {
      const row = document.createElement('div');
      row.className = 'slide-editor-row cover-editor-row';

      const head = document.createElement('div');
      head.className = 'slide-editor-head';
      const label = document.createElement('strong');
      label.textContent = 'Slide 01 · Cover';
      const hint = document.createElement('span');
      hint.className = 'cover-editor-hint';
      hint.textContent = 'Edits cover & shared header/footer';
      head.append(label, hint);

      const fields = document.createElement('div');
      fields.className = 'slide-editor-fields';

      const kickerInput = document.createElement('input');
      kickerInput.type = 'text';
      kickerInput.maxLength = LIMITS.kicker;
      kickerInput.value = data.kicker;
      kickerInput.placeholder = `Kicker (max ${LIMITS.kicker} chars)`;
      kickerInput.addEventListener('input', () => {
        data.kicker = clampText(kickerInput.value, LIMITS.kicker);
        scheduleSlideRepaint(0);
      });
      addCounterField(fields, kickerInput, LIMITS.kicker);

      const headInput = document.createElement('textarea');
      headInput.rows = 2;
      headInput.maxLength = LIMITS.headline;
      headInput.value = data.headline;
      headInput.placeholder = `Headline (max ${LIMITS.headline} chars)`;
      headInput.addEventListener('input', () => {
        data.headline = clampText(headInput.value, LIMITS.headline);
        scheduleSlideRepaint(0);
      });
      addCounterField(fields, headInput, LIMITS.headline);

      const sumInput = document.createElement('textarea');
      sumInput.rows = 2;
      sumInput.maxLength = LIMITS.summary;
      sumInput.value = data.summary;
      sumInput.placeholder = `Summary (max ${LIMITS.summary} chars)`;
      sumInput.addEventListener('input', () => {
        data.summary = clampText(sumInput.value, LIMITS.summary);
        scheduleSlideRepaint(0);
      });
      addCounterField(fields, sumInput, LIMITS.summary);

      const coverImgInput = document.createElement('input');
      coverImgInput.type = 'url';
      coverImgInput.value = data.imageUrl || '';
      coverImgInput.placeholder = 'Cover image URL (leave blank for colored backdrop)';
      coverImgInput.addEventListener('change', () => {
        data.imageUrl = coverImgInput.value.trim();
        renderStudio();
        notifyChange();
      });
      fields.append(coverImgInput);

      const srcInput = document.createElement('input');
      srcInput.type = 'text';
      srcInput.maxLength = LIMITS.source;
      srcInput.value = data.source;
      srcInput.placeholder = `Source / Brand (max ${LIMITS.source} chars)`;
      srcInput.addEventListener('input', () => {
        data.source = clampText(srcInput.value, LIMITS.source);
        scheduleSlideRepaint(0);
      });
      addCounterField(fields, srcInput, LIMITS.source);

      const metaInput = document.createElement('input');
      metaInput.type = 'text';
      metaInput.maxLength = LIMITS.meta;
      metaInput.value = data.meta;
      metaInput.placeholder = `Footer meta (max ${LIMITS.meta} chars)`;
      metaInput.addEventListener('input', () => {
        data.meta = clampText(metaInput.value, LIMITS.meta);
        scheduleSlideRepaint(0);
      });
      addCounterField(fields, metaInput, LIMITS.meta);

      if (currentTpl?.posture === 'data-explainer-blocks') {
        const statInput = document.createElement('input');
        statInput.type = 'text';
        statInput.maxLength = LIMITS.statValue;
        statInput.value = data.statValue;
        statInput.placeholder = `Stat value (max ${LIMITS.statValue} chars)`;
        statInput.addEventListener('input', () => {
          data.statValue = clampText(statInput.value, LIMITS.statValue);
          scheduleSlideRepaint(0);
        });
        addCounterField(fields, statInput, LIMITS.statValue);
      } else if (currentTpl?.posture === 'sports-score-cover') {
        const scoreInput = document.createElement('input');
        scoreInput.type = 'text';
        scoreInput.maxLength = LIMITS.score;
        scoreInput.value = data.score;
        scoreInput.placeholder = `Score pill (max ${LIMITS.score} chars)`;
        scoreInput.addEventListener('input', () => {
          data.score = clampText(scoreInput.value, LIMITS.score);
          scheduleSlideRepaint(0);
        });
        addCounterField(fields, scoreInput, LIMITS.score);
      }

      row.append(head, fields);
      return row;
    }

    function renderEditors() {
      if (!editorsEl) return;
      editorsEl.innerHTML = '';
      editorsEl.append(renderCoverEditor());
      data.slides.forEach((slide, idx) => {
        const row = document.createElement('div');
        row.className = 'slide-editor-row';

        const head = document.createElement('div');
        head.className = 'slide-editor-head';
        const label = document.createElement('strong');
        label.textContent = `Slide ${String(idx + 2).padStart(2, '0')}`;

        const headControls = document.createElement('div');
        headControls.className = 'slide-editor-controls';

        const moveLeftBtn = document.createElement('button');
        moveLeftBtn.type = 'button';
        moveLeftBtn.className = 'mini-btn';
        moveLeftBtn.textContent = '←';
        moveLeftBtn.title = 'Move slide earlier';
        moveLeftBtn.disabled = idx === 0;
        moveLeftBtn.addEventListener('click', () => {
          const prev = data.slides[idx - 1];
          data.slides[idx - 1] = slide;
          data.slides[idx] = prev;
          renderStudio();
          notifyChange();
        });

        const moveRightBtn = document.createElement('button');
        moveRightBtn.type = 'button';
        moveRightBtn.className = 'mini-btn';
        moveRightBtn.textContent = '→';
        moveRightBtn.title = 'Move slide later';
        moveRightBtn.disabled = idx === data.slides.length - 1;
        moveRightBtn.addEventListener('click', () => {
          const next = data.slides[idx + 1];
          data.slides[idx + 1] = slide;
          data.slides[idx] = next;
          renderStudio();
          notifyChange();
        });

        const typeSelect = document.createElement('select');
        typeSelect.className = 'slide-type-select';
        [['point', 'Key Point'], ['quote', 'Quote'], ['stat', 'Stat'], ['photo', 'Photo'], ['full-story', 'Full Story'], ['cta', 'CTA']].forEach(([val, text]) => {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = text;
          if (slide.type === val) opt.selected = true;
          typeSelect.append(opt);
        });
        typeSelect.addEventListener('change', () => {
          slide.type = typeSelect.value;
          if (slide.type === 'stat' && !slide.metric) slide.metric = '00%';
          if (slide.type === 'full-story' && !slide.title) slide.title = 'FULL STORY';
          renderStudio();
          notifyChange();
        });

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'mini-btn danger';
        removeBtn.textContent = 'Remove';
        removeBtn.disabled = data.slides.length <= 1;
        removeBtn.addEventListener('click', () => {
          data.slides.splice(idx, 1);
          renderStudio();
          notifyChange();
        });
        headControls.append(moveLeftBtn, moveRightBtn, typeSelect, removeBtn);
        head.append(label, headControls);

        const fields = document.createElement('div');
        fields.className = 'slide-editor-fields';

        const titleInput = document.createElement('input');
        titleInput.type = 'text';
        titleInput.maxLength = LIMITS.slideTitle;
        titleInput.value = slide.title;
        titleInput.placeholder = `Title (max ${LIMITS.slideTitle} chars)`;
        titleInput.addEventListener('input', () => {
          slide.title = clampText(titleInput.value, LIMITS.slideTitle);
          scheduleSlideRepaint(idx + 1);
        });
        addCounterField(fields, titleInput, LIMITS.slideTitle);

        if (slide.type === 'stat') {
          const metricInput = document.createElement('input');
          metricInput.type = 'text';
          metricInput.maxLength = LIMITS.slideMetric;
          metricInput.value = slide.metric;
          metricInput.placeholder = `Metric (max ${LIMITS.slideMetric} chars)`;
          metricInput.addEventListener('input', () => {
            slide.metric = clampText(metricInput.value, LIMITS.slideMetric);
            scheduleSlideRepaint(idx + 1);
          });
          addCounterField(fields, metricInput, LIMITS.slideMetric);
        }

        const imgInput = document.createElement('input');
        imgInput.type = 'url';
        imgInput.value = slide.imageUrl || '';
        imgInput.placeholder = 'Optional slide image URL (auto-falls back to text if empty)';
        imgInput.disabled = Boolean(slide.textOnly);
        imgInput.addEventListener('change', () => {
          slide.imageUrl = imgInput.value.trim();
          scheduleSlideRepaint(idx + 1);
        });
        fields.append(imgInput);

        const textOnlyLabel = document.createElement('label');
        textOnlyLabel.className = 'slide-text-only-toggle';
        const textOnlyCheck = document.createElement('input');
        textOnlyCheck.type = 'checkbox';
        textOnlyCheck.checked = Boolean(slide.textOnly);
        textOnlyCheck.addEventListener('change', () => {
          slide.textOnly = textOnlyCheck.checked;
          imgInput.disabled = slide.textOnly;
          scheduleSlideRepaint(idx + 1);
        });
        textOnlyLabel.append(textOnlyCheck, document.createTextNode(' Text only (hide image on this slide)'));
        fields.append(textOnlyLabel);

        const maxBodyLen = slide.type === 'full-story' ? LIMITS.fullStoryBody : LIMITS.slideBody;
        const bodyInput = document.createElement('textarea');
        bodyInput.rows = slide.type === 'full-story' ? 6 : 4;
        bodyInput.maxLength = maxBodyLen;
        bodyInput.value = slide.body;
        bodyInput.placeholder = `Body text (max ${maxBodyLen} chars)`;
        bodyInput.addEventListener('input', () => {
          slide.body = clampText(bodyInput.value, maxBodyLen, slide.type === 'full-story');
          scheduleSlideRepaint(idx + 1);
        });
        addCounterField(fields, bodyInput, maxBodyLen);

        if (slide.type === 'quote' || slide.type === 'cta' || slide.type === 'full-story') {
          const capInput = document.createElement('input');
          capInput.type = 'text';
          capInput.maxLength = LIMITS.slideCaption;
          capInput.value = slide.caption || '';
          capInput.placeholder = `Attribution / handle (max ${LIMITS.slideCaption} chars)`;
          capInput.addEventListener('input', () => {
            slide.caption = clampText(capInput.value, LIMITS.slideCaption);
            scheduleSlideRepaint(idx + 1);
          });
          addCounterField(fields, capInput, LIMITS.slideCaption);
        }

        row.append(head, fields);
        editorsEl.append(row);
      });
    }

    async function renderStudio() {
      if (!currentTpl || !trackEl) return;
      const myToken = ++studioRenderToken;
      if (studioEl) studioEl.hidden = false;
      const total = 1 + data.slides.length;
      if (titleEl) titleEl.textContent = `${currentTpl.number} · ${currentTpl.name}`;
      if (metaEl) metaEl.textContent = `Use for: ${currentTpl.useFor || currentTpl.postureLabel} · ${total} slides (${W} × ${H} PNG)`;

      trackEl.innerHTML = '';
      const canvasesToPaint = [];
      for (let idx = 0; idx < total; idx++) {
        const slideObj = idx === 0 ? null : data.slides[idx - 1];
        const card = document.createElement('div');
        card.className = 'slide-card';

        const head = document.createElement('div');
        head.className = 'slide-card-head';
        const span = document.createElement('span');
        span.textContent = idx === 0 ? 'SLIDE 01 · COVER' : `SLIDE ${String(idx + 1).padStart(2, '0')} · ${slideObj.type.toUpperCase()}`;

        const dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'mini-btn';
        dl.textContent = 'Download PNG';
        dl.addEventListener('click', async () => {
          try {
            setStatus(`Exporting slide ${idx + 1}…`);
            await downloadSlide(currentTpl, data, idx);
            setStatus(`Downloaded ${currentTpl.id}-slide-${String(idx + 1).padStart(2, '0')}.png`);
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        head.append(span, dl);

        const canvas = document.createElement('canvas');
        canvas.className = 'slide-canvas';
        canvas.width = 540;
        canvas.height = 675;
        card.append(head, canvas);
        trackEl.append(card);
        canvasesToPaint.push({ canvas, idx, slideObj });
      }

      renderEditors();

      let anyCors = false;
      for (const { canvas, idx, slideObj } of canvasesToPaint) {
        if (myToken !== studioRenderToken) return;
        const { corsBlocked } = await renderToCanvas(canvas, currentTpl, data, idx, total, slideObj);
        if (corsBlocked) anyCors = true;
      }

      if (myToken !== studioRenderToken) return;
      setStatus(
        anyCors
          ? 'Preview rendered. Remote image blocks CORS export — use a CORS-enabled URL for PNG downloads.'
          : `${total} slides ready at 1080 × 1350.`,
        anyCors
      );
    }

    function open(tpl) {
      currentTpl = tpl;
      renderStudio();
      if (studioEl) studioEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function addSlide(type) {
      const presets = {
        point: { type: 'point', title: 'Key Point', body: 'Add a clear point supported directly by the report.' },
        quote: { type: 'quote', title: 'Direct Quote', body: '“Short impactful statement with clear source attribution.”', caption: data.source },
        stat: { type: 'stat', title: 'By The Numbers', metric: '82%', body: 'Concise explanation of what this figure measures.' },
        photo: { type: 'photo', title: 'Visual Context', body: 'Brief caption anchored to this visual slide.', imageUrl: '' },
        'full-story': { type: 'full-story', title: 'Full Story', body: data.summary, caption: `SOURCE · ${data.source}` },
        cta: { type: 'cta', title: 'Read Full Brief', body: 'Save or follow the desk for verified follow-up coverage.', caption: data.source }
      };
      const entry = presets[type] || presets.point;
      const maxBody = entry.type === 'full-story' ? LIMITS.fullStoryBody : LIMITS.slideBody;
      const inheritedImage = String(data.imageUrl || '').trim();
      data.slides.push({
        type: entry.type,
        title: clampText(entry.title, LIMITS.slideTitle),
        body: clampText(entry.body, maxBody, entry.type === 'full-story'),
        metric: clampText(entry.metric || '', LIMITS.slideMetric),
        caption: clampText(entry.caption || '', LIMITS.slideCaption),
        imageUrl: inheritedImage,
        imageTreatment: inheritedImage ? 'continuity' : '',
        textOnly: inheritedImage ? false : entry.type !== 'photo'
      });
      renderStudio();
      notifyChange();
    }

    async function downloadAll() {
      if (!currentTpl) return;
      try {
        await downloadCarouselZip(currentTpl, data, (i, total) => {
          setStatus(`Packaging slide ${i} of ${total} into ZIP…`);
        });
        setStatus(`Downloaded enrootone-${currentTpl.id}-carousel.zip (${1 + data.slides.length} PNG slides).`);
      } catch (err) {
        setStatus(err.message, true);
      }
    }

    function setData(nextInput, { render = true } = {}) {
      data = normalizeData(nextInput);
      if (render && currentTpl) renderStudio();
      return data;
    }

    function close() {
      currentTpl = null;
      if (studioEl) studioEl.hidden = true;
      if (onClose) onClose();
    }

    return { open, addSlide, downloadAll, setData, close, getData: () => data, getCurrent: () => currentTpl };
  }

  window.ENROOTONE_ENGINE = {
    W,
    H,
    LIMITS,
    DEFAULT_DATA,
    clampText,
    parseQueryInput,
    normalizeData,
    loadImage,
    clearImageCache,
    renderToCanvas,
    downloadSlide,
    downloadCarouselZip,
    createCarouselController
  };
  window.PRESSROOM_ENGINE = window.ENROOTONE_ENGINE;
})();

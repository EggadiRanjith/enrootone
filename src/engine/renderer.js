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
    for (const key of ['imageUrl', 'imageCredit', 'kicker', 'headline', 'summary', 'source', 'meta', 'cta', 'score', 'statValue', 'statLabel']) {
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
    const slidesRaw = Array.isArray(merged.slides) && merged.slides.length ? merged.slides : DEFAULT_DATA.slides;
    return {
      brandBadge: clampText(merged.brandBadge || 'ENROOTONE', 28),
      brandSuffix: clampText(merged.brandSuffix || '', 24),
      imageUrl: String(merged.imageUrl || '').trim(),
      imageCredit: clampText(merged.imageCredit || '', LIMITS.imageCredit),
      kicker: clampText(merged.kicker || DEFAULT_DATA.kicker, LIMITS.kicker),
      headline: clampText(merged.headline || DEFAULT_DATA.headline, LIMITS.headline),
      summary: clampText(merged.summary || DEFAULT_DATA.summary, LIMITS.summary),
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

  // EnrootOne 3-tier Telugu editorial hierarchy:
  // Headline (weight >= 700, large) -> Anek Telugu ExtraBold 800
  // Subhead / Lead (weight 500..700) -> Hind Guntur SemiBold 600
  // Reading Description (weight <= 400) -> Mandali Regular 400
  function fontStack(fontType, weight, size) {
    const numW = Number(weight) || 400;
    if (fontType === 'ui' || fontType === 'metric') {
      return `${numW} ${size}px "Inter", "Plus Jakarta Sans", "Hind Guntur", sans-serif`;
    }
    if (numW >= 800 || (numW >= 700 && Number(size) >= 44)) {
      const headlineW = numW >= 800 ? 800 : 800;
      return `${headlineW} ${size}px "Anek Telugu", "Inter", "Hind Guntur", "Noto Sans Telugu", ${fontType === 'serif' ? '"Newsreader", Georgia, serif' : 'sans-serif'}`;
    }
    if (numW >= 500) {
      const subW = numW >= 700 ? 700 : (numW >= 600 ? 600 : 500);
      return `${subW} ${size}px "Hind Guntur", "Inter", "Noto Sans Telugu", ${fontType === 'serif' ? '"Newsreader", Georgia, serif' : 'sans-serif'}`;
    }
    return `400 ${size}px "Mandali", "Hind Guntur", "Noto Sans Telugu", "Nirmala UI", ${fontType === 'serif' ? 'Georgia, serif' : 'sans-serif'}`;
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
      const ratioDiff = Math.max(imgRatio / boxRatio, boxRatio / imgRatio);

      if (ratioDiff > 1.42) {
        // Aspect ratio differs significantly: blurred atmospheric fill + centered full photo (zero cropping)
        ctx.save();
        const coverScale = Math.max(w / img.width, h / img.height);
        const cw = img.width * coverScale;
        const ch = img.height * coverScale;
        if ('filter' in ctx) ctx.filter = 'blur(24px) brightness(0.62)';
        ctx.drawImage(img, x + (w - cw) / 2, y + (h - ch) / 2, cw, ch);
        ctx.restore();
        if (!('filter' in ctx)) {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(x, y, w, h);
        }
        const fitScale = Math.min(w / img.width, h / img.height);
        const fw = img.width * fitScale;
        const fh = img.height * fitScale;
        ctx.drawImage(img, x + (w - fw) / 2, y + (h - fh) / 2, fw, fh);
      } else {
        // Similar aspect ratio: smart cover crop biased upward (0.24) so heads/faces stay framed
        const scale = Math.max(w / img.width, h / img.height);
        const sw = w / scale;
        const sh = h / scale;
        const sx = (img.width - sw) / 2;
        const sy = imgRatio < boxRatio ? (img.height - sh) * 0.24 : (img.height - sh) / 2;
        ctx.drawImage(img, sx, Math.max(0, sy), sw, sh, x, y, w, h);
      }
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

    let current = size;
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
      ctx.font = fontStack(font, weight, current);
      items = wrapParagraphs(ctx, value, width);
      totalH = calcHeight(items, current);
      if (items.length <= maxLines && totalH <= maxHeight) break;
      current -= 2;
    }

    ctx.font = fontStack(font, weight, current);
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
    ctx.font = fontStack(font, weight, layout.size);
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
      ctx.font = fontStack(font, weight, size);
      if (ctx.measureText(textVal).width <= maxWidth) break;
      size -= 4;
    }
    ctx.font = fontStack(font, weight, size);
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

    // Bottom right source credit
    const src = String(data.source || '').trim();
    if (src) {
      ctx.textAlign = 'right';
      ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillStyle = botRightMuted;
      ctx.fillText(`Source: ${src}`, W - SAFE_R, H - 43, 420);
      ctx.textAlign = 'left';
    }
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
      if (data.source) {
        ctx.textAlign = 'right';
        ctx.fillText(String(data.source), x + w - innerPadX, y + h - 20, Math.round(w * 0.45));
        ctx.textAlign = 'left';
      }
    }
    ctx.restore();
  }

  // Studio-Grade Full-Bleed Stage Engines (safe text margins: SAFE_L=76, SAFE_R=60, SAFE_W=944)
  const POSTURES = {
    'full-photo-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const centered = v % 3 === 2;
      const xPos = centered ? W / 2 : SAFE_L;
      const align = centered ? 'center' : 'left';

      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 78, min: 42, maxLines: 4, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 16, { size: 33, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });

      const sumTop = (FOOTER_Y - 26) - sumM.totalHeight;
      const headTop = sumTop - 22 - headM.totalHeight;
      const kickerTop = headTop - 58; // Guaranteed 18px clean gap below kicker box [kickerTop..kickerTop+40]

      drawImageSlot(ctx, img, 0, 0, W, H, tpl, 0);
      const gradTopRatio = Math.max(0.24, (kickerTop - 190) / H);
      drawGradient(ctx, 0, 0, W, H, [
        [0, 'rgba(8,10,14,0.58)'],
        [0.14, 'rgba(8,10,14,0.12)'],
        [gradTopRatio, 'rgba(8,10,14,0.22)'],
        [Math.min(0.75, gradTopRatio + 0.24), 'rgba(8,10,14,0.9)'],
        [1, 'rgba(8,10,14,0.98)']
      ]);

      if (!centered) {
        ctx.fillStyle = s.accent;
        ctx.fillRect(SAFE_L, kickerTop - 16, 78, 5);
        drawKickerBadgeTop(ctx, data.kicker, SAFE_L, kickerTop, tpl, true);
      } else {
        ctx.fillStyle = s.accent;
        ctx.fillRect(W / 2 - 42, kickerTop - 14, 84, 5);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 19px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(clampText(data.kicker, LIMITS.kicker).toUpperCase(), W / 2, kickerTop + 26);
        ctx.textAlign = 'left';
      }

      drawBlockTop(ctx, data.headline, xPos, headTop, SAFE_W, {
        size: headM.size, min: 42, maxLines: 4, color: '#ffffff', font: s.font, align, shadow: true, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, xPos, sumTop, SAFE_W - 16, {
        size: sumM.size, min: 22, maxLines: 3, color: 'rgba(255,255,255,0.9)', weight: 400, lineHeight: 1.42, align, shadow: true
      });
      return { darkSurface: true };
    },

    'photo-above-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkPanel = Boolean(s.dark);
      const panelInk = darkPanel ? '#ffffff' : s.ink;
      const panelMuted = darkPanel ? 'rgba(255,255,255,0.82)' : s.muted;

      // Measure MAX typography bottom-up so image + text fill 100% cleanly without clipping or blank margins
      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 70, min: 38, maxLines: 3, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 8, { size: 32, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const textSectionH = 26 + 40 + 20 + headM.totalHeight + 18 + sumM.totalHeight + 24;
      const photoH = Math.max(460, Math.min(780, FOOTER_Y - textSectionH));

      drawPaperGridBackdrop(ctx, s, darkPanel);
      drawImageSlot(ctx, img, 0, 0, W, photoH, tpl, 0);
      const panelBg = darkPanel ? (s.bg || '#0d1424') : (s.bg || '#fbf4ea');
      drawGradient(ctx, 0, 0, W, photoH, [
        [0, 'rgba(8,10,14,0.58)'],
        [0.18, 'rgba(8,10,14,0.06)'],
        [0.72, 'rgba(8,10,14,0.04)'],
        [1, panelBg]
      ]);

      ctx.fillStyle = s.accent;
      ctx.fillRect(SAFE_L, photoH + 10, 82, 5);
      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, photoH + 26, tpl, darkPanel);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 20, SAFE_W, {
        size: headM.size, min: 38, maxLines: 3, color: panelInk, font: s.font, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 18, SAFE_W - 8, {
        size: sumM.size, min: 22, maxLines: 3, color: panelMuted, weight: 400, lineHeight: 1.42
      });
      return { darkSurface: true, darkFooter: !darkPanel };
    },

    'dark-masthead-photo'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;
      const borderCol = darkMode ? hexToRgba(s.accent, 0.35) : 'rgba(20,24,20,0.14)';

      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 70, min: 38, maxLines: 3, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 10, { size: 32, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const textNeed = 26 + 40 + 20 + headM.totalHeight + 18 + sumM.totalHeight + 24;
      const photoY = HEADER_H + 22;
      const photoH = Math.max(420, FOOTER_Y - photoY - textNeed);

      drawImageSlot(ctx, img, SAFE_L, photoY, SAFE_W, photoH, tpl, 16);
      roundedRect(ctx, SAFE_L, photoY, SAFE_W, photoH, 16, null, borderCol, 2);

      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, photoY + photoH + 26, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 20, SAFE_W, {
        size: headM.size, min: 38, maxLines: 3, color: ink, font: s.font, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 18, SAFE_W - 10, {
        size: sumM.size, min: 22, maxLines: 3, color: muted, weight: 400, lineHeight: 1.42
      });
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'type-first-image-below'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      drawPaperGridBackdrop(ctx, s, darkMode);

      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.8)' : s.muted;
      const cardBorder = darkMode ? (s.line || 'rgba(255,255,255,0.14)') : (s.line || '#e2ddd1');

      ctx.fillStyle = s.accent;
      ctx.fillRect(SAFE_L, HEADER_H + 20, 92, 6);
      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, HEADER_H + 38, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 20, SAFE_W, {
        size: 78, min: 42, maxLines: 4, color: ink, font: s.font, lineHeight: 1.15
      });
      const sumR = drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 20, SAFE_W - 10, {
        size: 34, min: 22, maxLines: 4, color: muted, weight: 400, lineHeight: 1.44
      });

      const areaTop = sumR.bottomY + 26;
      const areaH = (FOOTER_Y - 22) - areaTop;
      if (img && areaH >= 240) {
        drawImageSlot(ctx, img, SAFE_L, areaTop, SAFE_W, areaH, tpl, 16);
        roundedRect(ctx, SAFE_L, areaTop, SAFE_W, areaH, 16, null, cardBorder, 1.5);
      } else if (areaH >= 150) {
        const leadPreview = (data.slides[0]?.body || data.summary || '').split(/\n+/)[0].trim();
        drawFullEditorialCard(ctx, SAFE_L, areaTop, SAFE_W, areaH, 'KEY HIGHLIGHT', leadPreview, tpl, data, darkMode, ink, muted);
      }
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'ticker-band'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;

      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 70, min: 38, maxLines: 3, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 10, { size: 32, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const bandH = 66;
      const textNeed = bandH + 26 + headM.totalHeight + 18 + sumM.totalHeight + 24;
      const photoH = Math.max(440, FOOTER_Y - textNeed);

      drawImageSlot(ctx, img, 0, 0, W, photoH, tpl, 0);
      drawGradient(ctx, 0, 0, W, photoH, [
        [0, 'rgba(8,10,14,0.58)'],
        [0.22, 'rgba(8,10,14,0.08)'],
        [1, 'rgba(8,10,14,0.32)']
      ]);

      const bandY = photoH;
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, bandY, W, bandH);
      ctx.fillStyle = s.accentInk;
      ctx.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`${clampText(data.kicker, LIMITS.kicker).toUpperCase()}  ·  LIVE NEWSROOM WIRE`, SAFE_L, bandY + 41);

      const headR = drawBlockTop(ctx, data.headline, SAFE_L, bandY + bandH + 24, SAFE_W, {
        size: headM.size, min: 38, maxLines: 3, color: ink, font: s.font, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 18, SAFE_W - 10, {
        size: sumM.size, min: 22, maxLines: 3, color: muted, weight: 400, lineHeight: 1.42
      });
      return { darkSurface: true, darkFooter: !darkMode };
    },

    'side-accent-report'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;

      ctx.fillStyle = s.accent;
      ctx.fillRect(0, 0, 16, H);

      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, HEADER_H + 34, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 22, SAFE_W, {
        size: 74, min: 40, maxLines: 4, color: ink, font: s.font, lineHeight: 1.15
      });
      const sumR = drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 20, SAFE_W - 10, {
        size: 32, min: 22, maxLines: 3, color: muted, weight: 400, lineHeight: 1.42
      });

      const areaTop = sumR.bottomY + 26;
      const areaH = (FOOTER_Y - 22) - areaTop;
      if (img && areaH >= 240) {
        drawImageSlot(ctx, img, SAFE_L, areaTop, SAFE_W, areaH, tpl, 16);
      } else if (areaH >= 150) {
        const excerpt = (data.slides[0]?.body || data.summary).split(/\n+/)[0].trim();
        drawFullEditorialCard(ctx, SAFE_L, areaTop, SAFE_W, areaH, 'DISPATCH BRIEF', excerpt, tpl, data, darkMode, ink, muted);
      }
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'split-photo-left'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      const splitW = 410;
      drawPaperGridBackdrop(ctx, s, darkMode);

      drawImageSlot(ctx, img, 0, 0, splitW, H, tpl, 0);
      drawGradient(ctx, 0, 0, splitW, H, [
        [0, 'rgba(8,10,14,0.56)'],
        [0.2, 'rgba(8,10,14,0.08)'],
        [0.8, 'rgba(8,10,14,0.08)'],
        [1, 'rgba(8,10,14,0.6)']
      ]);
      ctx.fillStyle = s.accent;
      ctx.fillRect(splitW, 0, 8, H);

      const rightX = splitW + 44;
      const rightW = W - rightX - SAFE_R;
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;

      const kickerR = drawKickerBadgeTop(ctx, data.kicker, rightX, HEADER_H + 34, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, rightX, kickerR.bottomY + 22, rightW, {
        size: 62, min: 34, maxLines: 5, color: ink, font: s.font, lineHeight: 1.18
      });
      const sumR = drawBlockTop(ctx, data.summary, rightX, headR.bottomY + 20, rightW, {
        size: 29, min: 21, maxLines: 4, color: muted, weight: 400, lineHeight: 1.42
      });

      const areaTop = sumR.bottomY + 26;
      const areaH = (FOOTER_Y - 22) - areaTop;
      const coverCallout = (data.slides[0]?.body || '').split(/\n+/)[1] || data.slides[0]?.body || data.summary;
      if (coverCallout && areaH >= 150) {
        drawFullEditorialCard(ctx, rightX, areaTop, rightW, areaH, 'KEY TAKEAWAY', coverCallout, tpl, data, darkMode, ink, muted);
      }
      return { darkSurface: darkMode, darkHeaderLeft: true, darkFooter: !darkMode };
    },

    'public-service-card'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = Boolean(s.dark);
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.8)' : s.muted;

      const banY = HEADER_H + 22;
      roundedRect(ctx, SAFE_L, banY, SAFE_W, 84, 14, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.font = '800 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('PUBLIC UTILITY BRIEFING', SAFE_L + 28, banY + 32);
      ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`${clampText(data.kicker, LIMITS.kicker).toUpperCase()}  ·  ${data.source}`, SAFE_L + 28, banY + 64, SAFE_W - 56);

      const headR = drawBlockTop(ctx, data.headline, SAFE_L, banY + 106, SAFE_W, {
        size: 70, min: 38, maxLines: 3, color: ink, font: s.font, lineHeight: 1.15
      });
      const sumR = drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 18, SAFE_W - 10, {
        size: 31, min: 21, maxLines: 3, color: muted, weight: 400, lineHeight: 1.42
      });

      const areaTop = sumR.bottomY + 24;
      const areaH = (FOOTER_Y - 22) - areaTop;
      if (img && areaH >= 240) {
        drawImageSlot(ctx, img, SAFE_L, areaTop, SAFE_W, areaH, tpl, 16);
      } else if (areaH >= 150) {
        const keyBody = (data.slides[0]?.body || data.summary).split(/\n+/)[0].trim();
        drawFullEditorialCard(ctx, SAFE_L, areaTop, SAFE_W, areaH, 'CITIZEN SUMMARY', keyBody, tpl, data, darkMode, ink, muted);
      }
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'data-explainer-blocks'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = s.dark !== false;
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;

      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, HEADER_H + 28, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 18, SAFE_W, {
        size: 66, min: 38, maxLines: 3, color: ink, font: s.font, lineHeight: 1.15
      });
      const sumR = drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 16, SAFE_W - 10, {
        size: 30, min: 21, maxLines: 2, color: muted, weight: 400, lineHeight: 1.4
      });

      const kpiY = sumR.bottomY + 24;
      const kpiH = 208;
      roundedRect(ctx, SAFE_L, kpiY, SAFE_W, kpiH, 16, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.font = '800 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(data.statLabel, SAFE_L + 32, kpiY + 46, 330);
      drawFittedMetric(ctx, data.statValue, SAFE_L + 32, kpiY + 158, 330, {
        maxSize: 108, minSize: 50, font: s.font, weight: 700, color: s.accentInk
      });
      ctx.fillStyle = hexToRgba(s.accentInk, 0.25);
      ctx.fillRect(SAFE_L + 390, kpiY + 28, 2, 152);
      drawBlockTop(ctx, (data.slides[0]?.body || data.summary).split(/\n+/)[0], SAFE_L + 422, kpiY + 34, SAFE_W - 454, {
        size: 27, min: 19, maxLines: 4, maxHeight: kpiH - 52, color: s.accentInk, weight: 500, lineHeight: 1.38
      });

      const areaTop = kpiY + kpiH + 22;
      const areaH = (FOOTER_Y - 22) - areaTop;
      if (img && areaH >= 180) {
        drawImageSlot(ctx, img, SAFE_L, areaTop, SAFE_W, areaH, tpl, 16);
      } else if (areaH >= 140) {
        const secondaryText = (data.slides[1]?.body || data.slides[0]?.body || data.summary).trim();
        drawFullEditorialCard(ctx, SAFE_L, areaTop, SAFE_W, areaH, 'DATA BREAKDOWN', secondaryText, tpl, data, darkMode, ink, muted);
      }
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'framed-photo-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const darkMode = s.dark !== false;
      drawPaperGridBackdrop(ctx, s, darkMode);
      const ink = darkMode ? '#ffffff' : s.ink;
      const muted = darkMode ? 'rgba(255,255,255,0.82)' : s.muted;

      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 68, min: 38, maxLines: 3, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 10, { size: 32, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const textNeed = 26 + 40 + 20 + headM.totalHeight + 18 + sumM.totalHeight + 24;
      const photoY = HEADER_H + 22;
      const photoH = Math.max(440, FOOTER_Y - photoY - textNeed);

      drawImageSlot(ctx, img, SAFE_L, photoY, SAFE_W, photoH, tpl, 16);
      roundedRect(ctx, SAFE_L, photoY, SAFE_W, photoH, 16, null, hexToRgba(s.accent, 0.45), 2);

      const panelTop = photoY + photoH + 22;
      ctx.fillStyle = s.accent;
      ctx.fillRect(SAFE_L, panelTop, 74, 5);
      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, panelTop + 14, tpl, darkMode);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, kickerR.bottomY + 18, SAFE_W, {
        size: headM.size, min: 38, maxLines: 3, color: ink, font: s.font, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, SAFE_L, headR.bottomY + 18, SAFE_W - 10, {
        size: sumM.size, min: 22, maxLines: 3, color: muted, weight: 400, lineHeight: 1.42
      });
      return { darkSurface: darkMode, subtleGrid: true };
    },

    'sports-score-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const headM = measureBlockTop(ctx, data.headline, SAFE_W, { size: 72, min: 40, maxLines: 3, font: s.font, lineHeight: 1.16 });
      const sumM = measureBlockTop(ctx, data.summary, SAFE_W - 16, { size: 32, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });

      const sumTop = (FOOTER_Y - 26) - sumM.totalHeight;
      const headTop = sumTop - 22 - headM.totalHeight;
      const kickerTop = headTop - 58;
      const scoreY = kickerTop - 78;

      drawImageSlot(ctx, img, 0, 0, W, H, tpl, 0);
      const gradTopRatio = Math.max(0.24, (scoreY - 170) / H);
      drawGradient(ctx, 0, 0, W, H, [
        [0, 'rgba(6,16,12,0.58)'],
        [0.16, 'rgba(6,16,12,0.12)'],
        [gradTopRatio, 'rgba(6,16,12,0.24)'],
        [Math.min(0.78, gradTopRatio + 0.25), 'rgba(6,16,12,0.9)'],
        [1, 'rgba(6,16,12,0.98)']
      ]);

      ctx.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
      const scorePillW = Math.max(250, Math.min(SAFE_W, ctx.measureText(data.score).width + 54));
      roundedRect(ctx, SAFE_L, scoreY, scorePillW, 60, 10, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(data.score, SAFE_L + 27, scoreY + 39, scorePillW - 54);

      const kickerR = drawKickerBadgeTop(ctx, data.kicker, SAFE_L, kickerTop, tpl, true);
      const headR = drawBlockTop(ctx, data.headline, SAFE_L, Math.max(headTop, kickerR.bottomY + 18), SAFE_W, {
        size: headM.size, min: 40, maxLines: 3, color: '#ffffff', font: s.font, shadow: true, lineHeight: 1.16
      });
      drawBlockTop(ctx, data.summary, SAFE_L, Math.max(sumTop, headR.bottomY + 18), SAFE_W - 16, {
        size: sumM.size, min: 22, maxLines: 3, color: 'rgba(255,255,255,0.92)', weight: 400, lineHeight: 1.42, shadow: true
      });
      return { darkSurface: true };
    }
  };

  function renderCarouselSlide(ctx, tpl, data, slide, slideIdx, totalSlides, slideImg) {
    const s = tpl.style;
    const badgeText = `${String(slideIdx + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`;
    let chromeOpts = { darkSurface: Boolean(s.dark), subtleGrid: true };

    if (slideIdx === 0) {
      const engine = POSTURES[tpl.posture] || POSTURES['photo-above-panel'];
      chromeOpts = engine(ctx, tpl, data, slideImg) || chromeOpts;
      drawIntegratedChrome(ctx, tpl, data, badgeText, chromeOpts);
      return;
    }

    // Magazine-Grade Reading Slides (Slide 2+) — auto-maximized typography filling stage cleanly
    const darkReading = Boolean(s.dark || ['dark-masthead-photo', 'framed-photo-panel', 'data-explainer-blocks'].includes(tpl.posture) || (tpl.variant || 0) % 2 === 1);
    drawPaperGridBackdrop(ctx, s, darkReading);

    const ink = darkReading ? '#ffffff' : (s.ink || '#161816');
    const muted = darkReading ? 'rgba(255,255,255,0.78)' : (s.muted || '#5a5e57');
    const cardSurface = darkReading ? (s.surface || 'rgba(255,255,255,0.06)') : (s.surface || '#ffffff');
    const cardBorder = darkReading ? (s.line || 'rgba(255,255,255,0.14)') : (s.line || '#e2ddd1');

    // Oversized subtle slide numeral watermark (top right editorial texture)
    ctx.save();
    ctx.font = '700 220px "Newsreader", Georgia, serif';
    ctx.fillStyle = darkReading ? 'rgba(255,255,255,0.045)' : 'rgba(20,24,20,0.045)';
    ctx.textAlign = 'right';
    ctx.fillText(String(slideIdx + 1).padStart(2, '0'), W - SAFE_R + 10, 254);
    ctx.restore();

    const hasSlideImage = Boolean(slideImg) && !slide.textOnly;
    const availTop = HEADER_H + 30;
    const availBottom = FOOTER_Y - 22;
    const availH = availBottom - availTop;

    if (slide.type === 'quote') {
      const qText = slide.body || 'Quote text goes here.';
      const capText = slide.caption || data.source;
      const qMaxW = SAFE_W - 68;
      let startY = availTop + 16;
      if (hasSlideImage) {
        drawImageSlot(ctx, slideImg, SAFE_L, availTop, SAFE_W, 400, tpl, 16);
        startY = availTop + 428;
      }
      const spaceH = availBottom - startY;
      const qL = measureBlockTop(ctx, qText, qMaxW, { size: 58, min: 32, maxLines: 10, maxHeight: spaceH - 160, font: 'serif', lineHeight: 1.38 });
      const cardH = spaceH;

      roundedRect(ctx, SAFE_L, startY, SAFE_W, cardH, 16, cardSurface, cardBorder, 1.5);
      ctx.fillStyle = s.accent;
      ctx.fillRect(SAFE_L, startY + 28, 7, cardH - 56);
      ctx.font = '700 88px "Newsreader", Georgia, serif';
      ctx.fillText('“', SAFE_L + 36, startY + 86);

      const qSlack = Math.max(0, (cardH - 170) - qL.totalHeight);
      const qTop = startY + 98 + Math.round(qSlack * 0.42);
      drawBlockTop(ctx, qText, SAFE_L + 36, qTop, qMaxW, {
        size: qL.size, min: 32, maxLines: 10, maxHeight: spaceH - 160, color: ink, font: 'serif', lineHeight: 1.38
      });
      ctx.fillStyle = muted;
      ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`— ${capText}`, SAFE_L + 36, startY + cardH - 36, qMaxW);
    } else if (slide.type === 'stat') {
      const bodyText = slide.body || 'Context explaining this number.';
      const photoH = hasSlideImage ? 320 : 0;
      let curY = availTop;
      if (hasSlideImage) {
        drawImageSlot(ctx, slideImg, SAFE_L, curY, SAFE_W, photoH, tpl, 16);
        curY += photoH + 26;
      }
      const heroH = hasSlideImage ? 320 : 410;
      roundedRect(ctx, SAFE_L, curY, SAFE_W, heroH, 16, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.font = '800 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`KEY METRIC  ·  ${data.kicker.toUpperCase()}`, W / 2, curY + Math.round(heroH * 0.24));
      ctx.textAlign = 'left';
      drawFittedMetric(ctx, slide.metric || '00%', W / 2, curY + Math.round(heroH * 0.72), SAFE_W - 80, {
        maxSize: 176, minSize: 68, font: s.font, weight: 700, color: s.accentInk, align: 'center'
      });

      const descY = curY + heroH + 24;
      const descH = availBottom - descY;
      drawFullEditorialCard(ctx, SAFE_L, descY, SAFE_W, descH, 'WHAT IT MEANS', bodyText, tpl, data, darkReading, ink, muted);
    } else if (slide.type === 'cta') {
      const innerW = SAFE_W - 96;
      const cTitle = stripSlidePrefix(slide.title) || 'Follow For More';
      const cBody = slide.body || 'Save this post or follow for verified updates.';
      const cardH = availH;
      const cardY = availTop;
      roundedRect(ctx, SAFE_L, cardY, SAFE_W, cardH, 18, s.accent);

      const tM = measureBlockTop(ctx, cTitle, innerW, { size: 74, min: 40, maxLines: 4, font: s.font, lineHeight: 1.18 });
      const bM = measureBlockTop(ctx, cBody, innerW, { size: 38, min: 26, maxLines: 6, weight: 400, lineHeight: 1.44 });
      const groupH = 38 + tM.totalHeight + 28 + bM.totalHeight;
      const groupTop = cardY + Math.max(72, Math.round(((cardH - 140) - groupH) * 0.45));

      ctx.fillStyle = s.accentInk;
      ctx.font = '800 17px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(data.kicker.toUpperCase(), SAFE_L + 48, groupTop);
      const tR = drawBlockTop(ctx, cTitle, SAFE_L + 48, groupTop + 26, innerW, {
        size: tM.size, min: 40, maxLines: 4, color: s.accentInk, font: s.font, lineHeight: 1.18
      });
      drawBlockTop(ctx, cBody, SAFE_L + 48, tR.bottomY + 26, innerW, {
        size: bM.size, min: 26, maxLines: 6, color: s.accentInk, weight: 400, lineHeight: 1.44
      });

      const btnY = cardY + cardH - 124;
      roundedRect(ctx, SAFE_L + 48, btnY, innerW, 76, 38, '#ffffff');
      ctx.fillStyle = '#151817';
      ctx.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(slide.caption || data.source, W / 2, btnY + 46, innerW - 48);
      ctx.textAlign = 'left';
    } else {
      // Studio Reading Canvas (`point` & `full-story`) — maximizes font size cleanly to fill frame!
      const bodyText = slide.body || data.summary;
      const secLabel = (slide.title || (slideIdx === totalSlides - 1 ? 'FULL STORY' : 'KEY CONTEXT')).toUpperCase();
      let contentStartY = availTop + 10;

      if (hasSlideImage) {
        const photoH = 400;
        drawImageSlot(ctx, slideImg, SAFE_L, availTop, SAFE_W, photoH, tpl, 16);
        roundedRect(ctx, SAFE_L, availTop, SAFE_W, photoH, 16, null, cardBorder, 1.5);
        contentStartY = availTop + photoH + 34;
      }

      ctx.fillStyle = s.accent;
      ctx.fillRect(SAFE_L, contentStartY, 48, 5);
      ctx.font = '800 16px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(secLabel, SAFE_L + 62, contentStartY + 8);
      contentStartY += 48;

      const maxBodyH = (availBottom - 16) - contentStartY;
      const paras = String(bodyText || '').split(/\n+/).map(p => p.trim()).filter(Boolean);

      if (paras.length >= 2 && !hasSlideImage) {
        const leadText = paras[0];
        const restText = paras.slice(1).join('\n\n');
        let bestSize = 26;
        let bestLead = null;
        let bestRest = null;
        const divGap = 52;

        // Dynamically search downward from 54px -> 26px to fill stage maximally with zero bottom overflow
        for (let trySize = 54; trySize >= 26; trySize -= 2) {
          const leadM = measureBlockTop(ctx, leadText, SAFE_W - 30, {
            size: Math.min(58, trySize + 4), min: trySize, maxLines: 12, font: s.font, weight: 700, lineHeight: 1.42
          });
          const restM = measureBlockTop(ctx, restText, SAFE_W, {
            size: trySize, min: trySize, maxLines: 22, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.42
          });
          bestSize = trySize;
          bestLead = leadM;
          bestRest = restM;
          if (leadM.totalHeight + divGap + restM.totalHeight <= maxBodyH) break;
        }

        const totalContentH = bestLead.totalHeight + divGap + bestRest.totalHeight;
        const extraSpace = Math.max(0, maxBodyH - totalContentH);
        const leadTopY = contentStartY + (extraSpace > 40 ? Math.round(extraSpace * 0.25) : 0);

        ctx.fillStyle = s.accent;
        ctx.fillRect(SAFE_L, leadTopY + 4, 7, Math.max(44, bestLead.totalHeight - 8));
        const leadR = drawBlockTop(ctx, leadText, SAFE_L + 28, leadTopY, SAFE_W - 30, {
          size: Math.min(58, bestSize + 4), min: bestSize, maxLines: 12, maxHeight: bestLead.height + 16, color: ink, font: s.font, weight: 700, lineHeight: 1.42
        });

        const divY = leadR.bottomY + 18;
        ctx.fillStyle = darkReading ? 'rgba(255,255,255,0.14)' : 'rgba(20,24,20,0.12)';
        ctx.fillRect(SAFE_L, divY, SAFE_W, 2);

        const restTopY = divY + 28;
        const remH = Math.max(120, availBottom - restTopY);
        drawBlockTop(ctx, restText, SAFE_L, restTopY, SAFE_W, {
          size: bestSize, min: 24, maxLines: 22, maxHeight: remH, color: darkReading ? 'rgba(255,255,255,0.9)' : '#252824', font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.42
        });
      } else {
        const bM = measureBlockTop(ctx, bodyText, SAFE_W - 30, {
          size: hasSlideImage ? 48 : 58, min: 26, maxLines: 24, maxHeight: maxBodyH, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.44
        });
        const extraRoom = Math.max(0, maxBodyH - bM.totalHeight);
        const bodyTopY = contentStartY + (extraRoom > 40 ? Math.round(extraRoom * 0.28) : 0);
        ctx.fillStyle = s.accent;
        ctx.fillRect(SAFE_L, bodyTopY + 4, 7, Math.min(bM.totalHeight - 8, 320));
        drawBlockTop(ctx, bodyText, SAFE_L + 28, bodyTopY, SAFE_W - 30, {
          size: bM.size, min: 26, maxLines: 24, maxHeight: maxBodyH, color: ink, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.44
        });
      }
    }

    drawIntegratedChrome(ctx, tpl, data, badgeText, { darkSurface: darkReading, subtleGrid: true });
  }

  async function renderToCanvas(canvas, tpl, data, slideIdx, totalSlides, slideObj) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const targetUrl = slideIdx === 0
      ? data.imageUrl
      : (slideObj?.textOnly ? '' : (slideObj?.imageUrl || (slideObj?.imageTreatment === 'continuity' ? data.imageUrl : '')));
    if (!targetUrl) {
      renderCarouselSlide(ctx, tpl, data, slideObj, slideIdx, totalSlides, null);
      return { corsBlocked: false };
    }
    const { img, corsBlocked } = await loadImage(targetUrl);
    renderCarouselSlide(ctx, tpl, data, slideObj, slideIdx, totalSlides, img);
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

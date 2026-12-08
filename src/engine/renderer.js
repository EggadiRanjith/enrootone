(() => {
  const W = 1080;
  const H = 1350;
  const HEADER_H = 62;
  const FOOTER_Y = 1300;
  const STAGE_H = FOOTER_Y - HEADER_H; // 1238px (4:5 mobile IG & FB feed size)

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
    summary: 185,
    source: 26,
    meta: 40,
    cta: 22,
    score: 18,
    statValue: 10,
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
          body: clampText(s.body || '', maxBody, type === 'full-story'),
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

  function fontStack(fontType, weight, size) {
    if (fontType === 'serif') {
      return `${weight} ${size}px "Newsreader", "Noto Sans Telugu", Georgia, serif`;
    }
    return `${weight} ${size}px "Plus Jakarta Sans", "Noto Sans Telugu", "Nirmala UI", sans-serif`;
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
    const p = tpl.photoPalette || ['#1f3a4d', '#33657a', '#d97742'];
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, p[0]);
    grad.addColorStop(0.55, p[1]);
    grad.addColorStop(1, p[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    const rad = ctx.createRadialGradient(x + w * 0.72, y + h * 0.3, w * 0.04, x + w * 0.72, y + h * 0.3, Math.max(w, h) * 0.65);
    rad.addColorStop(0, 'rgba(255,255,255,0.28)');
    rad.addColorStop(0.52, 'rgba(255,255,255,0.06)');
    rad.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = rad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + h * 0.72);
    ctx.quadraticCurveTo(x + w * 0.36, y + h * 0.56, x + w * 0.68, y + h * 0.68);
    ctx.quadraticCurveTo(x + w * 0.86, y + h * 0.74, x + w, y + h * 0.62);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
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

  function drawKickerBadge(ctx, textVal, x, y, tpl, invert = false) {
    const s = tpl.style;
    const label = clampText(textVal || 'BRIEF', LIMITS.kicker).toUpperCase();
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    const tw = ctx.measureText(label).width;
    const fg = invert ? '#ffffff' : s.accent;

    if (s.badge === 'pill') {
      roundedRect(ctx, x, y - 28, tw + 34, 40, 20, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(label, x + 17, y - 2);
      return tw + 34;
    }
    if (s.badge === 'box') {
      roundedRect(ctx, x, y - 28, tw + 28, 38, 4, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(label, x + 14, y - 3);
      return tw + 28;
    }
    if (s.badge === 'bar') {
      ctx.fillStyle = fg;
      ctx.fillRect(x, y - 22, 30, 5);
      ctx.fillText(label, x + 42, y - 13);
      return tw + 42;
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x + 7, y - 10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(label, x + 24, y - 4);
    return tw + 24;
  }

  // THIN WATERMARK HEADER (y: 0..62) — subtle brand mark + slide counter only
  function drawFixedHeader(ctx, tpl, data, slideBadge) {
    ctx.fillStyle = FIXED_CHROME.bg;
    ctx.fillRect(0, 0, W, HEADER_H);

    const pad = 48;
    ctx.font = '700 22px "Newsreader", Georgia, serif';
    ctx.fillStyle = FIXED_CHROME.ink;
    ctx.fillText('enrootone', pad, 40);
    const wordW = ctx.measureText('enrootone').width;

    if (data.brandSuffix) {
      ctx.fillStyle = FIXED_CHROME.accent;
      ctx.fillText('.', pad + wordW + 1, 40);
      const dotW = ctx.measureText('.').width;
      ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillStyle = FIXED_CHROME.muted;
      ctx.fillText(data.brandSuffix, pad + wordW + dotW + 2, 40);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = FIXED_CHROME.muted;
    ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
    const kickerLabel = data.kicker ? `${data.kicker.toUpperCase()}  ·  ` : '';
    ctx.fillText(`${kickerLabel}${slideBadge || `#${tpl.number}`}`, W - pad, 40, 420);
    ctx.textAlign = 'left';

    ctx.fillStyle = FIXED_CHROME.rule;
    ctx.fillRect(pad, HEADER_H - 1.5, W - pad * 2, 1.5);
  }

  // THIN BOTTOM SOURCE MARGIN (y: 1300..1350) — zero dots, zero swipe prompts, Source only
  function drawFixedFooter(ctx, data, _rightText, isLastSlide = false) {
    ctx.fillStyle = FIXED_CHROME.bg;
    ctx.fillRect(0, FOOTER_Y, W, H - FOOTER_Y);

    const src = String(data.source || '').trim();
    if (!src) return;
    ctx.textAlign = 'right';
    ctx.fillStyle = isLastSlide ? FIXED_CHROME.muted : FIXED_CHROME.subtle;
    ctx.font = '600 17px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Source: ${src}`, W - 48, FOOTER_Y + 28, W - 96);
    ctx.textAlign = 'left';
  }

  function drawStageBorder(ctx, s, allowFullPerimeter = true) {
    if (s.border === 'accent-top') {
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, HEADER_H, W, 8);
      return;
    }
    if (!allowFullPerimeter) return;
    if (s.border === 'hairline' || s.border === 'double') {
      ctx.save();
      ctx.strokeStyle = s.line;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(26, HEADER_H + 24, W - 52, STAGE_H - 48);
      ctx.restore();
    }
  }

  function drawElevatedCard(ctx, x, y, w, h, r, s, accentMode = 'top') {
    ctx.save();
    ctx.shadowColor = s.dark ? 'rgba(0,0,0,0.34)' : 'rgba(20,24,20,0.07)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    roundedRect(ctx, x, y, w, h, r, s.surface);
    ctx.restore();

    roundedRect(ctx, x, y, w, h, r, null, s.line, 1.5);

    if (accentMode === 'top' || accentMode === 'left') {
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, Math.max(0, r));
      else ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = s.accent;
      if (accentMode === 'top') ctx.fillRect(x, y, w, 8);
      else ctx.fillRect(x, y, 8, h);
      ctx.restore();
    }
  }

  // 11 Editorial Stage Engines (all strictly bounded inside y: 62 .. 1300)
  const POSTURES = {
    'full-photo-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const centered = v % 3 === 2;
      const xPos = centered ? W / 2 : 52;
      const align = centered ? 'center' : 'left';

      const headL = measureTextBlock(ctx, data.headline, 976, { size: 60, min: 40, maxLines: 4, font: s.font });
      const sumL = measureTextBlock(ctx, data.summary, 940, { size: 28, min: 21, maxLines: 3, weight: 400, lineHeight: 1.42 });

      const bottomAnchor = FOOTER_Y - 42;
      const sumY = bottomAnchor - sumL.height + sumL.size * 0.85;
      const headY = sumY - 26 - headL.height + headL.size * 0.85;
      const kickerY = headY - 58;

      drawImageSlot(ctx, img, 0, HEADER_H, W, STAGE_H, tpl, 0);
      const gradTopRatio = Math.max(0.24, (kickerY - 140 - HEADER_H) / STAGE_H);
      drawGradient(ctx, 0, HEADER_H, W, STAGE_H, [
        [0, 'rgba(8,10,14,0.10)'],
        [gradTopRatio, 'rgba(8,10,14,0.18)'],
        [Math.min(0.84, gradTopRatio + 0.26), 'rgba(8,10,14,0.86)'],
        [1, 'rgba(8,10,14,0.97)']
      ]);

      if (v % 2 === 1 && !centered) {
        ctx.fillStyle = s.accent;
        ctx.fillRect(52, kickerY - 40, 80, 5);
      }
      if (!centered) {
        drawKickerBadge(ctx, data.kicker, 52, kickerY, tpl, true);
      } else {
        ctx.fillStyle = s.accent;
        ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(data.kicker.toUpperCase(), W / 2, kickerY - 6);
        ctx.textAlign = 'left';
      }
      drawTextBlock(ctx, data.headline, xPos, headY, 976, { size: 60, min: 40, maxLines: 4, color: '#ffffff', font: s.font, align, shadow: true });
      drawTextBlock(ctx, data.summary, xPos, sumY, 940, { size: 28, min: 21, maxLines: 3, color: 'rgba(255,255,255,0.9)', weight: 400, lineHeight: 1.42, align, shadow: true });
    },

    'photo-above-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const photoH = v % 2 === 0 ? 600 : 540;
      const photoY = HEADER_H;
      const panelY = photoY + photoH;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, photoY, W, photoH, tpl, 0);

      if (v % 3 === 1) {
        drawElevatedCard(ctx, 36, panelY - 42, W - 72, FOOTER_Y - panelY + 24, s.radius + 8, s, 'top');
      } else {
        ctx.fillStyle = s.surface;
        ctx.fillRect(0, panelY, W, FOOTER_Y - panelY);
        ctx.fillStyle = s.accent;
        ctx.fillRect(0, panelY, W, 7);
      }
      const padX = v % 3 === 1 ? 68 : 52;
      const textY = panelY + (v % 3 === 1 ? 26 : 64);
      drawKickerBadge(ctx, data.kicker, padX, textY, tpl);
      const h = drawTextBlock(ctx, data.headline, padX, textY + 72, W - padX * 2, { size: 54, min: 36, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, padX, textY + 98 + h.height, W - padX * 2, { size: 27, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
    },

    'dark-masthead-photo'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);

      const bandH = 104;
      const bandBg = v % 2 === 0 ? '#121519' : s.accent;
      const bandFg = v % 2 === 0 ? '#ffffff' : s.accentInk;
      ctx.fillStyle = bandBg;
      ctx.fillRect(0, HEADER_H, W, bandH);
      ctx.fillStyle = v % 2 === 0 ? s.accent : '#121519';
      ctx.fillRect(0, HEADER_H + bandH, W, 6);

      ctx.fillStyle = bandFg;
      ctx.font = fontStack('serif', 400, 38);
      ctx.fillText(tpl.name, 52, HEADER_H + 58);
      ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(data.kicker.toUpperCase(), 52, HEADER_H + 88);

      drawImageSlot(ctx, img, 48, HEADER_H + bandH + 24, W - 96, 460, tpl, s.radius + 4);
      const h = drawTextBlock(ctx, data.headline, 48, HEADER_H + bandH + 544, W - 96, { size: 54, min: 36, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 48, HEADER_H + bandH + 572 + h.height, W - 96, { size: 27, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
    },

    'type-first-image-below'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);
      ctx.fillStyle = s.accent;
      ctx.fillRect(52, HEADER_H + 34, v % 2 === 0 ? 104 : W - 104, 6);
      drawKickerBadge(ctx, data.kicker, 52, HEADER_H + 92, tpl);
      const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 170, W - 104, { size: 60, min: 38, maxLines: 4, color: s.ink, font: s.font, lineHeight: 1.16 });
      const sumY = HEADER_H + 198 + h.height;
      const sum = drawTextBlock(ctx, data.summary, 52, sumY, W - 104, { size: 27, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
      const imgTop = Math.min(HEADER_H + 650, Math.max(HEADER_H + 410, sumY + sum.height + 30));
      const imgH = (FOOTER_Y - 24) - imgTop;
      if (img) {
        drawImageSlot(ctx, img, 52, imgTop, W - 104, imgH, tpl, s.radius + 6);
      } else {
        drawElevatedCard(ctx, 52, imgTop, W - 104, imgH, s.radius + 8, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('IN THIS BRIEFING', 88, imgTop + 48);
        const leadPreview = data.slides[0]?.body || data.summary;
        drawTextBlock(ctx, leadPreview, 88, imgTop + 104, W - 176, {
          size: 32, min: 24, maxLines: Math.max(4, Math.floor((imgH - 150) / 48)), color: s.ink, font: s.font, weight: 400, lineHeight: 1.48
        });
      }
    },

    'ticker-band'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, HEADER_H, W, 560, tpl, 0);

      const bandY = HEADER_H + 540;
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, bandY, W, 80);
      ctx.fillStyle = s.accentInk;
      ctx.beginPath();
      ctx.arc(68, bandY + 40, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`${data.kicker.toUpperCase()}  ·  DEVELOPING WIRE`, 94, bandY + 48);

      if (v % 2 === 1) {
        ctx.fillStyle = s.dark ? '#0f1215' : '#1b1f23';
        ctx.fillRect(0, bandY + 80, W, 40);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${data.source.toUpperCase()}  •  ${data.meta.toUpperCase()}`, 52, bandY + 106);
      }

      const bodyY = bandY + (v % 2 === 1 ? 182 : 148);
      const h = drawTextBlock(ctx, data.headline, 52, bodyY, 976, { size: 56, min: 38, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 52, bodyY + 26 + h.height, 960, { size: 27, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
    },

    'side-accent-report'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const rightSide = v % 2 === 1;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      ctx.fillStyle = s.accent;
      ctx.fillRect(rightSide ? W - 20 : 0, HEADER_H, 20, STAGE_H);

      const x = rightSide ? 48 : 64;
      const w = 968;
      drawKickerBadge(ctx, data.kicker, x, HEADER_H + 66, tpl);
      const h = drawTextBlock(ctx, data.headline, x, HEADER_H + 144, w, { size: 56, min: 38, maxLines: 4, color: s.ink, font: s.font });
      const sumY = HEADER_H + 172 + h.height;
      const sum = drawTextBlock(ctx, data.summary, x, sumY, w, { size: 27, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
      const cardY = Math.min(HEADER_H + 630, Math.max(HEADER_H + 420, sumY + sum.height + 28));
      const cardH = (FOOTER_Y - 24) - cardY;
      if (img) {
        drawImageSlot(ctx, img, x, cardY, w, cardH, tpl, s.radius);
      } else {
        drawElevatedCard(ctx, x, cardY, w, cardH, s.radius + 8, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('DISPATCH SUMMARY', x + 36, cardY + 50);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, x + 36, cardY + 106, w - 72, {
          size: 32, min: 24, maxLines: Math.max(4, Math.floor((cardH - 140) / 48)), color: s.ink, font: s.font, weight: 400, lineHeight: 1.48
        });
      }
    },

    'split-photo-left'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const splitW = v % 2 === 0 ? 410 : 440;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, HEADER_H, splitW, STAGE_H, tpl, 0);
      ctx.fillStyle = s.accent;
      ctx.fillRect(splitW, HEADER_H, 8, STAGE_H);

      const rightX = splitW + 40;
      const rightW = W - rightX - 40;
      drawKickerBadge(ctx, data.kicker, rightX, HEADER_H + 78, tpl);
      const h = drawTextBlock(ctx, data.headline, rightX, HEADER_H + 158, rightW, { size: 48, min: 32, maxLines: 5, color: s.ink, font: s.font, lineHeight: 1.2 });
      drawTextBlock(ctx, data.summary, rightX, HEADER_H + 190 + h.height, rightW, { size: 26, min: 20, maxLines: 4, color: s.muted, weight: 400, lineHeight: 1.44 });

      const coverCallout = (data.slides[0]?.body || '').split(/\n+/)[1] || data.slides[1]?.body || data.slides[0]?.body || data.meta;
      const calloutY = FOOTER_Y - 236;
      drawElevatedCard(ctx, rightX, calloutY, rightW, 212, s.radius + 6, s, 'left');
      ctx.fillStyle = s.accent;
      ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('KEY HIGHLIGHT', rightX + 28, calloutY + 44);
      drawTextBlock(ctx, coverCallout, rightX + 28, calloutY + 86, rightW - 52, { size: 22, min: 18, maxLines: 3, color: s.ink, weight: 500, lineHeight: 1.38 });
    },

    'public-service-card'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);

      if (v % 3 === 1) {
        drawImageSlot(ctx, img, 52, HEADER_H + 28, 976, 390, tpl, s.radius + 4);
        drawKickerBadge(ctx, data.kicker, 52, HEADER_H + 480, tpl);
        const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 552, 976, { size: 52, min: 34, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 52, HEADER_H + 578 + h.height, 960, { size: 26, min: 20, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const cardY = HEADER_H + 920;
        const cardH = (FOOTER_Y - 24) - cardY;
        drawElevatedCard(ctx, 52, cardY, 474, cardH, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY HIGHLIGHT', 80, cardY + 48);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 80, cardY + 94, 418, { size: 24, min: 18, maxLines: 5, color: s.ink, weight: 500, lineHeight: 1.38 });

        drawElevatedCard(ctx, 554, cardY, 474, cardH, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('REPORTED BY', 582, cardY + 48);
        drawTextBlock(ctx, `${data.source} · ${data.meta}`, 582, cardY + 94, 418, { size: 25, min: 19, maxLines: 4, color: s.ink, weight: 600, lineHeight: 1.4 });
      } else if (v % 3 === 2) {
        roundedRect(ctx, 52, HEADER_H + 28, 976, 92, s.radius + 4, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('PUBLIC BRIEFING', 82, HEADER_H + 64);
        ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${data.kicker.toUpperCase()}  ·  ${data.source}`, 82, HEADER_H + 98, 916);

        const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 188, 976, { size: 54, min: 36, maxLines: 3, color: s.ink, font: s.font });
        const sumY = HEADER_H + 216 + h.height;
        const sum = drawTextBlock(ctx, data.summary, 52, sumY, 960, { size: 26, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
        const imgTop = Math.min(HEADER_H + 560, Math.max(HEADER_H + 430, sumY + sum.height + 28));
        drawImageSlot(ctx, img, 52, imgTop, 976, (FOOTER_Y - 24) - imgTop, tpl, s.radius + 6);
      } else {
        drawKickerBadge(ctx, data.kicker, 52, HEADER_H + 66, tpl);
        const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 142, 976, { size: 54, min: 36, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 52, HEADER_H + 170 + h.height, 960, { size: 26, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });

        const stripY = HEADER_H + 476;
        drawElevatedCard(ctx, 52, stripY, 976, 130, s.radius + 4, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY TAKEAWAY', 88, stripY + 42);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 88, stripY + 78, 904, {
          size: 23, min: 18, maxLines: 2, color: s.ink, weight: 600, lineHeight: 1.28
        });

        drawImageSlot(ctx, img, 52, stripY + 154, 976, (FOOTER_Y - 24) - (stripY + 154), tpl, s.radius + 4);
      }
    },

    'data-explainer-blocks'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);

      if (v % 3 === 2) {
        drawKickerBadge(ctx, data.kicker, 52, HEADER_H + 66, tpl);
        const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 140, 976, { size: 54, min: 36, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 52, HEADER_H + 168 + h.height, 960, { size: 26, min: 20, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const kpiY = HEADER_H + 444;
        roundedRect(ctx, 52, kpiY, 976, 214, s.radius + 6, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.statLabel, 84, kpiY + 48, 360);
        drawFittedMetric(ctx, data.statValue, 84, kpiY + 164, 360, {
          maxSize: 108, minSize: 48, font: s.font, weight: 700, color: s.accentInk
        });
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(468, kpiY + 30, 2, 154);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 500, kpiY + 60, 496, {
          size: 25, min: 19, maxLines: 4, color: s.accentInk, weight: 500, lineHeight: 1.38
        });

        drawImageSlot(ctx, img, 52, kpiY + 242, 976, (FOOTER_Y - 24) - (kpiY + 242), tpl, s.radius + 4);
      } else {
        drawImageSlot(ctx, img, 52, HEADER_H + 28, 976, 360, tpl, s.radius + 4);
        drawKickerBadge(ctx, data.kicker, 52, HEADER_H + 448, tpl);
        const h = drawTextBlock(ctx, data.headline, 52, HEADER_H + 518, 976, { size: 54, min: 36, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 52, HEADER_H + 544 + h.height, 960, { size: 26, min: 20, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const boxY = HEADER_H + 850;
        const boxH = (FOOTER_Y - 24) - boxY;
        const kpiX = v % 3 === 1 ? 554 : 52;
        const expX = v % 3 === 1 ? 52 : 554;

        roundedRect(ctx, kpiX, boxY, 474, boxH, s.radius + 6, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.statLabel, kpiX + 30, boxY + 52, 414);
        drawFittedMetric(ctx, data.statValue, kpiX + 30, boxY + 206, 414, {
          maxSize: 112, minSize: 48, font: s.font, weight: 700, color: s.accentInk
        });
        ctx.fillStyle = s.accentInk;
        ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.meta, kpiX + 30, boxY + boxH - 42, 414);

        drawElevatedCard(ctx, expX, boxY, 474, boxH, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY EXPLAINER', expX + 30, boxY + 52);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, expX + 30, boxY + 106, 414, { size: 26, min: 19, maxLines: 5, color: s.ink, weight: 500, lineHeight: 1.4 });
      }
    },

    'framed-photo-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = v % 2 === 0 ? s.accent : (s.dark ? '#111418' : '#222522');
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      roundedRect(ctx, 32, HEADER_H + 22, W - 64, STAGE_H - 44, s.radius + 8, s.surface);
      drawImageSlot(ctx, img, 56, HEADER_H + 46, W - 112, 520, tpl, s.radius + 2);
      const panelTop = HEADER_H + 590;
      const panelH = (FOOTER_Y - 46) - panelTop;
      roundedRect(ctx, 56, panelTop, W - 112, panelH, s.radius + 2, s.bg, s.line, 1.5);
      drawKickerBadge(ctx, data.kicker, 88, panelTop + 70, tpl);
      const h = drawTextBlock(ctx, data.headline, 88, panelTop + 148, W - 176, { size: 52, min: 34, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 88, panelTop + 178 + h.height, W - 176, { size: 26, min: 20, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
    },

    'sports-score-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const headL = measureTextBlock(ctx, data.headline, 976, { size: 58, min: 40, maxLines: 3, font: s.font });
      const sumL = measureTextBlock(ctx, data.summary, 940, { size: 28, min: 21, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const sumY = (FOOTER_Y - 42) - sumL.height + sumL.size * 0.85;
      const headY = sumY - 26 - headL.height + headL.size * 0.85;
      const kickerY = headY - 58;

      drawImageSlot(ctx, img, 0, HEADER_H, W, STAGE_H, tpl, 0);
      const gradTopRatio = Math.max(0.24, (kickerY - 140 - HEADER_H) / STAGE_H);
      drawGradient(ctx, 0, HEADER_H, W, STAGE_H, [
        [0, 'rgba(6,16,12,0.14)'],
        [gradTopRatio, 'rgba(6,16,12,0.16)'],
        [Math.min(0.84, gradTopRatio + 0.26), 'rgba(6,16,12,0.86)'],
        [1, 'rgba(6,16,12,0.97)']
      ]);

      const scoreY = v % 2 === 0 ? kickerY - 108 : HEADER_H + 34;
      ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
      const scorePillW = Math.max(240, Math.min(976, ctx.measureText(data.score).width + 52));
      roundedRect(ctx, 52, scoreY, scorePillW, 64, 8, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(data.score, 78, scoreY + 41, scorePillW - 50);

      drawKickerBadge(ctx, data.kicker, 52, kickerY, tpl, true);
      drawTextBlock(ctx, data.headline, 52, headY, 976, { size: 58, min: 40, maxLines: 3, color: '#ffffff', font: s.font, shadow: true });
      drawTextBlock(ctx, data.summary, 52, sumY, 940, { size: 28, min: 21, maxLines: 3, color: 'rgba(255,255,255,0.9)', weight: 400, lineHeight: 1.42, shadow: true });
    }
  };

  function renderCarouselSlide(ctx, tpl, data, slide, slideIdx, totalSlides, slideImg) {
    const s = tpl.style;
    const badgeText = `${String(slideIdx + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HEADER_H, W, STAGE_H);
    ctx.clip();

    if (slideIdx === 0) {
      ctx.fillStyle = FIXED_CHROME.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);

      const coverPadLeft = 74;
      const coverPadRight = 54;
      const coverScale = (W - coverPadLeft - coverPadRight) / W;
      const frameW = W * coverScale;
      const frameH = STAGE_H * coverScale;
      const frameX = coverPadLeft;
      const frameY = HEADER_H + (STAGE_H - frameH) / 2;
      const frameRadius = 16;

      ctx.save();
      ctx.shadowColor = 'rgba(20, 24, 20, 0.08)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 6;
      roundedRect(ctx, frameX, frameY, frameW, frameH, frameRadius, FIXED_CHROME.bg);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(frameX, frameY, frameW, frameH, frameRadius);
      } else {
        ctx.rect(frameX, frameY, frameW, frameH);
      }
      ctx.clip();
      ctx.translate(frameX, frameY - HEADER_H * coverScale);
      ctx.scale(coverScale, coverScale);
      const engine = POSTURES[tpl.posture] || POSTURES['photo-above-panel'];
      engine(ctx, tpl, data, slideImg);
      ctx.restore();

      roundedRect(ctx, frameX, frameY, frameW, frameH, frameRadius, null, FIXED_CHROME.rule, 1.5);
    } else {
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      if (tpl.posture === 'side-accent-report') {
        const rightSide = (tpl.variant || 0) % 2 === 1;
        ctx.fillStyle = s.accent;
        ctx.fillRect(rightSide ? W - 18 : 0, HEADER_H, 18, STAGE_H);
      } else if (tpl.posture === 'framed-photo-panel') {
        ctx.fillStyle = s.accent;
        ctx.fillRect(0, HEADER_H, W, STAGE_H);
        roundedRect(ctx, 44, HEADER_H + 34, W - 88, STAGE_H - 68, s.radius + 8, s.bg);
      } else {
        drawStageBorder(ctx, s, false);
      }

      const padX = tpl.posture === 'framed-photo-panel' ? 60 : 52;
      const cw = W - padX * 2;
      const hasSlideImage = Boolean(slideImg) && !slide.textOnly;
      const isLastSlide = slideIdx === totalSlides - 1;

      const availTop = HEADER_H + 26;
      const availBottom = FOOTER_Y - 18;
      const availH = availBottom - availTop; // ~1194px full-width mobile reading stage

      if (slide.type === 'quote') {
        const qText = slide.body || 'Quote text goes here.';
        const capText = slide.caption || data.source;
        const innerX = padX + 32;
        const innerW = cw - 64;

        if (hasSlideImage) {
          const photoH = 380;
          drawImageSlot(ctx, slideImg, padX, availTop, cw, photoH, tpl, s.radius + 6);
          const cardY = availTop + photoH + 24;
          const cardH = availH - photoH - 24;
          drawElevatedCard(ctx, padX, cardY, cw, cardH, s.radius + 8, s, 'left');

          const qL = measureTextBlock(ctx, qText, innerW, { size: 46, min: 30, maxLines: 8, maxHeight: cardH - 180, font: 'serif', lineHeight: 1.38 });
          const textY = cardY + Math.max(96, Math.round((cardH - qL.height - 96) * 0.48)) + Math.round(qL.size * 0.72);
          drawTextBlock(ctx, qText, innerX, textY, innerW, { size: 46, min: 30, maxLines: 8, maxHeight: cardH - 180, color: s.ink, font: 'serif', lineHeight: 1.38 });
          ctx.fillStyle = s.accent;
          ctx.fillRect(innerX, textY + qL.height + 20, 84, 5);
          ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillStyle = s.muted;
          ctx.fillText(capText, innerX, textY + qL.height + 64, innerW);
        } else {
          drawElevatedCard(ctx, padX, availTop, cw, availH, s.radius + 8, s, 'left');
          const qL = measureTextBlock(ctx, qText, innerW, { size: 54, min: 34, maxLines: 10, maxHeight: availH - 210, font: 'serif', lineHeight: 1.38 });
          const qStartY = availTop + Math.max(110, Math.round((availH - qL.height - 120) * 0.44)) + Math.round(qL.size * 0.72);
          drawTextBlock(ctx, qText, innerX, qStartY, innerW, { size: 54, min: 34, maxLines: 10, maxHeight: availH - 210, color: s.ink, font: 'serif', lineHeight: 1.38 });
          ctx.fillStyle = s.accent;
          ctx.fillRect(innerX, qStartY + qL.height + 24, 88, 5);
          ctx.font = '700 21px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillStyle = s.muted;
          ctx.fillText(capText, innerX, qStartY + qL.height + 70, innerW);
        }
      } else if (slide.type === 'stat') {
        const innerX = padX + 36;
        const innerW = cw - 72;
        const bodyText = slide.body || 'Context explaining this number.';

        const photoH = hasSlideImage ? 300 : 0;
        const heroH = hasSlideImage ? 310 : 410;
        const descH = availH - heroH - 22 - (hasSlideImage ? photoH + 22 : 0);
        let curY = availTop;

        if (hasSlideImage) {
          drawImageSlot(ctx, slideImg, padX, curY, cw, photoH, tpl, s.radius + 6);
          curY += photoH + 22;
        }
        roundedRect(ctx, padX, curY, cw, heroH, s.radius + 10, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`KEY METRIC  ·  ${data.kicker.toUpperCase()}`, W / 2, curY + Math.round(heroH * 0.25));
        ctx.textAlign = 'left';
        drawFittedMetric(ctx, slide.metric || '00%', W / 2, curY + Math.round(heroH * 0.70), cw - 80, {
          maxSize: 168, minSize: 64, font: s.font, weight: 700, color: s.accentInk, align: 'center'
        });

        const descY = curY + heroH + 22;
        drawElevatedCard(ctx, padX, descY, cw, descH, s.radius + 8, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('WHAT IT MEANS', innerX, descY + 50);
        const textSpaceH = descH - 110;
        const bL = measureTextBlock(ctx, bodyText, innerW, { size: 42, min: 28, maxLines: 10, maxHeight: textSpaceH, font: s.font, lineHeight: 1.46 });
        const textStartY = descY + 78 + Math.max(8, Math.round((textSpaceH - bL.height) * 0.35)) + Math.round(bL.size * 0.72);
        drawTextBlock(ctx, bodyText, innerX, textStartY, innerW, { size: 42, min: 28, maxLines: 10, maxHeight: textSpaceH, color: s.ink, font: s.font, lineHeight: 1.46 });
      } else if (slide.type === 'photo') {
        const capBody = slide.body || 'Observation for this slide.';
        if (slide.textOnly || !slideImg) {
          drawElevatedCard(ctx, padX, availTop, cw, availH, s.radius + 8, s, 'top');
          const bL = measureTextBlock(ctx, capBody, cw - 72, { size: 48, min: 30, maxLines: 14, maxHeight: availH - 120, font: s.font, weight: 500, lineHeight: 1.48 });
          const textStartY = availTop + Math.round((availH - bL.height) / 2) + Math.round(bL.size * 0.72);
          drawTextBlock(ctx, capBody, padX + 36, textStartY, cw - 72, { size: 48, min: 30, maxLines: 14, maxHeight: availH - 120, color: s.ink, font: s.font, weight: 500, lineHeight: 1.48 });
        } else {
          const photoH = 580;
          const cardH = availH - photoH - 24;
          drawImageSlot(ctx, slideImg, padX, availTop, cw, photoH, tpl, s.radius + 6);
          const cardY = availTop + photoH + 24;
          drawElevatedCard(ctx, padX, cardY, cw, cardH, s.radius + 8, s, 'top');
          const textSpaceH = cardH - 64;
          const bL = measureTextBlock(ctx, capBody, cw - 72, { size: 40, min: 26, maxLines: 8, maxHeight: textSpaceH, color: s.ink, weight: 500, lineHeight: 1.46 });
          const textStartY = cardY + Math.round((cardH - bL.height) / 2) + Math.round(bL.size * 0.72);
          drawTextBlock(ctx, capBody, padX + 36, textStartY, cw - 72, { size: 40, min: 26, maxLines: 8, maxHeight: textSpaceH, color: s.ink, weight: 500, lineHeight: 1.46 });
        }
      } else if (slide.type === 'cta') {
        const innerW = cw - 96;
        const cTitle = stripSlidePrefix(slide.title) || 'Follow For More';
        const cBody = slide.body || 'Save this post or follow for verified updates.';
        const photoH = hasSlideImage ? 360 : 0;
        const cardY = availTop + (hasSlideImage ? photoH + 22 : 0);
        const cardH = availH - (hasSlideImage ? photoH + 22 : 0);

        if (hasSlideImage) drawImageSlot(ctx, slideImg, padX, availTop, cw, photoH, tpl, s.radius + 6);
        roundedRect(ctx, padX, cardY, cw, cardH, s.radius + 10, s.accent);

        const tL = measureTextBlock(ctx, cTitle, innerW, { size: 64, min: 38, maxLines: 3, font: s.font, lineHeight: 1.2 });
        const bL = measureTextBlock(ctx, cBody, innerW, { size: 34, min: 24, maxLines: 5, weight: 400, lineHeight: 1.46 });
        const groupH = 72 + tL.height + 28 + bL.height;
        const groupTop = cardY + Math.max(64, Math.round((cardH - 150 - groupH) * 0.44));

        ctx.fillStyle = s.accentInk;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.kicker.toUpperCase(), padX + 48, groupTop);
        drawTextBlock(ctx, cTitle, padX + 48, groupTop + 66, innerW, { size: 64, min: 38, maxLines: 3, color: s.accentInk, font: s.font, lineHeight: 1.2 });
        drawTextBlock(ctx, cBody, padX + 48, groupTop + 98 + tL.height, innerW, { size: 34, min: 24, maxLines: 5, color: s.accentInk, weight: 400, lineHeight: 1.46 });

        const btnY = cardY + cardH - 124;
        roundedRect(ctx, padX + 48, btnY, innerW, 76, 38, s.surface);
        ctx.fillStyle = s.ink;
        ctx.font = '700 21px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(slide.caption || data.source, W / 2, btnY + 46, innerW - 48);
        ctx.textAlign = 'left';
      } else {
        // Sample-2 Mobile-First Editorial Reader Canvas (`point` & `full-story`)
        // Zero extra subheader pills, zero double card padding, zero swipe/dot clutter
        const bodyText = slide.body || data.summary;
        let contentStartY = availTop + 14;
        if (hasSlideImage) {
          const photoH = 360;
          drawImageSlot(ctx, slideImg, padX, availTop, cw, photoH, tpl, s.radius + 6);
          contentStartY = availTop + photoH + 42;
        }

        const maxBodyH = (availBottom - 16) - contentStartY;
        const paras = String(bodyText || '').split(/\n+/).map(p => p.trim()).filter(Boolean);

        if (paras.length >= 2 && !hasSlideImage) {
          const leadText = paras[0];
          const restText = paras.slice(1).join('\n\n');
          const leadTextX = padX + 24;
          const leadTextW = cw - 28;
          const totalCharLen = bodyText.length;
          const baseSize = totalCharLen <= 520 ? 40 : (totalCharLen <= 740 ? 36 : 32);

          const leadL = measureTextBlock(ctx, leadText, leadTextW, {
            size: Math.min(42, baseSize + 2), min: 24, maxLines: 12, maxHeight: Math.round(maxBodyH * 0.50), font: s.font, weight: 700, lineHeight: 1.46
          });
          const restMaxH = Math.max(140, maxBodyH - leadL.height - 38);
          const restL = measureTextBlock(ctx, restText, cw, {
            size: baseSize, min: 24, maxLines: 22, maxHeight: restMaxH, font: s.font, weight: 400, lineHeight: 1.52, paraGapRatio: 0.44
          });

          const totalContentH = leadL.height + 36 + restL.height;
          const extraSpace = Math.max(0, maxBodyH - totalContentH);
          const leadY = contentStartY + (extraSpace > 80 ? Math.round(extraSpace * 0.36) : 0) + Math.round(leadL.size * 0.72);

          ctx.fillStyle = s.accent;
          ctx.fillRect(padX, leadY - Math.round(leadL.size * 0.72), 6, Math.max(36, leadL.height));
          drawTextBlock(ctx, leadText, leadTextX, leadY, leadTextW, {
            size: Math.min(42, baseSize + 2), min: 24, maxLines: 12, maxHeight: Math.round(maxBodyH * 0.50), color: s.ink, font: s.font, weight: 700, lineHeight: 1.46
          });

          const restStartY = leadY + leadL.height + 36;
          drawTextBlock(ctx, restText, padX, restStartY, cw, {
            size: baseSize, min: 24, maxLines: 22, maxHeight: restMaxH, color: s.ink, font: s.font, weight: 400, lineHeight: 1.52, paraGapRatio: 0.44
          });
        } else {
          const totalCharLen = bodyText.length;
          const startSize = hasSlideImage ? (totalCharLen <= 520 ? 36 : 32) : (totalCharLen <= 520 ? 42 : 36);
          const bL = measureTextBlock(ctx, bodyText, cw - 28, {
            size: startSize, min: 24, maxLines: 26, maxHeight: maxBodyH, font: s.font, weight: 400, lineHeight: 1.5, paraGapRatio: 0.44
          });
          const extraRoom = Math.max(0, maxBodyH - bL.height);
          const bodyY = contentStartY + (extraRoom > 80 ? Math.round(extraRoom * 0.35) : 0) + Math.round(bL.size * 0.72);
          ctx.fillStyle = hexToRgba(s.accent, 0.45);
          ctx.fillRect(padX, bodyY - Math.round(bL.size * 0.72), 5, Math.min(bL.height, 260));
          drawTextBlock(ctx, bodyText, padX + 26, bodyY, cw - 28, {
            size: startSize, min: 24, maxLines: 26, maxHeight: maxBodyH, color: s.ink, font: s.font, weight: 400, lineHeight: 1.5, paraGapRatio: 0.44
          });
        }
      }
    }
    ctx.restore();

    // Thin Top Watermark & Thin Bottom Source always painted cleanly on top
    drawFixedHeader(ctx, tpl, data, badgeText);
    drawFixedFooter(ctx, data, slideIdx === totalSlides - 1 ? data.source : data.cta, slideIdx === totalSlides - 1);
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

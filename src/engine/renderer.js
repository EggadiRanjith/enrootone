(() => {
  const W = 1080;
  const H = 1920;
  const HEADER_H = 138;
  const FOOTER_Y = 1796;
  const STAGE_H = FOOTER_Y - HEADER_H; // 1658px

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
    summary: 'Concise supporting context designed to keep every card posture balanced, legible, and ready to publish.',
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
    const merged = { ...DEFAULT_DATA, ...(window.PRESSROOM_INPUT || {}), ...(window.TERVIQ_INPUT || {}), ...(window.ENROOTONE_INPUT || {}), ...raw };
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

  // FIXED HEADER (y: 0..138) — never changes across templates or slides
  function drawFixedHeader(ctx, tpl, data, slideBadge) {
    ctx.fillStyle = FIXED_CHROME.bg;
    ctx.fillRect(0, 0, W, HEADER_H);

    ctx.font = '700 38px "Newsreader", Georgia, serif';
    ctx.fillStyle = FIXED_CHROME.ink;
    ctx.fillText('EnrootOne', 64, 80);
    const wordW = ctx.measureText('EnrootOne').width;

    let brandEnd = 64 + wordW + 2;
    if (data.brandSuffix) {
      ctx.font = '700 38px "Newsreader", Georgia, serif';
      ctx.fillStyle = FIXED_CHROME.accent;
      ctx.fillText('.', 64 + wordW + 1, 80);
      const dotW = ctx.measureText('.').width;

      ctx.font = '700 21px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillStyle = FIXED_CHROME.muted;
      ctx.fillText(data.brandSuffix, 64 + wordW + dotW + 2, 79);
      const suffixW = ctx.measureText(data.brandSuffix).width;
      brandEnd = 64 + wordW + dotW + suffixW + 2;
    }
    ctx.fillStyle = FIXED_CHROME.rule;
    ctx.fillRect(brandEnd + 18, 50, 2, 34);

    const sourceX = brandEnd + 34;
    const rightColReserve = 330;
    ctx.fillStyle = FIXED_CHROME.muted;
    ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(data.source.toUpperCase(), sourceX, 74, Math.max(140, W - 64 - sourceX - rightColReserve));

    ctx.textAlign = 'right';
    ctx.fillStyle = FIXED_CHROME.ink;
    ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(slideBadge || `#${tpl.number}`, W - 64, 68, 280);
    ctx.fillStyle = FIXED_CHROME.subtle;
    ctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(tpl.name.toUpperCase(), W - 64, 94, 320);
    ctx.textAlign = 'left';

    ctx.fillStyle = FIXED_CHROME.rule;
    ctx.fillRect(0, HEADER_H - 2, W, 2);
  }

  // FIXED FOOTER (y: 1796..1920) — never changes across templates or slides
  function drawFixedFooter(ctx, data, rightText, isLastSlide = false) {
    ctx.fillStyle = FIXED_CHROME.bg;
    ctx.fillRect(0, FOOTER_Y, W, H - FOOTER_Y);

    ctx.fillStyle = FIXED_CHROME.rule;
    ctx.fillRect(0, FOOTER_Y, W, 2);

    ctx.fillStyle = FIXED_CHROME.ink;
    ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(data.meta, 64, FOOTER_Y + 56, W - 460);

    ctx.fillStyle = FIXED_CHROME.subtle;
    ctx.font = '700 12px "Plus Jakarta Sans", Arial, sans-serif';
    const brandPrefix = (data.brandBadge || 'ENROOTONE').toUpperCase();
    const subFooter = (isLastSlide && data.imageCredit)
      ? `${brandPrefix}  ·  ${data.imageCredit.toUpperCase()}`
      : `${brandPrefix}  ·  EDITORIAL EDITION`;
    ctx.fillText(subFooter, 64, FOOTER_Y + 86, W - 460);

    ctx.textAlign = 'right';
    ctx.fillStyle = FIXED_CHROME.accent;
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(rightText || data.cta, W - 64, FOOTER_Y + 66);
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

  // 11 Editorial Stage Engines (all strictly bounded inside y: 138 .. 1796)
  const POSTURES = {
    'full-photo-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const centered = v % 3 === 2;
      const xPos = centered ? W / 2 : 64;
      const align = centered ? 'center' : 'left';

      const headL = measureTextBlock(ctx, data.headline, 936, { size: 68, min: 44, maxLines: 4, font: s.font });
      const sumL = measureTextBlock(ctx, data.summary, 900, { size: 30, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });

      const bottomAnchor = FOOTER_Y - 102;
      const sumY = bottomAnchor - sumL.height + sumL.size * 0.85;
      const headY = sumY - 34 - headL.height + headL.size * 0.85;
      const kickerY = headY - 68;

      drawImageSlot(ctx, img, 0, HEADER_H, W, STAGE_H, tpl, 0);
      const gradTopRatio = Math.max(0.28, (kickerY - 180 - HEADER_H) / STAGE_H);
      drawGradient(ctx, 0, HEADER_H, W, STAGE_H, [
        [0, 'rgba(8,10,14,0.12)'],
        [gradTopRatio, 'rgba(8,10,14,0.18)'],
        [Math.min(0.82, gradTopRatio + 0.24), 'rgba(8,10,14,0.84)'],
        [1, 'rgba(8,10,14,0.96)']
      ]);

      if (v % 2 === 1 && !centered) {
        ctx.fillStyle = s.accent;
        ctx.fillRect(64, kickerY - 46, 88, 6);
      }
      if (!centered) {
        drawKickerBadge(ctx, data.kicker, 64, kickerY, tpl, true);
      } else {
        ctx.fillStyle = s.accent;
        ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(data.kicker.toUpperCase(), W / 2, kickerY - 6);
        ctx.textAlign = 'left';
      }
      drawTextBlock(ctx, data.headline, xPos, headY, 936, { size: 68, min: 44, maxLines: 4, color: '#ffffff', font: s.font, align, shadow: true });
      drawTextBlock(ctx, data.summary, xPos, sumY, 900, { size: 30, min: 22, maxLines: 3, color: 'rgba(255,255,255,0.9)', weight: 400, lineHeight: 1.42, align, shadow: true });
    },

    'photo-above-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const photoH = v % 2 === 0 ? 840 : 760;
      const photoY = HEADER_H;
      const panelY = photoY + photoH;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, photoY, W, photoH, tpl, 0);

      if (v % 3 === 1) {
        drawElevatedCard(ctx, 48, panelY - 56, W - 96, FOOTER_Y - panelY + 24, s.radius + 8, s, 'top');
      } else {
        ctx.fillStyle = s.surface;
        ctx.fillRect(0, panelY, W, FOOTER_Y - panelY);
        ctx.fillStyle = s.accent;
        ctx.fillRect(0, panelY, W, 8);
      }
      const padX = v % 3 === 1 ? 88 : 68;
      const textY = panelY + (v % 3 === 1 ? 26 : 86);
      drawKickerBadge(ctx, data.kicker, padX, textY, tpl);
      const h = drawTextBlock(ctx, data.headline, padX, textY + 82, W - padX * 2, { size: 60, min: 38, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, padX, textY + 114 + h.height, W - padX * 2, { size: 29, min: 22, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });
    },

    'dark-masthead-photo'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);

      const bandH = 148;
      const bandBg = v % 2 === 0 ? '#121519' : s.accent;
      const bandFg = v % 2 === 0 ? '#ffffff' : s.accentInk;
      ctx.fillStyle = bandBg;
      ctx.fillRect(0, HEADER_H, W, bandH);
      ctx.fillStyle = v % 2 === 0 ? s.accent : '#121519';
      ctx.fillRect(0, HEADER_H + bandH, W, 8);

      ctx.fillStyle = bandFg;
      ctx.font = fontStack('serif', 400, 46);
      ctx.fillText(tpl.name, 64, HEADER_H + 86);
      ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(data.kicker.toUpperCase(), 64, HEADER_H + 120);

      drawImageSlot(ctx, img, 64, HEADER_H + bandH + 40, W - 128, 650, tpl, s.radius + 4);
      const h = drawTextBlock(ctx, data.headline, 64, HEADER_H + bandH + 762, 952, { size: 60, min: 40, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 64, HEADER_H + bandH + 796 + h.height, 930, { size: 29, min: 22, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });
    },

    'type-first-image-below'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);
      ctx.fillStyle = s.accent;
      ctx.fillRect(68, HEADER_H + 54, v % 2 === 0 ? 116 : W - 136, 6);
      drawKickerBadge(ctx, data.kicker, 68, HEADER_H + 132, tpl);
      const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 228, W - 136, { size: 70, min: 42, maxLines: 4, color: s.ink, font: s.font, lineHeight: 1.15 });
      const sumY = HEADER_H + 266 + h.height;
      const sum = drawTextBlock(ctx, data.summary, 68, sumY, W - 156, { size: 30, min: 22, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });
      const imgTop = Math.min(HEADER_H + 900, Math.max(HEADER_H + 540, sumY + sum.height + 44));
      const imgH = (FOOTER_Y - 72) - imgTop;
      if (img) {
        drawImageSlot(ctx, img, 68, imgTop, W - 136, imgH, tpl, s.radius + 6);
      } else {
        drawElevatedCard(ctx, 68, imgTop, W - 136, imgH, s.radius + 8, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('IN THIS BRIEFING', 112, imgTop + 58);
        const leadPreview = data.slides[0]?.body || data.summary;
        drawTextBlock(ctx, leadPreview, 112, imgTop + 124, W - 224, {
          size: 32, min: 24, maxLines: Math.max(4, Math.floor((imgH - 220) / 50)), color: s.ink, font: s.font, weight: 400, lineHeight: 1.5
        });
        ctx.fillStyle = s.muted;
        ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${data.source.toUpperCase()}  ·  READ FULL REPORT ON NEXT SLIDE →`, 112, imgTop + imgH - 42, W - 224);
      }
    },

    'ticker-band'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, HEADER_H, W, 800, tpl, 0);

      const bandY = HEADER_H + 770;
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, bandY, W, 100);
      ctx.fillStyle = s.accentInk;
      ctx.beginPath();
      ctx.arc(80, bandY + 50, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 24px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`${data.kicker.toUpperCase()}  ·  DEVELOPING WIRE`, 108, bandY + 58);

      if (v % 2 === 1) {
        ctx.fillStyle = s.dark ? '#0f1215' : '#1b1f23';
        ctx.fillRect(0, bandY + 100, W, 48);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${data.source.toUpperCase()}  •  ${data.meta.toUpperCase()}  •  VERIFIED DESK`, 64, bandY + 130);
      }

      const bodyY = bandY + (v % 2 === 1 ? 225 : 185);
      const h = drawTextBlock(ctx, data.headline, 64, bodyY, 952, { size: 62, min: 40, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 64, bodyY + 32 + h.height, 920, { size: 29, min: 22, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });
    },

    'side-accent-report'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const rightSide = v % 2 === 1;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      ctx.fillStyle = s.accent;
      ctx.fillRect(rightSide ? W - 26 : 0, HEADER_H, 26, STAGE_H);

      const x = rightSide ? 64 : 84;
      drawKickerBadge(ctx, data.kicker, x, HEADER_H + 92, tpl);
      const h = drawTextBlock(ctx, data.headline, x, HEADER_H + 188, 916, { size: 64, min: 40, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, x, HEADER_H + 224 + h.height, 880, { size: 29, min: 22, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });
      if (img) {
        drawImageSlot(ctx, img, x, HEADER_H + 885, 916, 710, tpl, s.radius);
      } else {
        const cardY = HEADER_H + 885;
        drawElevatedCard(ctx, x, cardY, 916, 710, s.radius + 8, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('DISPATCH SUMMARY', x + 44, cardY + 62);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, x + 44, cardY + 132, 828, {
          size: 32, min: 24, maxLines: 8, color: s.ink, font: s.font, weight: 400, lineHeight: 1.5
        });
      }
    },

    'split-photo-left'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const splitW = v % 2 === 0 ? 450 : 490;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawImageSlot(ctx, img, 0, HEADER_H, splitW, STAGE_H, tpl, 0);
      ctx.fillStyle = s.accent;
      ctx.fillRect(splitW, HEADER_H, 10, STAGE_H);

      const rightX = splitW + 52;
      const rightW = W - rightX - 52;
      drawKickerBadge(ctx, data.kicker, rightX, HEADER_H + 130, tpl);
      const h = drawTextBlock(ctx, data.headline, rightX, HEADER_H + 225, rightW, { size: 54, min: 34, maxLines: 6, color: s.ink, font: s.font, lineHeight: 1.2 });
      drawTextBlock(ctx, data.summary, rightX, HEADER_H + 270 + h.height, rightW, { size: 28, min: 21, maxLines: 5, color: s.muted, weight: 400, lineHeight: 1.48 });

      const coverCallout = (data.slides[0]?.body || '').split(/\n+/)[1] || data.slides[1]?.body || data.slides[0]?.body || data.meta;
      drawElevatedCard(ctx, rightX, HEADER_H + 1320, rightW, 220, s.radius + 6, s, 'left');
      ctx.fillStyle = s.accent;
      ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('KEY HIGHLIGHT', rightX + 32, HEADER_H + 1368);
      drawTextBlock(ctx, coverCallout, rightX + 32, HEADER_H + 1412, rightW - 60, { size: 23, min: 18, maxLines: 3, color: s.ink, weight: 500, lineHeight: 1.36 });
    },

    'public-service-card'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);

      if (v % 3 === 1) {
        drawImageSlot(ctx, img, 68, HEADER_H + 46, 944, 540, tpl, s.radius + 4);
        drawKickerBadge(ctx, data.kicker, 68, HEADER_H + 660, tpl);
        const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 740, 944, { size: 56, min: 36, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 68, HEADER_H + 772 + h.height, 920, { size: 28, min: 21, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const cardY = HEADER_H + 1220;
        drawElevatedCard(ctx, 68, cardY, 456, 336, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY HIGHLIGHT', 98, cardY + 56);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 98, cardY + 108, 396, { size: 25, min: 19, maxLines: 5, color: s.ink, weight: 500, lineHeight: 1.38 });

        drawElevatedCard(ctx, 556, cardY, 456, 336, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('REPORTED BY', 586, cardY + 56);
        drawTextBlock(ctx, `${data.source} · ${data.meta}`, 586, cardY + 108, 396, { size: 26, min: 20, maxLines: 4, color: s.ink, weight: 600, lineHeight: 1.4 });
      } else if (v % 3 === 2) {
        roundedRect(ctx, 68, HEADER_H + 48, 944, 112, s.radius + 4, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('PUBLIC BRIEFING', 100, HEADER_H + 90);
        ctx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${data.kicker.toUpperCase()}  ·  ${data.source}`, 100, HEADER_H + 128, 880);

        const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 240, 944, { size: 58, min: 38, maxLines: 3, color: s.ink, font: s.font });
        const sumY = HEADER_H + 272 + h.height;
        const sum = drawTextBlock(ctx, data.summary, 68, sumY, 920, { size: 28, min: 21, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
        const imgTop = Math.min(HEADER_H + 800, Math.max(HEADER_H + 620, sumY + sum.height + 44));
        drawImageSlot(ctx, img, 68, imgTop, 944, (FOOTER_Y - 72) - imgTop, tpl, s.radius + 6);
      } else {
        drawKickerBadge(ctx, data.kicker, 68, HEADER_H + 92, tpl);
        const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 184, 944, { size: 58, min: 38, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 68, HEADER_H + 216 + h.height, 920, { size: 28, min: 21, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.45 });

        const stripY = HEADER_H + 690;
        drawElevatedCard(ctx, 68, stripY, 944, 146, s.radius + 4, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY TAKEAWAY', 106, stripY + 46);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 106, stripY + 86, 872, {
          size: 24, min: 19, maxLines: 2, color: s.ink, weight: 600, lineHeight: 1.28
        });

        drawImageSlot(ctx, img, 68, stripY + 186, 944, (FOOTER_Y - 72) - (stripY + 186), tpl, s.radius + 4);
      }
    },

    'data-explainer-blocks'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      drawStageBorder(ctx, s, true);

      if (v % 3 === 2) {
        drawKickerBadge(ctx, data.kicker, 68, HEADER_H + 92, tpl);
        const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 180, 944, { size: 58, min: 38, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 68, HEADER_H + 212 + h.height, 920, { size: 28, min: 21, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const kpiY = HEADER_H + 605;
        roundedRect(ctx, 68, kpiY, 944, 256, s.radius + 6, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.statLabel, 102, kpiY + 56, 356);
        drawFittedMetric(ctx, data.statValue, 102, kpiY + 192, 356, {
          maxSize: 118, minSize: 52, font: s.font, weight: 700, color: s.accentInk
        });
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(480, kpiY + 38, 2, 180);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, 514, kpiY + 72, 464, {
          size: 27, min: 20, maxLines: 4, color: s.accentInk, weight: 500, lineHeight: 1.4
        });

        drawImageSlot(ctx, img, 68, kpiY + 292, 944, (FOOTER_Y - 72) - (kpiY + 292), tpl, s.radius + 4);
      } else {
        drawImageSlot(ctx, img, 68, HEADER_H + 46, 944, 480, tpl, s.radius + 4);
        drawKickerBadge(ctx, data.kicker, 68, HEADER_H + 600, tpl);
        const h = drawTextBlock(ctx, data.headline, 68, HEADER_H + 680, 944, { size: 58, min: 38, maxLines: 3, color: s.ink, font: s.font });
        drawTextBlock(ctx, data.summary, 68, HEADER_H + 712 + h.height, 920, { size: 28, min: 21, maxLines: 2, color: s.muted, weight: 400, lineHeight: 1.42 });

        const boxY = HEADER_H + 1155;
        const kpiX = v % 3 === 1 ? 556 : 68;
        const expX = v % 3 === 1 ? 68 : 556;

        roundedRect(ctx, kpiX, boxY, 456, 415, s.radius + 6, s.accent);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.statLabel, kpiX + 32, boxY + 58, 392);
        drawFittedMetric(ctx, data.statValue, kpiX + 32, boxY + 228, 392, {
          maxSize: 124, minSize: 52, font: s.font, weight: 700, color: s.accentInk
        });
        ctx.fillStyle = s.accentInk;
        ctx.font = '500 20px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.meta, kpiX + 32, boxY + 356, 392);

        drawElevatedCard(ctx, expX, boxY, 456, 415, s.radius + 6, s, 'top');
        ctx.fillStyle = s.accent;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('KEY EXPLAINER', expX + 32, boxY + 58);
        drawTextBlock(ctx, data.slides[0]?.body || data.summary, expX + 32, boxY + 118, 392, { size: 28, min: 20, maxLines: 5, color: s.ink, weight: 500, lineHeight: 1.42 });
      }
    },

    'framed-photo-panel'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      ctx.fillStyle = v % 2 === 0 ? s.accent : (s.dark ? '#111418' : '#222522');
      ctx.fillRect(0, HEADER_H, W, STAGE_H);
      roundedRect(ctx, 44, HEADER_H + 34, W - 88, STAGE_H - 68, s.radius + 8, s.surface);
      drawImageSlot(ctx, img, 80, HEADER_H + 70, W - 160, 720, tpl, s.radius + 2);
      roundedRect(ctx, 80, HEADER_H + 820, W - 160, 745, s.radius + 2, s.bg, s.line, 1.5);
      drawKickerBadge(ctx, data.kicker, 116, HEADER_H + 912, tpl);
      const h = drawTextBlock(ctx, data.headline, 116, HEADER_H + 998, W - 232, { size: 58, min: 38, maxLines: 4, color: s.ink, font: s.font });
      drawTextBlock(ctx, data.summary, 116, HEADER_H + 1034 + h.height, W - 232, { size: 28, min: 21, maxLines: 3, color: s.muted, weight: 400, lineHeight: 1.44 });
    },

    'sports-score-cover'(ctx, tpl, data, img) {
      const s = tpl.style;
      const v = tpl.variant || 0;
      const headL = measureTextBlock(ctx, data.headline, 952, { size: 64, min: 42, maxLines: 3, font: s.font });
      const sumL = measureTextBlock(ctx, data.summary, 910, { size: 30, min: 22, maxLines: 3, weight: 400, lineHeight: 1.42 });
      const sumY = (FOOTER_Y - 102) - sumL.height + sumL.size * 0.85;
      const headY = sumY - 34 - headL.height + headL.size * 0.85;
      const kickerY = headY - 68;

      drawImageSlot(ctx, img, 0, HEADER_H, W, STAGE_H, tpl, 0);
      const gradTopRatio = Math.max(0.28, (kickerY - 180 - HEADER_H) / STAGE_H);
      drawGradient(ctx, 0, HEADER_H, W, STAGE_H, [
        [0, 'rgba(6,16,12,0.16)'],
        [gradTopRatio, 'rgba(6,16,12,0.14)'],
        [Math.min(0.82, gradTopRatio + 0.24), 'rgba(6,16,12,0.86)'],
        [1, 'rgba(6,16,12,0.97)']
      ]);

      const scoreY = v % 2 === 0 ? kickerY - 122 : HEADER_H + 56;
      ctx.font = '700 24px "Plus Jakarta Sans", Arial, sans-serif';
      const scorePillW = Math.max(260, Math.min(952, ctx.measureText(data.score).width + 58));
      roundedRect(ctx, 64, scoreY, scorePillW, 74, 8, s.accent);
      ctx.fillStyle = s.accentInk;
      ctx.fillText(data.score, 92, scoreY + 46, scorePillW - 56);

      drawKickerBadge(ctx, data.kicker, 64, kickerY, tpl, true);
      drawTextBlock(ctx, data.headline, 64, headY, 952, { size: 64, min: 42, maxLines: 3, color: '#ffffff', font: s.font, shadow: true });
      drawTextBlock(ctx, data.summary, 64, sumY, 910, { size: 30, min: 22, maxLines: 3, color: 'rgba(255,255,255,0.9)', weight: 400, lineHeight: 1.42, shadow: true });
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
      const engine = POSTURES[tpl.posture] || POSTURES['photo-above-panel'];
      engine(ctx, tpl, data, slideImg);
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

      const padX = tpl.posture === 'framed-photo-panel' ? 84 : 64;
      const cw = W - padX * 2;
      const hasSlideImage = Boolean(slideImg) && !slide.textOnly;
      const isLastSlide = slideIdx === totalSlides - 1;
      const sectionTitle = stripSlidePrefix(slide.title) || (slide.type === 'full-story' ? 'Full Story' : 'Story Report');

      // Subtle modern architectural ambient depth behind slide sheets
      const ambTop = ctx.createRadialGradient(W * 0.88, HEADER_H + 160, 20, W * 0.88, HEADER_H + 160, 760);
      ambTop.addColorStop(0, hexToRgba(s.accent, s.dark ? 0.14 : 0.075));
      ambTop.addColorStop(1, hexToRgba(s.accent, 0));
      ctx.fillStyle = ambTop;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);

      const ambBot = ctx.createRadialGradient(W * 0.14, FOOTER_Y - 180, 20, W * 0.14, FOOTER_Y - 180, 680);
      ambBot.addColorStop(0, hexToRgba(s.accent, s.dark ? 0.08 : 0.045));
      ambBot.addColorStop(1, hexToRgba(s.accent, 0));
      ctx.fillStyle = ambBot;
      ctx.fillRect(0, HEADER_H, W, STAGE_H);

      // Top section eyebrow + sleek visual reading progress capsule
      drawKickerBadge(ctx, sectionTitle, padX, HEADER_H + 64, tpl);
      const progW = 112;
      const progX = W - padX - progW;
      const progY = HEADER_H + 46;
      roundedRect(ctx, progX, progY, progW, 8, 4, s.line);
      roundedRect(ctx, progX, progY, Math.max(18, Math.round(progW * ((slideIdx + 1) / Math.max(1, totalSlides)))), 8, 4, s.accent);

      ctx.textAlign = 'right';
      ctx.fillStyle = s.muted;
      ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(data.kicker.toUpperCase(), progX - 18, HEADER_H + 55, cw * 0.42);
      ctx.textAlign = 'left';
      ctx.fillStyle = s.line;
      ctx.fillRect(padX, HEADER_H + 92, cw, 1.5);

      const availTop = HEADER_H + 116;
      const availBottom = FOOTER_Y - 76;
      const availH = availBottom - availTop; // ~1466px generous reading stage

      const drawCreditsBar = (cardX, cardW, barY) => {
        const creditLine = slide.caption
          || (`CREDITS · SOURCE: ${data.source.toUpperCase()}` + (data.imageCredit ? ` · ${data.imageCredit.toUpperCase()}` : ''));
        roundedRect(ctx, cardX, barY, cardW, 64, s.radius + 6, hexToRgba(s.accent, s.dark ? 0.16 : 0.075), hexToRgba(s.accent, 0.25), 1.5);
        ctx.fillStyle = s.ink;
        ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(creditLine, cardX + 26, barY + 38, cardW - 52);
      };

      const drawSwipeChip = (cardX, cardW, barY) => {
        const chipW = 246;
        const chipX = cardX + cardW - chipW;
        roundedRect(ctx, chipX, barY + 6, chipW, 50, 25, hexToRgba(s.accent, s.dark ? 0.18 : 0.09), hexToRgba(s.accent, 0.28), 1.5);
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('KEEP READING →', chipX + chipW / 2, barY + 36);
        ctx.textAlign = 'left';
      };

      if (slide.type === 'quote') {
        const sheetY = availTop + 8;
        const sheetH = availH - 16;
        const innerX = padX + 56;
        const innerW = cw - 112;
        const qText = slide.body || 'Quote text goes here.';
        const capText = slide.caption || data.source;

        if (hasSlideImage) {
          const photoH = 480;
          drawImageSlot(ctx, slideImg, padX, sheetY, cw, photoH, tpl, s.radius + 6);
          const cardY = sheetY + photoH + 28;
          const cardH = sheetH - photoH - 28;
          drawElevatedCard(ctx, padX, cardY, cw, cardH, s.radius + 8, s, 'left');

          const qL = measureTextBlock(ctx, qText, innerW, { size: 52, min: 32, maxLines: 8, maxHeight: cardH - 260, font: 'serif', lineHeight: 1.36 });
          ctx.fillStyle = hexToRgba(s.accent, 0.14);
          ctx.font = '700 220px Georgia, serif';
          ctx.fillText('“', innerX - 18, cardY + 190);
          const textY = cardY + Math.max(176, Math.round((cardH - qL.height - 96) * 0.48));
          drawTextBlock(ctx, qText, innerX, textY, innerW, { size: 52, min: 32, maxLines: 8, maxHeight: cardH - 260, color: s.ink, font: 'serif', lineHeight: 1.36 });
          ctx.fillStyle = s.accent;
          ctx.fillRect(innerX, textY + qL.height + 24, 92, 5);
          ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
          roundedRect(ctx, innerX, textY + qL.height + 54, Math.min(innerW, Math.max(200, ctx.measureText(capText).width + 64)), 52, 26, s.bg, s.line, 1.5);
          ctx.fillStyle = s.ink;
          ctx.fillText(capText, innerX + 28, textY + qL.height + 87, innerW - 56);
        } else {
          drawElevatedCard(ctx, padX, sheetY, cw, sheetH, s.radius + 8, s, 'left');
          // Subtle tinted editorial header zone at top of quote sheet
          ctx.save();
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') ctx.roundRect(padX, sheetY, cw, sheetH, s.radius + 8);
          else ctx.rect(padX, sheetY, cw, sheetH);
          ctx.clip();
          const hL = measureTextBlock(ctx, data.headline, innerW, { size: 36, min: 26, maxLines: 2, font: s.font, weight: 600, lineHeight: 1.24 });
          const headerBandH = 88 + hL.height;
          ctx.fillStyle = hexToRgba(s.accent, s.dark ? 0.12 : 0.055);
          ctx.fillRect(padX, sheetY, cw, headerBandH);
          ctx.restore();

          drawTextBlock(ctx, data.headline, innerX, sheetY + 58, innerW, { size: 36, min: 26, maxLines: 2, color: s.muted, font: s.font, weight: 600, lineHeight: 1.24 });
          const divY = sheetY + 88 + hL.height;
          ctx.fillStyle = s.line;
          ctx.fillRect(padX, divY, cw, 1.5);

          const bodyZoneTop = divY + 46;
          const bodyZoneH = (sheetY + sheetH - 130) - bodyZoneTop;
          const qL = measureTextBlock(ctx, qText, innerW, { size: 62, min: 36, maxLines: 10, maxHeight: bodyZoneH - 210, font: 'serif', lineHeight: 1.36 });
          // Sculptural watermark glyph
          ctx.fillStyle = hexToRgba(s.accent, 0.10);
          ctx.font = '700 320px Georgia, serif';
          ctx.fillText('“', innerX - 24, bodyZoneTop + 210);

          const blockTotalH = 70 + qL.height + 96;
          const qStartY = bodyZoneTop + Math.max(84, Math.round((bodyZoneH - blockTotalH) * 0.44)) + 44;
          drawTextBlock(ctx, qText, innerX, qStartY, innerW, { size: 62, min: 36, maxLines: 10, maxHeight: bodyZoneH - 210, color: s.ink, font: 'serif', lineHeight: 1.36 });
          ctx.fillStyle = s.accent;
          ctx.fillRect(innerX, qStartY + qL.height + 28, 96, 5);

          ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
          const pillW = Math.min(innerW, Math.max(240, ctx.measureText(capText).width + 72));
          roundedRect(ctx, innerX, qStartY + qL.height + 64, pillW, 56, 28, s.bg, s.line, 1.5);
          ctx.fillStyle = s.accent;
          ctx.beginPath();
          ctx.arc(innerX + 26, qStartY + qL.height + 92, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = s.ink;
          ctx.fillText(capText, innerX + 46, qStartY + qL.height + 99, pillW - 64);

          if (isLastSlide) drawCreditsBar(innerX, innerW, sheetY + sheetH - 102);
          else drawSwipeChip(innerX, innerW, sheetY + sheetH - 96);
        }
      } else if (slide.type === 'stat') {
        const sheetY = availTop + 8;
        const sheetH = availH - 16;
        const innerX = padX + 56;
        const innerW = cw - 112;
        const bodyText = slide.body || 'Context explaining this number.';

        const hL = measureTextBlock(ctx, data.headline, cw, { size: 36, min: 26, maxLines: 2, font: s.font, weight: 600, lineHeight: 1.24 });
        drawTextBlock(ctx, data.headline, padX, sheetY + 34, cw, { size: 36, min: 26, maxLines: 2, color: s.muted, font: s.font, weight: 600, lineHeight: 1.24 });
        const topStart = sheetY + 56 + hL.height;
        const remH = sheetY + sheetH - topStart;

        const photoH = hasSlideImage ? 350 : 0;
        const heroH = hasSlideImage ? 370 : 510;
        const descH = remH - heroH - 28 - (hasSlideImage ? photoH + 28 : 0);
        let curY = topStart + 12;

        if (hasSlideImage) {
          drawImageSlot(ctx, slideImg, padX, curY, cw, photoH, tpl, s.radius + 6);
          curY += photoH + 28;
        }
        roundedRect(ctx, padX, curY, cw, heroH, s.radius + 10, s.accent);
        // Concentric geometric depth rings inside hero KPI block
        ctx.save();
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(padX, curY, cw, heroH, s.radius + 10);
        else ctx.rect(padX, curY, cw, heroH);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(padX + cw * 0.85, curY + heroH * 0.25, 220, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(padX + cw * 0.85, curY + heroH * 0.25, 340, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = s.accentInk;
        ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`KEY METRIC  ·  ${data.kicker.toUpperCase()}`, W / 2, curY + Math.round(heroH * 0.23));
        ctx.textAlign = 'left';
        drawFittedMetric(ctx, slide.metric || '00%', W / 2, curY + Math.round(heroH * 0.68), cw - 96, {
          maxSize: 196, minSize: 72, font: s.font, weight: 700, color: s.accentInk, align: 'center'
        });

        const descY = curY + heroH + 28;
        drawElevatedCard(ctx, padX, descY, cw, descH, s.radius + 8, s, 'left');
        ctx.fillStyle = s.accent;
        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('WHAT IT MEANS', innerX, descY + 62);
        const textSpaceH = descH - 210;
        const bL = measureTextBlock(ctx, bodyText, innerW, { size: 46, min: 30, maxLines: 10, maxHeight: textSpaceH, font: s.font, lineHeight: 1.44 });
        const textStartY = descY + 96 + Math.max(12, Math.round((textSpaceH - bL.height) * 0.35)) + Math.round(bL.size * 0.72);
        drawTextBlock(ctx, bodyText, innerX, textStartY, innerW, { size: 46, min: 30, maxLines: 10, maxHeight: textSpaceH, color: s.ink, font: s.font, lineHeight: 1.44 });
        if (isLastSlide) drawCreditsBar(innerX, innerW, descY + descH - 96);
        else drawSwipeChip(innerX, innerW, descY + descH - 88);
      } else if (slide.type === 'photo') {
        const sheetY = availTop + 8;
        const sheetH = availH - 16;
        const innerW = cw - 96;
        const capBody = slide.body || 'Observation for this slide.';
        if (slide.textOnly || !slideImg) {
          drawElevatedCard(ctx, padX, sheetY, cw, sheetH, s.radius + 8, s, 'top');
          const bL = measureTextBlock(ctx, capBody, innerW, { size: 52, min: 32, maxLines: 14, maxHeight: sheetH - 240, font: s.font, weight: 500, lineHeight: 1.46 });
          const textStartY = sheetY + Math.round((sheetH - 120 - bL.height) / 2) + Math.round(bL.size * 0.78);
          drawTextBlock(ctx, capBody, padX + 48, textStartY, innerW, { size: 52, min: 32, maxLines: 14, maxHeight: sheetH - 240, color: s.ink, font: s.font, weight: 500, lineHeight: 1.46 });
          if (isLastSlide) drawCreditsBar(padX + 48, innerW, sheetY + sheetH - 102);
          else drawSwipeChip(padX + 48, innerW, sheetY + sheetH - 94);
        } else {
          const photoH = 780;
          const cardH = sheetH - photoH - 28;
          drawImageSlot(ctx, slideImg, padX, sheetY, cw, photoH, tpl, s.radius + 6);
          const cardY = sheetY + photoH + 28;
          drawElevatedCard(ctx, padX, cardY, cw, cardH, s.radius + 8, s, 'top');
          const textSpaceH = cardH - 150;
          const bL = measureTextBlock(ctx, capBody, innerW, { size: 46, min: 28, maxLines: 8, maxHeight: textSpaceH, color: s.ink, weight: 500, lineHeight: 1.44 });
          const textStartY = cardY + Math.round((textSpaceH - bL.height) / 2) + Math.round(bL.size * 0.78) + 20;
          drawTextBlock(ctx, capBody, padX + 48, textStartY, innerW, { size: 46, min: 28, maxLines: 8, maxHeight: textSpaceH, color: s.ink, weight: 500, lineHeight: 1.44 });
          if (isLastSlide) drawCreditsBar(padX + 48, innerW, cardY + cardH - 96);
          else drawSwipeChip(padX + 48, innerW, cardY + cardH - 88);
        }
      } else if (slide.type === 'cta') {
        const sheetY = availTop + 16;
        const sheetH = availH - 32;
        const innerW = cw - 128;
        const cTitle = stripSlidePrefix(slide.title) || 'Follow For More';
        const cBody = slide.body || 'Save this post or follow for verified updates.';
        const photoH = hasSlideImage ? 460 : 0;
        const cardY = sheetY + (hasSlideImage ? photoH + 28 : 0);
        const cardH = sheetH - (hasSlideImage ? photoH + 28 : 0);

        if (hasSlideImage) drawImageSlot(ctx, slideImg, padX, sheetY, cw, photoH, tpl, s.radius + 6);
        roundedRect(ctx, padX, cardY, cw, cardH, s.radius + 10, s.accent);

        // Ambient highlight circle inside CTA poster
        ctx.save();
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(padX, cardY, cw, cardH, s.radius + 10);
        else ctx.rect(padX, cardY, cw, cardH);
        ctx.clip();
        const ctaGlow = ctx.createRadialGradient(padX + cw * 0.8, cardY + cardH * 0.2, 20, padX + cw * 0.8, cardY + cardH * 0.2, 620);
        ctaGlow.addColorStop(0, 'rgba(255,255,255,0.22)');
        ctaGlow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = ctaGlow;
        ctx.fillRect(padX, cardY, cw, cardH);
        ctx.restore();

        const tL = measureTextBlock(ctx, cTitle, innerW, { size: 74, min: 42, maxLines: 3, font: s.font, lineHeight: 1.18 });
        const bL = measureTextBlock(ctx, cBody, innerW, { size: 38, min: 26, maxLines: 5, weight: 400, lineHeight: 1.46 });
        const groupH = 88 + tL.height + 36 + bL.height;
        const groupTop = cardY + Math.max(96, Math.round((cardH - 220 - groupH) * 0.44));

        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(padX + 64, groupTop - 32, 92, 5);
        ctx.fillStyle = s.accentInk;
        ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(data.kicker.toUpperCase(), padX + 64, groupTop + 8);
        drawTextBlock(ctx, cTitle, padX + 64, groupTop + 84, innerW, { size: 74, min: 42, maxLines: 3, color: s.accentInk, font: s.font, lineHeight: 1.18 });
        drawTextBlock(ctx, cBody, padX + 64, groupTop + 120 + tL.height, innerW, { size: 38, min: 26, maxLines: 5, color: s.accentInk, weight: 400, lineHeight: 1.46 });

        const btnY = cardY + cardH - 168;
        roundedRect(ctx, padX + 64, btnY, innerW, 96, 48, s.surface);
        ctx.fillStyle = s.ink;
        ctx.font = '700 23px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isLastSlide ? (slide.caption || `CREDITS · ${data.source}`) : (slide.caption || data.source), W / 2, btnY + 57, innerW - 64);
        ctx.textAlign = 'left';
      } else {
        // Unified Premium Full-Page Story Reader Sheet (`point` & `full-story`)
        const sheetY = availTop + 8;
        const sheetH = availH - 16;
        const innerX = padX + 56;
        const innerW = cw - 112;
        const headText = data.headline;
        const bodyText = slide.body || data.summary;

        drawElevatedCard(ctx, padX, sheetY, cw, sheetH, s.radius + 8, s, 'top');

        let contentStartY = sheetY + 74;
        if (hasSlideImage) {
          const photoH = 420;
          drawImageSlot(ctx, slideImg, innerX, sheetY + 46, innerW, photoH, tpl, s.radius + 6);
          contentStartY = sheetY + photoH + 98;
        } else {
          // Dual-tone editorial header band inside sheet top
          const hL = measureTextBlock(ctx, headText, innerW, { size: 44, min: 30, maxLines: 3, font: s.font, lineHeight: 1.2 });
          const bandH = 120 + hL.height;
          ctx.save();
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') ctx.roundRect(padX, sheetY, cw, sheetH, s.radius + 8);
          else ctx.rect(padX, sheetY, cw, sheetH);
          ctx.clip();
          ctx.fillStyle = hexToRgba(s.accent, s.dark ? 0.13 : 0.055);
          ctx.fillRect(padX, sheetY + 8, cw, bandH);
          ctx.restore();

          ctx.fillStyle = s.accent;
          ctx.beginPath();
          ctx.arc(innerX + 6, sheetY + 50, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = s.muted;
          ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillText(data.meta.toUpperCase(), innerX + 20, sheetY + 55, innerW - 20);

          drawTextBlock(ctx, headText, innerX, sheetY + 104, innerW, { size: 44, min: 30, maxLines: 3, color: s.ink, font: s.font, lineHeight: 1.2 });
          ctx.fillStyle = s.line;
          ctx.fillRect(padX, sheetY + 8 + bandH, cw, 1.5);
          contentStartY = sheetY + 8 + bandH + 54;
        }

        const bottomReserve = 136;
        const maxBodyH = (sheetY + sheetH - bottomReserve) - contentStartY;
        const paras = String(bodyText || '').split(/\n+/).map(p => p.trim()).filter(Boolean);

        if (paras.length >= 2 && !hasSlideImage) {
          // Multi-paragraph visual spotlight: Highlight Paragraph 1 with tinted left-accent box, then clean prose below
          const leadText = paras[0];
          const restText = paras.slice(1).join('\n\n');
          const leadBoxW = innerW - 56;
          const totalCharLen = bodyText.length;
          const baseSize = totalCharLen <= 520 ? 40 : (totalCharLen <= 720 ? 35 : 31);

          const leadL = measureTextBlock(ctx, leadText, leadBoxW, {
            size: Math.min(42, baseSize + 2), min: 25, maxLines: 12, maxHeight: Math.round(maxBodyH * 0.50), font: s.font, weight: 600, lineHeight: 1.44
          });
          const leadBoxH = leadL.height + 44;
          const restMaxH = Math.max(160, maxBodyH - leadBoxH - 42);
          const restL = measureTextBlock(ctx, restText, innerW, {
            size: baseSize, min: 25, maxLines: 22, maxHeight: restMaxH, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.48
          });

          const totalContentH = leadBoxH + 40 + restL.height;
          const extraSpace = Math.max(0, maxBodyH - totalContentH);
          const leadBoxY = contentStartY + (extraSpace > 160 ? Math.round(extraSpace * 0.16) : 0);

          roundedRect(ctx, innerX, leadBoxY, innerW, leadBoxH, s.radius + 4, hexToRgba(s.accent, s.dark ? 0.13 : 0.05));
          ctx.fillStyle = s.accent;
          ctx.fillRect(innerX, leadBoxY + 12, 6, Math.max(24, leadBoxH - 24));
          drawTextBlock(ctx, leadText, innerX + 30, leadBoxY + 28 + Math.round(leadL.size * 0.72), leadBoxW, {
            size: Math.min(42, baseSize + 2), min: 25, maxLines: 12, maxHeight: Math.round(maxBodyH * 0.50), color: s.ink, font: s.font, weight: 600, lineHeight: 1.44
          });

          const restStartY = leadBoxY + leadBoxH + 44 + Math.round(restL.size * 0.72);
          drawTextBlock(ctx, restText, innerX, restStartY, innerW, {
            size: baseSize, min: 25, maxLines: 22, maxHeight: restMaxH, color: s.ink, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.48
          });
        } else {
          // Single-block editorial prose with subtle accent guide rail
          const bL = measureTextBlock(ctx, bodyText, innerW - 34, {
            size: 46, min: 28, maxLines: 28, maxHeight: maxBodyH, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.48
          });
          const extraRoom = Math.max(0, maxBodyH - bL.height);
          const bodyY = contentStartY + (extraRoom > 160 ? Math.round(extraRoom * 0.22) : 0);
          ctx.fillStyle = hexToRgba(s.accent, 0.35);
          ctx.fillRect(innerX, bodyY - Math.round(bL.size * 0.72), 5, Math.min(bL.height, 260));
          drawTextBlock(ctx, bodyText, innerX + 30, bodyY, innerW - 34, {
            size: 46, min: 28, maxLines: 28, maxHeight: maxBodyH, color: s.ink, font: s.font, weight: 400, lineHeight: 1.48, paraGapRatio: 0.48
          });
        }

        if (isLastSlide) {
          drawCreditsBar(innerX, innerW, sheetY + sheetH - 102);
        } else {
          drawSwipeChip(innerX, innerW, sheetY + sheetH - 96);
        }
      }
    }

    // Minimal carousel progress dots + very subtle swipe arrow on Slide 01
    if (totalSlides > 1 && totalSlides <= 12) {
      const darkBackdrop = (slideIdx === 0 && (tpl.posture === 'full-photo-cover' || tpl.posture === 'sports-score-cover'))
        || (slideIdx > 0 && tpl.posture === 'framed-photo-panel');
      const dotGap = 20;
      const startX = W / 2 - ((totalSlides - 1) * dotGap) / 2;
      const dotY = FOOTER_Y - 24;
      for (let d = 0; d < totalSlides; d++) {
        const active = d === slideIdx;
        ctx.fillStyle = active
          ? (darkBackdrop ? '#ffffff' : s.accent)
          : (darkBackdrop ? 'rgba(255,255,255,0.38)' : s.line);
        ctx.beginPath();
        ctx.arc(startX + d * dotGap, dotY, active ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (slideIdx === 0) {
        const ax = W - 82;
        const ay = FOOTER_Y - 34;
        ctx.fillStyle = darkBackdrop ? 'rgba(255,255,255,0.22)' : 'rgba(23,25,23,0.08)';
        ctx.beginPath();
        ctx.arc(ax, ay, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = darkBackdrop ? '#ffffff' : s.accent;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ax - 3, ay - 6);
        ctx.lineTo(ax + 4, ay);
        ctx.lineTo(ax - 3, ay + 6);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Fixed Header & Fixed Footer always painted cleanly on top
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
      : (slideObj?.textOnly ? '' : (slideObj?.imageUrl && slideObj.imageUrl !== data.imageUrl ? slideObj.imageUrl : ''));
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
        bodyInput.rows = slide.type === 'full-story' ? 4 : 2;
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
        canvas.height = 960;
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
          : `${total} slides ready at 1080 × 1920.`,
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
      data.slides.push({
        type: entry.type,
        title: clampText(entry.title, LIMITS.slideTitle),
        body: clampText(entry.body, maxBody, entry.type === 'full-story'),
        metric: clampText(entry.metric || '', LIMITS.slideMetric),
        caption: clampText(entry.caption || '', LIMITS.slideCaption),
        imageUrl: '',
        textOnly: entry.type !== 'photo'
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

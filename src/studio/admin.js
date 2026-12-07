(() => {
  const ENGINE = window.ENROOTONE_ENGINE || window.PRESSROOM_ENGINE;
  const MATCHER = window.ENROOTONE_MATCHER || window.TERVIQ_MATCHER;
  const TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  let activeChannels = ['ts-ap', 'india', 'usa', 'world'];
  const TEXT_FIRST_SET = new Set(MATCHER?.TEXT_FIRST_PRESET_IDS || ['post-008', 'post-009', 'post-010', 'post-013']);

  const channelMap = {};

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  async function fetchJsonSafe(url, fallback) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`);
      if (!res.ok) return fallback;
      return await res.json();
    } catch (_) {
      return fallback;
    }
  }

  function formatRelTime(ms) {
    if (!ms) return 'never';
    return new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  async function loadDashboardData() {
    const ledgerNote = document.getElementById('admin-ledger-note');
    const grid = document.getElementById('admin-channels-grid');
    if (!grid) return;

    const ROOT_PREFIX = (document.querySelector('script[src*="src/studio/"]')?.getAttribute('src') || '').startsWith('../') ? '../' : '';
    const reg = await fetchJsonSafe(`${ROOT_PREFIX}config/channels/registry.json`, null);
    if (Array.isArray(reg?.activeChannels) && reg.activeChannels.length) {
      activeChannels = reg.activeChannels;
    }

    const hasLocalRepoOut = ROOT_PREFIX === '../';
    const [inspectReport, ...perChannel] = await Promise.all([
      hasLocalRepoOut ? fetchJsonSafe(`${ROOT_PREFIX}out/inspect-report.json`, null) : Promise.resolve(null),
      ...activeChannels.map(async id => {
        const [cfg, state, pending] = await Promise.all([
          fetchJsonSafe(`${ROOT_PREFIX}config/channels/${id}.json`, { id, postingBrand: `enrootone.${id}.news`, feeds: [] }),
          fetchJsonSafe(`${ROOT_PREFIX}data/state/${id}.json`, { seen: {}, published: [], failed: [], blocked: [] }),
          fetchJsonSafe(`${ROOT_PREFIX}data/pending/${id}.json`, [])
        ]);
        channelMap[id] = cfg;
        return { id, cfg, state, pending };
      })
    ]);

    const chSel = document.getElementById('sim-channel');
    if (chSel) {
      const prevVal = chSel.value;
      chSel.innerHTML = perChannel.map(({ id, cfg }) => `<option value="${escHtml(id)}">${escHtml(id)} (${escHtml(cfg.postingBrand || id)})</option>`).join('');
      if (activeChannels.includes(prevVal)) chSel.value = prevVal;
    }

    if (ledgerNote) {
      const stagedNote = Array.isArray(reg?.stagedChannels) && reg.stagedChannels.length
        ? ` · Staged next: ${reg.stagedChannels.join(', ')}`
        : '';
      const nichesNote = Array.isArray(reg?.futureNiches) && reg.futureNiches.length
        ? ` · Planned niches: ${reg.futureNiches.join(', ')}`
        : '';
      if (window.location.protocol === 'file:') {
        ledgerNote.textContent = 'Opened via file:// — run "python -m http.server 8080" or "npx serve ." to load live JSON ledgers and inspect reports.';
      } else {
        ledgerNote.textContent = inspectReport
          ? `Loaded active channel ledgers + CLI snapshot (${formatRelTime(Date.parse(inspectReport.generatedAt))})${stagedNote}${nichesNote}.`
          : `Active pipeline healthy${stagedNote}${nichesNote}. Run "npm run inspect -- --live --save" locally to attach live feed diagnostics.`;
      }
    }

    grid.innerHTML = perChannel.map(({ id, cfg, state, pending }) => {
      const liveInfo = inspectReport?.channels?.[id]?.liveFindings || [];
      const pubList = Array.isArray(state.published) ? state.published : [];
      const blockedList = Array.isArray(state.blocked) ? state.blocked : [];
      const failedList = Array.isArray(state.failed) ? state.failed : [];
      const tplCounts = {};
      for (const p of pubList) {
        if (p?.presetId) tplCounts[p.presetId] = (tplCounts[p.presetId] || 0) + 1;
      }
      const tplSummary = Object.keys(tplCounts).length
        ? Object.entries(tplCounts).map(([k, v]) => `${k} (${v})`).join(', ')
        : 'No posts yet';

      const liveHtml = liveInfo.length
        ? `<div class="admin-sublist"><strong>Latest CLI Feed Probe</strong>${liveInfo.map((f, idx) => `
            <div class="admin-mini-row">
              <span><b>${escHtml(f.presetId)}</b> · ${escHtml(f.title.slice(0, 54))}…</span>
              <small>${escHtml(f.imageStatus)} · [${(f.slideCharCounts || []).join('/')}] chars · <b class="${f.gatePassed ? 'ok' : 'warn'}">${f.gatePassed ? 'PASS' : 'SKIP'}</b> · <button type="button" class="admin-inline-btn" data-sim-ch="${escHtml(id)}" data-sim-idx="${idx}">Simulate ↗</button></small>
            </div>`).join('')}</div>`
        : '';

      const blockHtml = blockedList.length
        ? `<div class="admin-sublist"><strong>Recent Skips / Gatekeeper Blocks</strong>${blockedList.slice(0, 3).map(b => `
            <div class="admin-mini-row">
              <span>${escHtml((b.title || b.id).slice(0, 58))}</span>
              <small class="warn">${escHtml((b.reasons || []).join('; '))}</small>
            </div>`).join('')}</div>`
        : '';

      const pubHtml = pubList.length
        ? `<div class="admin-sublist"><strong>Recent Published</strong>${pubList.slice(0, 3).map(p => `
            <div class="admin-mini-row">
              <span><b>${escHtml(p.presetId)}</b> · ${escHtml((p.title || p.id).slice(0, 56))}</span>
              <small>${p.slides || 0} slides · ${p.aiUsed ? 'AI' : 'Rules'} · ${formatRelTime(p.at)}</small>
            </div>`).join('')}</div>`
        : '';

      return `
        <article class="admin-channel-card">
          <div class="admin-ch-top">
            <div>
              <span class="admin-dot" style="background:${escHtml(cfg.accentHex || '#ad342b')}"></span>
              <strong>${escHtml(cfg.postingBrand || cfg.brandName || id)}</strong>
            </div>
            <code>${escHtml(id)} · ${cfg.feeds?.length || 0} feeds</code>
          </div>
          <div class="admin-kpis">
            <div><b>${pubList.length}</b><span>Published</span></div>
            <div><b>${Object.keys(state.seen || {}).length}</b><span>Seen IDs</span></div>
            <div><b>${pending.length}</b><span>Pending</span></div>
            <div><b>${blockedList.length}</b><span>Skipped</span></div>
            <div><b>${failedList.length}</b><span>Failed</span></div>
          </div>
          <div class="admin-tpl-line"><span>Templates used:</span> ${escHtml(tplSummary)}</div>
          ${liveHtml}${pubHtml}${blockHtml}
        </article>`;
    }).join('');

    grid.querySelectorAll('.admin-inline-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.dataset.simCh;
        const idx = Number(btn.dataset.simIdx);
        const item = inspectReport?.channels?.[chId]?.liveFindings?.[idx];
        if (!item) return;
        const chSel = document.getElementById('sim-channel');
        const pubEl = document.getElementById('sim-publisher');
        const imgEl = document.getElementById('sim-image');
        const titleEl = document.getElementById('sim-title');
        const bodyEl = document.getElementById('sim-body');
        if (chSel) chSel.value = chId;
        if (pubEl) pubEl.value = item.publisher || '';
        if (imgEl) imgEl.value = String(item.imageStatus || '').startsWith('REJECTED') ? '' : (item.imageUrl || '');
        if (titleEl) titleEl.value = item.title || '';
        if (bodyEl) bodyEl.value = item.storyText || '';
        runSimulator();
        document.getElementById('sim-verdict')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  function renderTemplatesMatrix() {
    const grid = document.getElementById('admin-templates-grid');
    if (!grid) return;

    grid.innerHTML = TEMPLATES.map(tpl => {
      const isTextFirst = TEXT_FIRST_SET.has(tpl.id);
      return `
        <article class="admin-tpl-card">
          <div class="admin-tpl-top">
            <span class="template-num">${escHtml(tpl.number)}</span>
            <span class="desk-pill ${isTextFirst ? '' : 'subtle'}">${isTextFirst ? 'TEXT-FIRST SAFE' : 'PHOTO-LED'}</span>
          </div>
          <canvas width="1080" height="1920" data-tpl="${escHtml(tpl.id)}"></canvas>
          <h3>${escHtml(tpl.name)}</h3>
          <p>${escHtml(tpl.useFor)}</p>
          <a class="ghost-button" href="card.html?id=${encodeURIComponent(tpl.id)}">Open in Studio ↗</a>
        </article>`;
    }).join('');

    const previewData = ENGINE.normalizeData({});
    const canvases = [...grid.querySelectorAll('canvas')];
    (async () => {
      for (const canvas of canvases) {
        const tpl = TEMPLATES.find(t => t.id === canvas.dataset.tpl);
        if (tpl) {
          await ENGINE.renderToCanvas(canvas, tpl, previewData, 0, 1 + previewData.slides.length, null);
        }
      }
    })();
  }

  async function inspectImageInBrowser(url) {
    if (!url) return { suitable: false, reason: 'No photo supplied -> Text-First mode' };
    try {
      const img = await new Promise(resolve => {
        const i = new Image();
        let settled = false;
        const done = val => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        const timer = setTimeout(() => done(null), 4500);
        i.crossOrigin = 'anonymous';
        i.onload = () => { clearTimeout(timer); done(i); };
        i.onerror = () => { clearTimeout(timer); done(null); };
        i.src = url;
      });
      if (!img) return { suitable: true, reason: 'Cross-origin or slow host — pixel probe skipped (CLI inspect verifies bytes)' };
      const probe = document.createElement('canvas');
      probe.width = 64;
      probe.height = 64;
      const pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0, 64, 64);
      const { data } = pctx.getImageData(0, 0, 64, 64);
      let white = 0;
      for (let k = 0; k < data.length; k += 4) {
        const r = data[k], g = data[k + 1], b = data[k + 2];
        if (r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) < 20) white += 1;
      }
      const whiteRatio = white / (64 * 64);
      if (whiteRatio >= 0.46) {
        return { suitable: false, reason: `Rejected (${Math.round(whiteRatio * 100)}% white graphic/document)` };
      }
      return { suitable: true, reason: `Photo suitable (${img.naturalWidth}x${img.naturalHeight})` };
    } catch (_) {
      return { suitable: true, reason: 'Image accepted for preview' };
    }
  }

  async function runSimulator() {
    const channelId = document.getElementById('sim-channel')?.value || 'ts-ap';
    const publisher = document.getElementById('sim-publisher')?.value.trim() || 'News Desk';
    const rawImg = document.getElementById('sim-image')?.value.trim() || '';
    const title = document.getElementById('sim-title')?.value.trim() || '';
    const body = document.getElementById('sim-body')?.value.trim() || '';
    const verdictEl = document.getElementById('sim-verdict');
    const previewEl = document.getElementById('sim-slides-preview');
    if (!previewEl || !verdictEl) return;

    const ch = channelMap[channelId] || { id: channelId, brandSuffix: `${channelId === 'ts-ap' ? 'telugu' : channelId}.news`, brandBadge: `ENROOTONE.${channelId.toUpperCase()}.NEWS`, postingBrand: `enrootone.${channelId}.news` };
    const paras = body.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
    const story = {
      id: 'sim_preview',
      title,
      publisher,
      publishedAt: new Date().toISOString(),
      snippet: paras[0] || body,
      rssParagraphs: paras,
      regionHint: channelId === 'ts-ap' ? 'telangana' : channelId
    };

    const imgCheck = await inspectImageInBrowser(rawImg);
    const media = { imageUrl: imgCheck.suitable && rawImg ? rawImg : '', credit: `Photo: ${publisher}` };
    const match = MATCHER.explainPresetMatch(story, TEMPLATES, Boolean(media.imageUrl), ch);
    const cardData = MATCHER.buildCardDataForStory(story, media, ch);

    const slideChars = cardData.slides.map(s => s.body.length);
    const totalChars = slideChars.reduce((a, b) => a + b, 0);
    const passesDensity = cardData.headline.length >= 15
      && cardData.summary.length >= 45
      && slideChars.every(n => n >= 300)
      && totalChars >= 420;

    verdictEl.innerHTML = `<b class="${passesDensity ? 'ok' : 'warn'}">${passesDensity ? 'GATE PASS' : 'BLOCKED (<300/slide or <420 total)'}</b> · Matched <code>${escHtml(match.preset.id)}</code> (<code>${escHtml(match.reason)}</code>) · Image: ${escHtml(imgCheck.reason)} · Slides: [${slideChars.join(', ')}] chars`;

    const total = 1 + cardData.slides.length;
    previewEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'admin-sim-slide';
      const head = document.createElement('div');
      head.className = 'admin-sim-slide-head';
      head.textContent = i === 0 ? `01 / ${String(total).padStart(2, '0')} · Cover` : `${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')} · ${cardData.slides[i - 1].body.length} chars`;
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      wrap.append(head, canvas);
      previewEl.appendChild(wrap);
      const slideObj = i === 0 ? null : cardData.slides[i - 1];
      await ENGINE.renderToCanvas(canvas, match.preset, cardData, i, total, slideObj);
    }
  }

  function wireSimulatorSamples() {
    const titleEl = document.getElementById('sim-title');
    const bodyEl = document.getElementById('sim-body');
    const pubEl = document.getElementById('sim-publisher');
    const imgEl = document.getElementById('sim-image');

    document.getElementById('sim-sample-rich')?.addEventListener('click', () => {
      if (pubEl) pubEl.value = 'CNBC';
      if (imgEl) imgEl.value = '';
      if (titleEl) titleEl.value = 'Federal Reserve signals steady rate outlook as US manufacturing rebounds';
      if (bodyEl) bodyEl.value = 'Federal Reserve policymakers indicated on Tuesday that incoming labor and industrial output figures support a measured approach before adjusting benchmark borrowing rates. Market strategists across Wall Street welcomed the clearer guidance after recent volatility in Treasury yields.\n\nManufacturing surveys released alongside the commentary showed stronger factory orders across Midwest logistics and semiconductor suppliers, signaling resilient domestic capital spending heading into next quarter.';
      runSimulator();
    });

    document.getElementById('sim-sample-sparse')?.addEventListener('click', () => {
      if (pubEl) pubEl.value = 'Wire Desk';
      if (imgEl) imgEl.value = '';
      if (titleEl) titleEl.value = 'Brief press alert on summit talks';
      if (bodyEl) bodyEl.value = 'Officials met today for brief discussions on regional infrastructure plans.';
      runSimulator();
    });

    document.getElementById('sim-sample-nophoto')?.addEventListener('click', () => {
      if (pubEl) pubEl.value = 'The Hindu';
      if (imgEl) imgEl.value = '';
      if (titleEl) titleEl.value = 'Telangana unveils Green Data Centres Policy 2027-31 with power & land incentives';
      if (bodyEl) bodyEl.value = 'The Telangana government has rolled out its Green Data Centres Policy (2027–2031) offering ₹0.50 to ₹1 per unit power incentives, faster environmental clearances, and dedicated green energy corridors to attract hyperscale cloud investments.\n\nIndustry officials stated the framework introduces structured capital subsidies, single-window land allotment near emerging IT clusters, and strict renewable energy sourcing targets over the next five years.';
      runSimulator();
    });

    document.getElementById('sim-run')?.addEventListener('click', runSimulator);
    document.getElementById('admin-refresh')?.addEventListener('click', loadDashboardData);
  }

  async function init() {
    if (document.fonts?.ready) await document.fonts.ready;
    wireSimulatorSamples();
    renderTemplatesMatrix();
    await loadDashboardData();
    await runSimulator();
  }

  init();
})();

(() => {
  const ENGINE = window.ENROOTONE_ENGINE || window.PRESSROOM_ENGINE;
  const NEWS = window.ENROOTONE_NEWS || window.TERVIQ_NEWS;
  const registry = window.PRESSROOM_TEMPLATES || [];

  const gridEl = document.getElementById('desk-grid');
  const statusEl = document.getElementById('desk-status');
  const storageStatsEl = document.getElementById('storage-stats');
  const fetchBtn = document.getElementById('fetch-news');
  const autoIntervalEl = document.getElementById('auto-interval');
  const regionFilterEl = document.getElementById('region-filter');
  const includeEnglishEl = document.getElementById('include-english');
  const retentionEl = document.getElementById('retention-hours');
  const purgeBtn = document.getElementById('purge-space');
  const relayInputEl = document.getElementById('relay-url');
  const saveRelayBtn = document.getElementById('save-relay');
  const studioEl = document.getElementById('carousel-studio');

  const channelTabsEl = document.getElementById('channel-tabs');
  const includeEnglishWrap = document.getElementById('include-english-wrap');
  const autoBadgeEl = document.getElementById('desk-automation-badge');

  const KNOWN_LABELS = {
    all: 'All Editions',
    'ts-ap': 'Telugu (TS & AP)',
    india: 'India',
    usa: 'USA',
    world: 'World'
  };

  const pageDeclaredChannel = document.body?.dataset?.deskChannel || document.querySelector('main')?.dataset?.deskChannel || '';
  const urlChannel = new URLSearchParams(window.location.search).get('channel') || '';
  let CHANNEL_META = [{ id: pageDeclaredChannel || 'ts-ap', label: KNOWN_LABELS[pageDeclaredChannel || 'ts-ap'] || 'TS & AP' }];
  let activeChannelId = pageDeclaredChannel || (KNOWN_LABELS[urlChannel] ? urlChannel : 'ts-ap');
  let channelConfigs = {};
  let autoTimerId = 0;
  let activeDeskContext = null;
  let deskObserver = null;

  function activeChannelLabel(chId = activeChannelId) {
    return CHANNEL_META.find(c => c.id === chId)?.label || KNOWN_LABELS[chId] || chId.toUpperCase();
  }

  function renderChannelTabs() {
    if (!channelTabsEl) return;
    const hideTabs = Boolean(pageDeclaredChannel) || Object.keys(channelConfigs).length <= 1;
    channelTabsEl.hidden = hideTabs;
    if (hideTabs) return;

    const queue = NEWS.getCachedQueue();
    const counts = { all: queue.length };
    for (const item of queue) {
      const cid = item.channelId || 'ts-ap';
      counts[cid] = (counts[cid] || 0) + 1;
    }

    channelTabsEl.innerHTML = '';
    for (const meta of CHANNEL_META) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `desk-tab ${activeChannelId === meta.id ? 'active' : ''}`;
      btn.setAttribute('aria-selected', activeChannelId === meta.id ? 'true' : 'false');
      const countSpan = document.createElement('span');
      countSpan.textContent = counts[meta.id] || 0;
      btn.append(document.createTextNode(`${meta.label} `), countSpan);
      btn.addEventListener('click', () => {
        activeChannelId = meta.id;
        syncChannelUI();
        renderQueue();
      });
      channelTabsEl.append(btn);
    }
  }

  function syncChannelUI() {
    renderChannelTabs();
    if (fetchBtn) {
      fetchBtn.textContent = activeChannelId === 'all'
        ? 'Fetch All 4 Editions'
        : `Fetch Latest ${activeChannelLabel()} News`;
    }
    if (includeEnglishWrap) {
      includeEnglishWrap.hidden = activeChannelId !== 'all' && activeChannelId !== 'ts-ap';
    }
    if (autoBadgeEl) {
      const cfg = channelConfigs[activeChannelId];
      if (cfg) {
        const autoOn = cfg.automationEnabled === true;
        const postOn = cfg.autoPostEnabled === true;
        autoBadgeEl.textContent = autoOn
          ? (postOn ? 'AUTOMATION ON · AUTO-POST LIVE' : 'AUTOMATION ON · SAFE HOLD MODE')
          : 'AUTOMATION OFF · LIVE TEST PAGE';
        autoBadgeEl.className = `desk-pill ${autoOn ? '' : 'subtle'}`;
      }
    }
    if (regionFilterEl) {
      const cfg = channelConfigs[activeChannelId];
      const prev = regionFilterEl.value;
      const options = [{ value: 'all', label: activeChannelId === 'all' ? 'All Regions' : `All ${activeChannelLabel()}` }];
      if (activeChannelId === 'ts-ap') {
        options.push({ value: 'telangana', label: 'Telangana' }, { value: 'andhra-pradesh', label: 'Andhra Pradesh' });
      } else if (cfg && Array.isArray(cfg.regionRules)) {
        for (const r of cfg.regionRules) options.push({ value: r.code, label: r.label });
      }
      regionFilterEl.innerHTML = '';
      for (const o of options) {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.label;
        regionFilterEl.append(opt);
      }
      if (options.some(o => o.value === prev)) regionFilterEl.value = prev;
    }
  }

  const carousel = ENGINE.createCarouselController({
    studioEl,
    titleEl: document.getElementById('studio-title'),
    metaEl: document.getElementById('studio-meta'),
    statusEl: document.getElementById('studio-status'),
    trackEl: document.getElementById('slides-track'),
    editorsEl: document.getElementById('slide-editors'),
    onDataChange: (nextData, currentTpl) => {
      if (!activeDeskContext) return;
      const { item, canvas, titleEl } = activeDeskContext;
      item.cardData = nextData;
      if (currentTpl) item.presetId = currentTpl.id;
      NEWS.updateQueueItem(item);
      if (titleEl) titleEl.textContent = nextData.headline;
      if (canvas && currentTpl) {
        ENGINE.renderToCanvas(canvas, currentTpl, nextData, 0, 1 + nextData.slides.length, null);
      }
    }
  });

  function setStatus(msg, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle('error', isError);
  }

  function refreshStorageBadge() {
    const stats = NEWS.getStorageStats();
    if (storageStatsEl) {
      storageStatsEl.textContent = `${stats.queueCount} queued · ${stats.seenCount} seen (${stats.kbUsed} KB)`;
    }
  }

  function mediaBadgeLabel(kind) {
    if (kind === 'news_image') return 'NEWS PHOTO';
    if (kind === 'commons_similar') return 'COMMONS SIMILAR';
    if (kind === 'wikipedia_similar') return 'WIKIPEDIA SIMILAR';
    return 'COLOR BACKDROP';
  }

  async function renderQueue() {
    const queue = NEWS.getCachedQueue();
    const regionFilter = regionFilterEl ? regionFilterEl.value : 'all';
    const filtered = queue.filter(item => {
      const cid = item.channelId || 'ts-ap';
      if (activeChannelId !== 'all' && cid !== activeChannelId) return false;
      if (regionFilter === 'all') return true;
      return item.region?.code === regionFilter;
    });

    renderChannelTabs();
    gridEl.innerHTML = '';
    refreshStorageBadge();

    if (!filtered.length) {
      const ctaText = activeChannelId === 'all' ? 'Fetch All 4 Editions' : `Fetch Latest ${activeChannelLabel()} News`;
      gridEl.innerHTML = `<div class="empty-desk">No cached ${activeChannelLabel()} stories right now. Click <strong>${ctaText}</strong> above.</div>`;
      return;
    }

    if (deskObserver) deskObserver.disconnect();
    const fragment = document.createDocumentFragment();
    const pendingPaint = new Map();

    for (const item of filtered) {
      // Upgrade older cached queue items that predate the Full Story carousel structure
      const matcher = window.ENROOTONE_MATCHER || window.TERVIQ_MATCHER;
      const itemChannelCfg = channelConfigs[item.channelId || 'ts-ap'] || null;
      if (!item.cardData?.slides?.some(s => s.type === 'full-story') && matcher) {
        item.cardData = matcher.buildCardDataForStory(item.story, item.media || {}, itemChannelCfg);
        NEWS.updateQueueItem(item);
      }
      let tpl = registry.find(p => p.id === item.presetId) || registry[0];
      const card = document.createElement('article');
      card.className = 'template-card desk-card';

      const canvas = document.createElement('canvas');
      canvas.className = 'template-thumb';
      canvas.width = 360;
      canvas.height = 640;

      const metaRow = document.createElement('div');
      metaRow.className = 'desk-badges';
      const brandPill = document.createElement('span');
      brandPill.className = 'desk-pill';
      brandPill.style.background = item.accentHex || channelConfigs[item.channelId || 'ts-ap']?.accentHex || '#232722';
      brandPill.textContent = (item.channelId || 'ts-ap').toUpperCase();
      const regBadge = document.createElement('span');
      regBadge.className = 'desk-pill subtle';
      regBadge.textContent = item.region?.label || 'NEWS';
      const imgBadge = document.createElement('span');
      imgBadge.className = 'desk-pill subtle';
      imgBadge.textContent = mediaBadgeLabel(item.media?.sourceKind);

      const minSlide = Number(itemChannelCfg?.constraints?.minSlideChars) || 300;
      const slideLens = (item.cardData?.slides || []).map(s => String(s.body || '').trim().length);
      const avgChars = slideLens.length ? Math.round(slideLens.reduce((a, b) => a + b, 0) / slideLens.length) : 0;
      const passesDensity = slideLens.length >= 1 && slideLens.every(n => n >= minSlide);
      const gateBadge = document.createElement('span');
      gateBadge.className = `desk-pill ${passesDensity ? 'ok-pill' : 'warn-pill'}`;
      gateBadge.textContent = passesDensity ? `PASS · ${avgChars}ch` : `THIN · ${avgChars}ch`;

      metaRow.append(brandPill, regBadge, imgBadge, gateBadge);

      const info = document.createElement('div');
      info.className = 'template-card-info';
      const title = document.createElement('strong');
      title.textContent = item.cardData.headline;
      const pub = document.createElement('span');
      const reasonTag = item.matchReason ? ` (${item.matchReason})` : '';
      pub.textContent = `${item.story.publisher || 'Desk'} · ${tpl.number} ${tpl.name}${reasonTag}`;
      info.append(title, pub);

      const presetSelect = document.createElement('select');
      presetSelect.className = 'desk-preset-select';
      for (const p of registry) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.number} · ${p.name}`;
        if (p.id === tpl.id) opt.selected = true;
        presetSelect.append(opt);
      }
      presetSelect.addEventListener('change', async () => {
        tpl = registry.find(p => p.id === presetSelect.value) || registry[0];
        item.presetId = tpl.id;
        NEWS.updateQueueItem(item);
        pub.textContent = `${item.story.publisher || 'Desk'} · Matched: ${tpl.number} ${tpl.name}`;
        await ENGINE.renderToCanvas(canvas, tpl, item.cardData, 0, 1 + item.cardData.slides.length, null);
        if (activeDeskContext?.item?.id === item.id) {
          carousel.open(tpl);
        }
      });

      const actions = document.createElement('div');
      actions.className = 'desk-card-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'mini-btn';
      openBtn.textContent = 'Carousel & PNG';
      openBtn.addEventListener('click', () => {
        activeDeskContext = { item, canvas, titleEl: title };
        carousel.setData(item.cardData, { render: false });
        carousel.open(tpl);
      });

      const candidates = Array.isArray(item.media?.candidates) ? item.media.candidates : [];
      if (candidates.length > 1) {
        const nextPhotoBtn = document.createElement('button');
        nextPhotoBtn.type = 'button';
        nextPhotoBtn.className = 'mini-btn';
        const labelForIndex = idx => `Photo ${(idx || 0) + 1}/${candidates.length} ↻`;
        nextPhotoBtn.textContent = labelForIndex(item.media.activeIndex);
        nextPhotoBtn.addEventListener('click', async () => {
          const nextIdx = ((item.media.activeIndex || 0) + 1) % candidates.length;
          const chosen = candidates[nextIdx];
          item.media = { ...item.media, ...chosen, activeIndex: nextIdx };
          const chosenCredit = (chosen.sourceKind === 'wikipedia_similar' || chosen.sourceKind === 'commons_similar')
            ? `Illustrative photo: ${chosen.credit || 'Wikimedia'}`
            : `Photo: ${item.story?.publisher || 'News feed'}`;
          item.cardData = { ...item.cardData, imageUrl: chosen.imageUrl, imageCredit: chosenCredit };
          imgBadge.textContent = mediaBadgeLabel(chosen.sourceKind);
          nextPhotoBtn.textContent = labelForIndex(nextIdx);
          NEWS.updateQueueItem(item);
          await ENGINE.renderToCanvas(canvas, tpl, item.cardData, 0, 1 + item.cardData.slides.length, null);
          if (activeDeskContext?.item?.id === item.id) {
            carousel.setData(item.cardData);
          }
        });
        actions.append(nextPhotoBtn);
      }

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'mini-btn';
      dlBtn.textContent = 'Download Cover';
      dlBtn.addEventListener('click', async () => {
        try {
          await ENGINE.downloadSlide(tpl, item.cardData, 0);
          setStatus(`Downloaded cover PNG for "${item.cardData.headline.slice(0, 42)}…"`);
        } catch (err) {
          setStatus(err.message, true);
        }
      });

      const srcLink = document.createElement('a');
      srcLink.className = 'solo-link';
      srcLink.href = item.story.link || '#';
      srcLink.target = '_blank';
      srcLink.rel = 'noopener noreferrer';
      srcLink.textContent = 'Source ↗';

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'mini-btn danger';
      doneBtn.textContent = 'Remove';
      doneBtn.title = 'Remove processed story to free space';
      doneBtn.addEventListener('click', () => {
        if (activeDeskContext?.item?.id === item.id && studioEl) {
          studioEl.hidden = true;
          activeDeskContext = null;
        }
        NEWS.removeQueueItem(item.id);
        renderQueue();
      });

      actions.prepend(openBtn);
      actions.append(dlBtn, srcLink, doneBtn);
      card.append(canvas, metaRow, info, presetSelect, actions);
      fragment.append(card);
      pendingPaint.set(card, () => ENGINE.renderToCanvas(canvas, tpl, item.cardData, 0, 1 + item.cardData.slides.length, null));
    }

    gridEl.append(fragment);

    if ('IntersectionObserver' in window) {
      deskObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const paint = pendingPaint.get(entry.target);
          if (paint) paint();
          deskObserver.unobserve(entry.target);
        }
      }, { rootMargin: '650px 0px' });
      for (const card of pendingPaint.keys()) deskObserver.observe(card);
    } else {
      for (const paint of pendingPaint.values()) paint();
    }
  }

  async function runFetch() {
    if (!fetchBtn) return;
    fetchBtn.disabled = true;
    const scopeText = activeChannelId === 'all' ? 'all 4 editions (TS & AP, India, USA, World)' : activeChannelLabel();
    setStatus(`Fetching latest ${scopeText} news and resolving internet images…`);
    try {
      const res = await NEWS.collectLatestNews({ channelId: activeChannelId, channelConfigs, perRegionLimit: 3 });
      await renderQueue();
      const warnText = res.warnings.length ? ` Warnings: ${res.warnings.slice(0, 3).join(' | ')}` : '';
      setStatus(`Added ${res.addedCount} new story card(s). Total in desk: ${res.queue.length}.${warnText}`, res.warnings.length > 0 && res.addedCount === 0);
    } catch (err) {
      setStatus(`Fetch error: ${err.message}`, true);
    } finally {
      fetchBtn.disabled = false;
    }
  }

  function bindControls() {
    if (fetchBtn) fetchBtn.addEventListener('click', runFetch);
    if (regionFilterEl) regionFilterEl.addEventListener('change', renderQueue);

    if (includeEnglishEl) {
      includeEnglishEl.checked = NEWS.getIncludeEnglish();
      includeEnglishEl.addEventListener('change', () => {
        NEWS.setIncludeEnglish(includeEnglishEl.checked);
        setStatus(includeEnglishEl.checked ? 'English TS & AP RSS enabled for next fetch.' : 'Telugu-only TS & AP RSS enabled.');
      });
    }

    if (retentionEl) {
      retentionEl.value = String(NEWS.getRetentionHours());
      retentionEl.addEventListener('change', () => {
        const hrs = NEWS.setRetentionHours(retentionEl.value);
        renderQueue();
        setStatus(`Auto-cleanup retention set to ${hrs} hours. Old processed items cleared.`);
      });
    }

    if (purgeBtn) {
      purgeBtn.addEventListener('click', () => {
        NEWS.purgeAllProcessed();
        activeDeskContext = null;
        if (studioEl) studioEl.hidden = true;
        renderQueue();
        setStatus('Cleared all cached stories, seen records, and image memory to free space.');
      });
    }

    if (relayInputEl) relayInputEl.value = NEWS.getRelayUrl();
    if (saveRelayBtn && relayInputEl) {
      saveRelayBtn.addEventListener('click', () => {
        NEWS.setRelayUrl(relayInputEl.value);
        setStatus(relayInputEl.value.trim() ? 'Saved Google Apps Script relay URL.' : 'Cleared relay URL (using built-in free fallback).');
      });
    }

    if (autoIntervalEl) {
      autoIntervalEl.addEventListener('change', () => {
        if (autoTimerId) clearInterval(autoTimerId);
        const mins = Number(autoIntervalEl.value);
        if (mins > 0) {
          autoTimerId = setInterval(runFetch, mins * 60 * 1000);
          setStatus(`Auto-fetch enabled every ${mins} minutes while this tab stays open (retention cleans cached browser data only; saved PNGs stay on your device).`);
        } else {
          setStatus('Auto-fetch turned off.');
        }
      });
    }

    document.querySelectorAll('[data-add-slide]').forEach(btn => {
      btn.addEventListener('click', () => carousel.addSlide(btn.dataset.addSlide));
    });
    const dlAll = document.getElementById('download-all');
    if (dlAll) dlAll.addEventListener('click', () => carousel.downloadAll());
    const closeBtn = document.getElementById('close-studio');
    if (closeBtn && studioEl) {
      closeBtn.addEventListener('click', () => {
        studioEl.hidden = true;
        activeDeskContext = null;
      });
    }

    setInterval(() => {
      const { removedSeen, removedQueue } = NEWS.cleanupExpired();
      if (removedSeen || removedQueue) renderQueue();
    }, 10 * 60 * 1000);
  }

  async function init() {
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('700 48px "Plus Jakarta Sans"'),
        document.fonts.load('700 48px "Newsreader"'),
        document.fonts.load('600 48px "Noto Sans Telugu"')
      ]);
    }
    channelConfigs = await NEWS.loadChannelConfigs();
    const activeIds = Object.keys(channelConfigs);
    if (pageDeclaredChannel) {
      CHANNEL_META = [{ id: pageDeclaredChannel, label: KNOWN_LABELS[pageDeclaredChannel] || pageDeclaredChannel.toUpperCase() }];
      activeChannelId = pageDeclaredChannel;
    } else {
      CHANNEL_META = activeIds.length > 1
        ? [{ id: 'all', label: 'All Editions' }, ...activeIds.map(id => ({ id, label: KNOWN_LABELS[id] || id.toUpperCase() }))]
        : activeIds.map(id => ({ id, label: KNOWN_LABELS[id] || id.toUpperCase() }));
      activeChannelId = CHANNEL_META.some(c => c.id === urlChannel)
        ? urlChannel
        : (activeIds.length > 1 ? 'all' : (activeIds[0] || 'ts-ap'));
    }
    bindControls();
    syncChannelUI();
    await renderQueue();
  }

  init();
})();

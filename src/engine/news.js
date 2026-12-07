(() => {
  const STORAGE_KEYS = {
    seen: 'enrootone_seen_v5',
    queue: 'enrootone_queue_v5',
    relay: 'enrootone_relay_url',
    retention: 'enrootone_retention_hours',
    includeEnglish: 'enrootone_include_en'
  };

  // Clear legacy cache versions once so old cards rebuild with spacious capacity pagination
  try {
    ['terviq_seen_v1', 'terviq_queue_v1', 'terviq_seen_v2', 'terviq_queue_v2', 'terviq_seen_v3', 'terviq_queue_v3', 'terviq_seen_v4', 'terviq_queue_v4', 'terviq_seen_v5', 'terviq_queue_v5']
      .forEach(k => localStorage.removeItem(k));
  } catch (_) {}

  const DEFAULT_RETENTION_HOURS = 24;
  const MAX_SEEN_ITEMS = 320;
  const MAX_QUEUE_ITEMS = 48;
  const ROOT_PREFIX = (typeof document !== 'undefined' && typeof document.querySelector === 'function'
    ? (document.querySelector('script[src*="src/"]')?.getAttribute('src') || '')
    : '').startsWith('../') ? '../' : '';
  let cachedChannelsPromise = null;

  // Direct full-text Telangana & Andhra Pradesh RSS feeds (include full paragraphs + real news images)
  const FEEDS = [
    {
      id: 'abp-ts',
      regionHint: 'telangana',
      publisher: 'ABP Desam',
      label: 'ABP Desam Telangana',
      rssUrl: 'https://telugu.abplive.com/news/telangana/feed'
    },
    {
      id: '10tv-ts',
      regionHint: 'telangana',
      publisher: '10TV Telugu',
      label: '10TV Telangana',
      rssUrl: 'https://10tv.in/telangana/feed'
    },
    {
      id: 'ntnews-ts',
      regionHint: 'telangana',
      publisher: 'Namasthe Telangana',
      label: 'Namasthe Telangana',
      rssUrl: 'https://www.ntnews.com/feed'
    },
    {
      id: 'abp-ap',
      regionHint: 'andhra-pradesh',
      publisher: 'ABP Desam',
      label: 'ABP Desam Andhra Pradesh',
      rssUrl: 'https://telugu.abplive.com/news/andhra-pradesh/feed'
    },
    {
      id: '10tv-ap',
      regionHint: 'andhra-pradesh',
      publisher: '10TV Telugu',
      label: '10TV Andhra Pradesh',
      rssUrl: 'https://10tv.in/andhra-pradesh/feed'
    },
    {
      id: 'telangana-official',
      regionHint: 'telangana',
      publisher: 'Government of Telangana',
      sourceType: 'official_government_release',
      label: 'Government of Telangana Press Releases',
      rssUrl: 'https://www.telangana.gov.in/category/press-releases/feed/'
    },
    {
      id: 'tt-en',
      regionHint: 'telangana',
      publisher: 'Telangana Today',
      optionalEnglish: true,
      label: 'Telangana Today (English)',
      rssUrl: 'https://telanganatoday.com/telangana/feed'
    },
    {
      id: 'hans-ap',
      regionHint: 'andhra-pradesh',
      publisher: 'The Hans India',
      optionalEnglish: true,
      label: 'Hans India Andhra Pradesh (English)',
      rssUrl: 'https://www.thehansindia.com/andhra-pradesh/feed'
    },
    {
      id: 'hans-ts',
      regionHint: 'telangana',
      publisher: 'The Hans India',
      optionalEnglish: true,
      label: 'Hans India Telangana (English)',
      rssUrl: 'https://www.thehansindia.com/telangana/feed'
    }
  ];

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getRetentionHours() {
    const raw = Number(localStorage.getItem(STORAGE_KEYS.retention));
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_RETENTION_HOURS;
  }

  function setRetentionHours(hours) {
    const val = Math.max(1, Math.min(168, Number(hours) || DEFAULT_RETENTION_HOURS));
    try {
      localStorage.setItem(STORAGE_KEYS.retention, String(val));
    } catch (_) {}
    cleanupExpired(val);
    return val;
  }

  function getIncludeEnglish() {
    return localStorage.getItem(STORAGE_KEYS.includeEnglish) === '1';
  }

  function setIncludeEnglish(flag) {
    try {
      localStorage.setItem(STORAGE_KEYS.includeEnglish, flag ? '1' : '0');
    } catch (_) {}
  }

  function getRelayUrl() {
    return (localStorage.getItem(STORAGE_KEYS.relay) || '').trim();
  }

  function setRelayUrl(url) {
    try {
      const clean = String(url || '').trim();
      if (clean) localStorage.setItem(STORAGE_KEYS.relay, clean);
      else localStorage.removeItem(STORAGE_KEYS.relay);
    } catch (_) {}
  }

  function cleanupExpired(retentionHours = getRetentionHours()) {
    const cutoff = Date.now() - retentionHours * 3600 * 1000;
    const seen = readJson(STORAGE_KEYS.seen, {});
    const keptSeen = {};
    let removedSeen = 0;

    const entries = Object.entries(seen).sort((a, b) => (b[1] || 0) - (a[1] || 0));
    for (const [hash, ts] of entries) {
      if ((ts || 0) >= cutoff && Object.keys(keptSeen).length < MAX_SEEN_ITEMS) {
        keptSeen[hash] = ts;
      } else {
        removedSeen += 1;
      }
    }
    writeJson(STORAGE_KEYS.seen, keptSeen);

    const queue = readJson(STORAGE_KEYS.queue, []);
    const keptQueue = Array.isArray(queue)
      ? queue.filter(item => (item.collectedAt || 0) >= cutoff).slice(0, MAX_QUEUE_ITEMS)
      : [];
    const removedQueue = Math.max(0, (Array.isArray(queue) ? queue.length : 0) - keptQueue.length);
    writeJson(STORAGE_KEYS.queue, keptQueue);

    return { removedSeen, removedQueue };
  }

  function purgeAllProcessed() {
    try {
      localStorage.removeItem(STORAGE_KEYS.seen);
      localStorage.removeItem(STORAGE_KEYS.queue);
    } catch (_) {}
    if (window.PRESSROOM_ENGINE?.clearImageCache) {
      window.PRESSROOM_ENGINE.clearImageCache();
    }
  }

  function getStorageStats() {
    const seen = readJson(STORAGE_KEYS.seen, {});
    const queue = readJson(STORAGE_KEYS.queue, []);
    let bytes = 0;
    for (const key of [STORAGE_KEYS.seen, STORAGE_KEYS.queue]) {
      const raw = localStorage.getItem(key) || '';
      bytes += raw.length * 2;
    }
    return {
      seenCount: Object.keys(seen).length,
      queueCount: Array.isArray(queue) ? queue.length : 0,
      kbUsed: (bytes / 1024).toFixed(1)
    };
  }

  function isValidArticleImage(url) {
    if (!url || !/^https?:\/\//i.test(url)) return false;
    return !/favicon|logo|avatar|icon|placeholder|sprite|pixel|1x1/i.test(url);
  }

  function decodeHtmlEntities(str) {
    let val = String(str || '');
    for (let pass = 0; pass < 2; pass++) {
      if (!/&(?:#\d+|#x[0-9a-f]+|lt|gt|amp|nbsp|quot|apos|zwnj|zwj|rsquo|lsquo|ldquo|rdquo|ndash|mdash);/i.test(val)) break;
      const doc = new DOMParser().parseFromString(`<body>${val}</body>`, 'text/html');
      const next = doc.body?.textContent ?? val;
      if (next === val) break;
      val = next;
    }
    return val;
  }

  function cleanPlainFragment(raw) {
    return decodeHtmlEntities(String(raw || ''))
      .replace(/<\/?[a-z!][^>]*>/gi, ' ')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripHtml(markup) {
    if (!markup) return { text: '', img: '', imgs: [], paragraphs: [] };
    // Unwrap entity-encoded HTML tags (e.g. &lt;p&gt; inside double-escaped feeds like ABP Desam)
    let html = String(markup);
    for (let pass = 0; pass < 2; pass++) {
      if (!/&lt;[a-z!/]/i.test(html)) break;
      const tmp = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
      const decoded = tmp.body?.textContent || html;
      if (decoded === html) break;
      html = decoded;
    }

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const imgs = [];
    for (const imgEl of doc.querySelectorAll('img')) {
      const candidate = (imgEl.getAttribute('src') || imgEl.getAttribute('data-src') || '').trim();
      if (isValidArticleImage(candidate) && !imgs.includes(candidate)) {
        imgs.push(candidate);
      }
    }

    const pNodes = Array.from(doc.querySelectorAll('p, li'));
    const rawParas = pNodes.length
      ? pNodes.map(n => cleanPlainFragment(n.textContent))
      : cleanPlainFragment(doc.body?.textContent || '').split(/\n+/).map(s => s.trim());

    const paragraphs = rawParas
      .filter(t => t.length >= 35 && !/^the post\b/i.test(t) && !/appeared first on/i.test(t) && !/subscribe|follow us|also read|ఇది కూడా చదవండి/i.test(t))
      .slice(0, 10);

    const rawText = cleanPlainFragment(doc.body?.textContent || '');
    const text = rawText.split('The post ')[0].trim();
    return { text, img: imgs[0] || '', imgs, paragraphs };
  }

  function parseFeedTimestamp(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    let candidate = val;
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(val)) {
      candidate = val.replace(' ', 'T') + 'Z';
    }
    const ms = Date.parse(candidate);
    if (!Number.isFinite(ms)) return '';
    // Reject bogus timestamps > 24h in the future
    if (ms > Date.now() + 24 * 3600 * 1000) return '';
    return new Date(ms).toISOString();
  }

  function comparePublishedDesc(a, b) {
    const ta = a?.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const tb = b?.publishedAt ? Date.parse(b.publishedAt) : NaN;
    const va = Number.isFinite(ta);
    const vb = Number.isFinite(tb);
    if (va && vb) return tb - ta;
    if (vb) return 1;
    if (va) return -1;
    return 0;
  }

  function parseRssXml(xmlText, feedMeta) {
    const xml = new DOMParser().parseFromString(xmlText, 'text/xml');
    const items = Array.from(xml.querySelectorAll('channel > item')).slice(0, 12);
    const out = [];
    for (const item of items) {
      const title = (item.querySelector('title')?.textContent || '').trim();
      const link = (item.querySelector('link')?.textContent || '').trim();
      const pubDate = (item.querySelector('pubDate')?.textContent || '').trim();
      const sourceEl = item.querySelector('source');
      const publisher = feedMeta.publisher || (sourceEl?.textContent || '').trim();

      const desc = item.querySelector('description')?.textContent || '';
      const encoded = item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0]?.textContent || '';
      const preview = stripHtml(encoded || desc);
      const descFallback = encoded ? stripHtml(desc) : preview;

      const mediaContent = item.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'content')[0]?.getAttribute('url') || '';
      const mediaThumb = item.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'thumbnail')[0]?.getAttribute('url') || '';
      const encUrl = item.querySelector('enclosure')?.getAttribute('url') || '';

      const allImages = [mediaContent, mediaThumb, encUrl, ...preview.imgs, ...descFallback.imgs].filter(isValidArticleImage);
      const pickedImage = allImages[0] || '';
      const secondaryImage = allImages.find(u => u !== pickedImage) || '';

      if (!title || !link) continue;
      const publishedAt = parseFeedTimestamp(pubDate);

      const paras = preview.paragraphs.length ? preview.paragraphs : descFallback.paragraphs;
      const fullText = preview.text.length >= descFallback.text.length ? preview.text : descFallback.text;

      out.push({
        id: hashString(link.split('#')[0]),
        title,
        link: link.split('#')[0],
        publisher,
        publishedAt,
        snippet: fullText.slice(0, 1800),
        rssParagraphs: paras,
        imageUrl: pickedImage,
        secondaryImageUrl: secondaryImage,
        regionHint: feedMeta.regionHint,
        sourceType: feedMeta.sourceType || 'news_rss'
      });
    }
    return out;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `s_${(h >>> 0).toString(16)}`;
  }

  function tokenSet(text) {
    return new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2)
    );
  }

  function isSimilarTitle(a, b) {
    const sa = tokenSet(a);
    const sb = tokenSet(b);
    if (sa.size < 3 || sb.size < 3) return false;
    let common = 0;
    for (const w of sa) if (sb.has(w)) common += 1;
    return common >= 3 && (common / Math.min(sa.size, sb.size) >= 0.78);
  }

  async function fetchWithTimeout(url, timeoutMs = 9000) {
    const opts = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(timeoutMs) }
      : {};
    return fetch(url, opts);
  }

  async function fetchSingleFeed(feedMeta, relayUrl) {
    if (relayUrl) {
      const res = await fetchWithTimeout(`${relayUrl}?action=rss&url=${encodeURIComponent(feedMeta.rssUrl)}`, 11000);
      if (!res.ok) throw new Error(`Relay HTTP ${res.status}`);
      const text = await res.text();
      return parseRssXml(text, feedMeta);
    }

    // Race fast raw CORS proxies cleanly so slow hosts never hang the Desk UI
    const rawProxies = [
      `https://api.allorigins.win/raw?url=${encodeURIComponent(feedMeta.rssUrl)}`,
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(feedMeta.rssUrl)}`
    ];
    try {
      return await Promise.any(rawProxies.map(async proxyUrl => {
        const res = await fetchWithTimeout(proxyUrl, 8500);
        if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
        const xmlText = await res.text();
        if (!xmlText.includes('<item')) throw new Error('Empty RSS XML');
        return parseRssXml(xmlText, feedMeta);
      }));
    } catch (_) {}

    // JSON RSS fallback
    const jsonRes = await fetchWithTimeout(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedMeta.rssUrl)}`, 8500);
    if (!jsonRes.ok) throw new Error(`Feed fetch failed (${jsonRes.status})`);
    const payload = await jsonRes.json();
    if (payload.status !== 'ok') throw new Error(payload.message || 'RSS relay error');
    return (payload.items || []).slice(0, 12).map(item => {
      const parsed = stripHtml(item.content || item.description || '');
      const rawImg = [item.thumbnail, item.enclosure?.link, parsed.img].find(isValidArticleImage) || '';
      return {
        id: hashString((item.link || item.title || '').split('#')[0]),
        title: (item.title || '').trim(),
        link: (item.link || '').split('#')[0],
        publisher: feedMeta.publisher || (item.author || '').trim(),
        publishedAt: parseFeedTimestamp(item.pubDate),
        snippet: parsed.text.slice(0, 1600),
        rssParagraphs: parsed.paragraphs,
        imageUrl: rawImg,
        regionHint: feedMeta.regionHint,
        sourceType: feedMeta.sourceType || 'news_rss'
      };
    });
  }

  async function loadChannelConfigs() {
    if (cachedChannelsPromise) return cachedChannelsPromise;
    cachedChannelsPromise = (async () => {
      const fallback = {
        'ts-ap': {
          id: 'ts-ap',
          postingBrand: 'enrootone.telugu.news',
          brandSuffix: 'telugu.news',
          brandBadge: 'ENROOTONE.TELUGU.NEWS',
          brandHandle: '@enrootone.telugu.news',
          accentHex: '#ad342b',
          defaultRegion: { code: 'telangana', label: 'TELANGANA' },
          balancedRegions: true,
          feeds: FEEDS
        }
      };
      if (window.location.protocol === 'file:') return fallback;
      try {
        const regRes = await fetch(`${ROOT_PREFIX}config/channels/registry.json?t=${Date.now()}`);
        if (!regRes.ok) return fallback;
        const reg = await regRes.json();
        const ids = Array.from(new Set([
          ...(Array.isArray(reg?.activeChannels) ? reg.activeChannels : ['ts-ap']),
          ...(Array.isArray(reg?.stagedChannels) ? reg.stagedChannels : ['india', 'usa', 'world'])
        ]));
        const loaded = {};
        await Promise.all(ids.map(async id => {
          try {
            const res = await fetch(`${ROOT_PREFIX}config/channels/${id}.json?t=${Date.now()}`);
            if (res.ok) loaded[id] = await res.json();
          } catch (_) {}
        }));
        return Object.keys(loaded).length ? loaded : fallback;
      } catch (_) {
        return fallback;
      }
    })();
    return cachedChannelsPromise;
  }

  async function collectLatestNews({ channelId = 'ts-ap', channelConfigs = null, perRegionLimit = 3 } = {}) {
    cleanupExpired();
    const relayUrl = getRelayUrl();
    const seen = readJson(STORAGE_KEYS.seen, {});
    const existingQueue = readJson(STORAGE_KEYS.queue, []);
    const warnings = [];
    const registry = window.PRESSROOM_TEMPLATES || [];
    const matcher = window.ENROOTONE_MATCHER || window.TERVIQ_MATCHER;
    const mediaApi = window.ENROOTONE_MEDIA || window.TERVIQ_MEDIA;
    const allConfigs = channelConfigs || await loadChannelConfigs();

    const targetConfigs = channelId === 'all'
      ? Object.values(allConfigs)
      : [allConfigs[channelId] || allConfigs['ts-ap'] || Object.values(allConfigs)[0]].filter(Boolean);

    const pickedByChannel = [];
    const existingTitles = existingQueue.map(q => q.story?.title || '');

    await Promise.all(targetConfigs.map(async chCfg => {
      const chFeeds = Array.isArray(chCfg.feeds) && chCfg.feeds.length ? chCfg.feeds : FEEDS;
      const includeEn = chCfg.id === 'ts-ap' ? getIncludeEnglish() : true;
      const activeFeeds = chFeeds.filter(f => !f.optionalEnglish || includeEn);
      const rawCandidates = [];

      await Promise.all(activeFeeds.map(async feed => {
        try {
          const stories = await fetchSingleFeed(feed, relayUrl);
          const relevant = feed.optionalEnglish
            ? stories.filter(s => /\b(?:telangana|hyderabad|warangal|karimnagar|nizamabad|khammam|nalgonda|mahabubnagar|adilabad|secunderabad|siddipet|kaleshwaram|andhra|amaravati|vijayawada|visakhapatnam|vizag|tirupati|kurnool|guntur|rajahmundry|kakinada|nellore|polavaram|revanth|chandrababu|lokesh|kcr|ktr|jagan|pawan|tsrtc|apsrtc|ghmc|ttd)\b|[\u0C00-\u0C7F]/i.test(`${s.title} ${s.snippet}`))
            : stories;
          rawCandidates.push(...relevant);
        } catch (err) {
          warnings.push(`[${chCfg.id}] ${feed.label || feed.publisher || feed.id}: ${err.message}`);
        }
      }));

      rawCandidates.sort(comparePublishedDesc);

      const accepted = [];
      const tsPicked = [];
      const apPicked = [];
      const perChannelMax = channelId === 'all' ? Math.max(2, Math.min(perRegionLimit, 3)) : perRegionLimit * 2;

      for (const story of rawCandidates) {
        if (seen[story.id]) continue;
        if (existingTitles.some(t => isSimilarTitle(t, story.title))) continue;

        const matched = accepted.find(s => isSimilarTitle(s.title, story.title));
        if (matched) {
          if (Array.isArray(story.rssParagraphs)) {
            for (const p of story.rssParagraphs) {
              if (!matched.rssParagraphs.includes(p) && matched.rssParagraphs.length < 10) {
                matched.rssParagraphs.push(p);
              }
            }
          }
          if (!matched.secondaryImageUrl && story.imageUrl && story.imageUrl !== matched.imageUrl) {
            matched.secondaryImageUrl = story.imageUrl;
          }
          continue;
        }

        const region = matcher.detectRegion(story, chCfg);
        if (chCfg.id === 'ts-ap') {
          if (region.code === 'andhra-pradesh') {
            if (apPicked.length >= perRegionLimit) continue;
            apPicked.push(story);
          } else {
            if (tsPicked.length >= perRegionLimit) continue;
            tsPicked.push(story);
          }
        } else if (accepted.length >= perChannelMax) {
          continue;
        }
        accepted.push(story);
      }

      const channelPicked = chCfg.id === 'ts-ap'
        ? [...tsPicked, ...apPicked].sort(comparePublishedDesc)
        : accepted.sort(comparePublishedDesc);

      for (const story of channelPicked) {
        pickedByChannel.push({ story, chCfg });
      }
    }));

    const now = Date.now();
    const enriched = [];
    const CONCURRENCY = 3;

    for (let i = 0; i < pickedByChannel.length; i += CONCURRENCY) {
      const batch = pickedByChannel.slice(i, i + CONCURRENCY);
      const results = await Promise.all(batch.map(async ({ story, chCfg }) => {
        const media = await mediaApi.resolveStoryImage(story, relayUrl, { rejectWhitePoster: chCfg?.constraints?.rejectWhitePoster !== false });
        const match = typeof matcher.explainPresetMatch === 'function'
          ? matcher.explainPresetMatch(story, registry, Boolean(media.imageUrl), chCfg)
          : { preset: matcher.pickPreset(story, registry, Boolean(media.imageUrl), chCfg), reason: 'matched' };
        const cardData = matcher.buildCardDataForStory(story, media, chCfg);
        seen[story.id] = now;
        return {
          id: story.id,
          channelId: chCfg.id,
          postingBrand: chCfg.postingBrand || `enrootone.${chCfg.id}.news`,
          accentHex: chCfg.accentHex || '#ad342b',
          collectedAt: now,
          region: matcher.detectRegion(story, chCfg),
          story,
          media,
          presetId: match.preset.id,
          matchReason: match.reason,
          cardData
        };
      }));
      enriched.push(...results);
    }

    const updatedQueue = [...enriched, ...existingQueue].slice(0, MAX_QUEUE_ITEMS);
    writeJson(STORAGE_KEYS.seen, seen);
    writeJson(STORAGE_KEYS.queue, updatedQueue);
    cleanupExpired();

    return {
      addedCount: enriched.length,
      queue: updatedQueue,
      warnings
    };
  }

  function getCachedQueue() {
    cleanupExpired();
    return readJson(STORAGE_KEYS.queue, []);
  }

  function removeQueueItem(itemId) {
    const queue = readJson(STORAGE_KEYS.queue, []).filter(q => q.id !== itemId);
    writeJson(STORAGE_KEYS.queue, queue);
    return queue;
  }

  function updateQueueItem(updatedItem) {
    if (!updatedItem || !updatedItem.id) return [];
    const queue = readJson(STORAGE_KEYS.queue, []);
    const next = queue.map(q => (q.id === updatedItem.id ? updatedItem : q));
    writeJson(STORAGE_KEYS.queue, next);
    return next;
  }

  window.ENROOTONE_NEWS = {
    loadChannelConfigs,
    collectLatestNews,
    getCachedQueue,
    removeQueueItem,
    updateQueueItem,
    cleanupExpired,
    purgeAllProcessed,
    getRetentionHours,
    setRetentionHours,
    getIncludeEnglish,
    setIncludeEnglish,
    getRelayUrl,
    setRelayUrl,
    getStorageStats
  };
  window.TERVIQ_NEWS = window.ENROOTONE_NEWS;
})();

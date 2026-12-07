(() => {
  const TOPIC_MAP = [
    { terms: ['modi', 'narendra modi', 'pm modi', 'prime minister', 'మోదీ'], query: 'Narendra Modi' },
    { terms: ['revanth', 'రేవంత్', 'cm revanth'], query: 'Revanth Reddy' },
    { terms: ['chandrababu', 'naidu', 'చంద్రబాబు'], query: 'N. Chandrababu Naidu' },
    { terms: ['pawan kalyan', 'పవన్', 'pawankalyan'], query: 'Pawan Kalyan' },
    { terms: ['jagan', 'ys jagan', 'జగన్'], query: 'Y. S. Jagan Mohan Reddy' },
    { terms: ['kcr', 'chandrashekar rao', 'కేసీఆర్'], query: 'K. Chandrashekar Rao' },
    { terms: ['ktr', 'rama rao', 'కేటీఆర్'], query: 'K. T. Rama Rao' },
    { terms: ['lokesh', 'nara lokesh', 'లోకేష్'], query: 'Nara Lokesh' },
    { terms: ['police', 'narcotics', 'drug', 'trafficking', 'crime', 'arrest', 'పోలీసు'], query: 'Telangana Police Hyderabad' },
    { terms: ['hyderabad', 'హైదరాబాద్', 'secunderabad', 'charminar', 'hydraa'], query: 'Hyderabad India skyline' },
    { terms: ['warangal', 'వరంగల్', 'hanamkonda'], query: 'Warangal Telangana' },
    { terms: ['karimnagar', 'కరీంనగర్', 'nizamabad', 'నిజామాబాద్', 'khammam', 'ఖమ్మం', 'nalgonda', 'నల్గొండ'], query: 'Telangana rural agriculture' },
    { terms: ['visakhapatnam', 'vizag', 'విశాఖ', 'విశాఖపట్నం'], query: 'Visakhapatnam coast' },
    { terms: ['vijayawada', 'విజయవాడ', 'amaravati', 'అమరావతి', 'guntur', 'గుంటూరు'], query: 'Vijayawada Krishna River' },
    { terms: ['tirupati', 'తిరుపతి', 'ttd', 'తిరుమల', 'tirumala'], query: 'Tirumala temple Andhra Pradesh' },
    { terms: ['kurnool', 'కర్నూలు', 'nellore', 'నెల్లూరు', 'rajahmundry', 'రాజమండ్రి', 'kakinada', 'కాకినాడ'], query: 'Andhra Pradesh Godavari' },
    { terms: ['metro', 'మెట్రో', 'hmrl'], query: 'Hyderabad Metro' },
    { terms: ['airport', 'flight', 'shamshabad', 'విమానాశ్రయం'], query: 'Rajiv Gandhi International Airport' },
    { terms: ['rain', 'flood', 'imd', 'monsoon', 'cyclone', 'storm', 'వర్షం', 'తుఫాను'], query: 'Monsoon rain India' },
    { terms: ['heat', 'summer', 'temperature', 'ఎండలు'], query: 'Indian summer heat' },
    { terms: ['farmer', 'paddy', 'crop', 'rythu', 'irrigation', 'dam', 'kaleshwaram', 'polavaram', 'రైతు', 'వరి'], query: 'Paddy field India farmer' },
    { terms: ['gold', 'silver', 'bullion', 'బంగారం'], query: 'Gold coins bullion' },
    { terms: ['petrol', 'diesel', 'fuel', 'lpg', 'పెట్రోల్'], query: 'Petrol station pump India' },
    { terms: ['rupee', 'rbi', 'sensex', 'nifty', 'budget', 'loan', 'tax', 'gst', 'బడ్జెట్'], query: 'Reserve Bank of India Mumbai' },
    { terms: ['school', 'exam', 'inter', 'ssc', 'eapcet', 'university', 'college', 'student', 'పరీక్ష', 'విద్యార్థి'], query: 'Classroom students India' },
    { terms: ['hospital', 'health', 'doctor', 'medical', 'pharma', 'ఆసుపత్రి'], query: 'Hospital clinic India' },
    { terms: ['cricket', 'ipl', 'srh', 'sunrisers', 'match', 'క్రికెట్'], query: 'Cricket stadium match' },
    { terms: ['train', 'railway', 'vande bharat', 'scr', 'రైల్వే'], query: 'Vande Bharat Express India' },
    { terms: ['highway', 'road', 'flyover', 'bridge', 'expressway', 'రోడ్డు'], query: 'Expressway highway India' },
    { terms: ['court', 'high court', 'supreme court', 'judge', 'bail', 'కోర్టు'], query: 'Telangana High Court' },
    { terms: ['cabinet', 'assembly', 'minister', 'secretariat', 'government', 'go ', 'కేబినెట్', 'మంత్రివర్గ', 'ప్రభుత్వం'], query: 'Dr. B. R. Ambedkar Telangana Secretariat' },
    { terms: ['power', 'electricity', 'solar', 'grid', 'tgspdcl', 'discom', 'కరెంట్'], query: 'Electrical substation power grid India' },
    { terms: ['tech', 'ai', 'it corridor', 'software', 'startup', 't-hub'], query: 'HITEC City Hyderabad' }
  ];

  const ALLOWED_LICENSES = ['cc', 'public domain', 'pd', 'gfdl', 'attribution'];
  const BLOCKED_MEDIA_TERMS = [
    'diagram', 'chart', 'graph', 'logo', 'emblem', 'seal', 'coat of arms',
    'flag', 'map of', 'location', 'wikinews', 'icon', 'symbol', 'signature',
    'wikipedia', 'wikimedia', 'local media', 'user:', 'poster', 'flyer',
    'infographic', 'screenshot', 'favicon', 'avatar', 'placeholder', 'sprite'
  ];

  const BAD_NEWS_IMAGE_RE = /(?:favicon|logo|avatar|icon|placeholder|sprite|pixel|1x1|default[-_]?thumb|blank\.)/i;

  function isBadNewsUrl(url) {
    if (!url || typeof url !== 'string') return true;
    const clean = url.trim();
    if (!/^https?:\/\//i.test(clean)) return true;
    if (BAD_NEWS_IMAGE_RE.test(clean)) return true;
    if (/news\.google\.com/i.test(clean)) return true;
    return false;
  }

  function isCleanPhotoCandidate(titleOrUrl) {
    const lower = String(titleOrUrl || '').toLowerCase();
    if (!lower) return false;
    if (lower.endsWith('.svg') || lower.endsWith('.pdf') || lower.endsWith('.ogv') || lower.endsWith('.webm')) return false;
    if (BLOCKED_MEDIA_TERMS.some(term => lower.includes(term))) return false;
    return /\.(jpg|jpeg|png|webp)(?:\?|$)/i.test(lower) || !/\.[a-z0-9]{2,5}$/.test(lower);
  }

  function isIrrelevantWikiArticle(title, description) {
    const combined = `${title || ''} ${description || ''}`.toLowerCase();
    return /\b(film|movie|soundtrack|album|song|actor|actress|television|tv series|novel|video game|comic)\b/.test(combined);
  }

  function licenseAllowed(licenseStr) {
    const clean = String(licenseStr || '').toLowerCase();
    if (!clean) return false;
    if (clean.includes('fair use') || clean.includes('non-free') || clean.includes('all rights reserved')) return false;
    return ALLOWED_LICENSES.some(tag => clean.includes(tag));
  }

  function hasTopicTerm(text, term) {
    if (!term) return false;
    if (/^[a-z0-9].*[a-z0-9]$/i.test(term)) {
      const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`, 'i').test(text);
    }
    return text.includes(term);
  }

  function buildSearchQueries(story) {
    const text = `${story.title || ''} ${story.snippet || ''}`.toLowerCase();
    const queries = [];

    for (const rule of TOPIC_MAP) {
      if (rule.terms.some(term => hasTopicTerm(text, term)) && !queries.includes(rule.query)) {
        queries.push(rule.query);
      }
      if (queries.length >= 2) break;
    }

    if (story.regionHint === 'andhra-pradesh' || /andhra|amaravati|visakhapatnam|vijayawada|tirupati|ఆంధ్ర/.test(text)) {
      if (!queries.includes('Andhra Pradesh')) queries.push('Amaravati Andhra Pradesh');
    } else {
      if (!queries.includes('Hyderabad Telangana')) queries.push('Hyderabad Telangana');
    }

    return queries.slice(0, 2);
  }

  async function searchWikipediaPhotos(query) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      origin: '*',
      generator: 'search',
      gsrsearch: query,
      gsrnamespace: '0',
      gsrlimit: '4',
      prop: 'pageimages|description',
      piprop: 'thumbnail',
      pithumbsize: '1200'
    });
    const hits = [];
    try {
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`, {
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined
      });
      if (!res.ok) return hits;
      const json = await res.json();
      const pages = (json?.query?.pages || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
      for (const page of pages) {
        if (isIrrelevantWikiArticle(page.title, page.description)) continue;
        const url = page?.thumbnail?.source || '';
        if (url && isCleanPhotoCandidate(url) && isCleanPhotoCandidate(page.title)) {
          hits.push({
            imageUrl: url,
            sourceKind: 'wikipedia_similar',
            credit: `Wikipedia: ${page.title}`,
            pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
          });
        }
      }
    } catch (_) {}
    return hits;
  }

  async function searchCommonsImages(query) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      origin: '*',
      generator: 'search',
      gsrsearch: `${query} -wikipedia -diagram -logo -map`,
      gsrnamespace: '6',
      gsrlimit: '6',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '1200'
    });
    const hits = [];
    try {
      const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
      if (!res.ok) return hits;
      const json = await res.json();
      for (const page of (json?.query?.pages || [])) {
        if (!isCleanPhotoCandidate(page.title)) continue;
        const info = page?.imageinfo?.[0];
        if (!info) continue;
        const meta = info.extmetadata || {};
        const license = meta.LicenseShortName?.value || meta.UsageTerms?.value || '';
        if (!licenseAllowed(license)) continue;
        const url = info.thumburl || info.url;
        if (url && isCleanPhotoCandidate(url)) {
          const artist = String(meta.Artist?.value || 'Wikimedia Contributor').replace(/<[^>]+>/g, '').trim();
          hits.push({
            imageUrl: url,
            sourceKind: 'commons_similar',
            credit: `${artist} / Wikimedia Commons (${license})`,
            pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
          });
        }
      }
    } catch (_) {}
    return hits;
  }

  function isWhitePosterGraphic(img) {
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 64, 64);
      const { data } = ctx.getImageData(0, 0, 64, 64);
      let white = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) < 20) {
          white += 1;
        }
      }
      return white / (64 * 64) >= 0.46;
    } catch (_) {
      return false;
    }
  }

  async function canLoadCorsImage(url, rejectWhitePoster = true) {
    if (!url) return false;
    const { img, corsBlocked } = await window.PRESSROOM_ENGINE.loadImage(url);
    if (!img || corsBlocked || img.width < 340 || img.height < 200) return false;
    if (rejectWhitePoster && isWhitePosterGraphic(img)) return false;
    return true;
  }

  async function resolveStoryImage(story, relayUrl = '', opts = {}) {
    const rejectWhitePoster = opts.rejectWhitePoster !== false;
    const candidates = [];
    const seenUrls = new Set();
    let articleParagraphs = [];

    async function tryPush(cand) {
      if (!cand?.imageUrl || seenUrls.has(cand.imageUrl) || candidates.length >= 5) return false;
      seenUrls.add(cand.imageUrl);
      if (cand.imageUrl.startsWith('data:image/') || await canLoadCorsImage(cand.imageUrl, rejectWhitePoster)) {
        candidates.push(cand);
        return true;
      }
      return false;
    }

    if (relayUrl && story.link) {
      try {
        const res = await fetch(`${relayUrl}?action=enrich&url=${encodeURIComponent(story.link)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.paragraphs)) articleParagraphs = data.paragraphs;
          if (data?.dataUrl) {
            await tryPush({
              imageUrl: data.dataUrl,
              sourceKind: 'news_image',
              credit: `News photo (${story.publisher || 'Publisher'})`,
              pageUrl: data.resolvedUrl || story.link
            });
          } else if (data?.imageUrl && !isBadNewsUrl(data.imageUrl)) {
            await tryPush({
              imageUrl: data.imageUrl,
              sourceKind: 'news_image',
              credit: `News photo (${story.publisher || 'Publisher'})`,
              pageUrl: data.resolvedUrl || story.link
            });
          }
        }
      } catch (_) {}
    }

    if (story.imageUrl && !isBadNewsUrl(story.imageUrl)) {
      const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(story.imageUrl)}&w=1200`;
      const loadedDirect = await tryPush({
        imageUrl: story.imageUrl,
        sourceKind: 'news_image',
        credit: `News photo (${story.publisher || 'Publisher'})`,
        pageUrl: story.link || ''
      });
      if (!loadedDirect) {
        await tryPush({
          imageUrl: wsrvUrl,
          sourceKind: 'news_image',
          credit: `News photo (${story.publisher || 'Publisher'})`,
          pageUrl: story.link || ''
        });
      }
    }

    let secondaryImageUrl = '';
    if (story.secondaryImageUrl && !isBadNewsUrl(story.secondaryImageUrl) && story.secondaryImageUrl !== story.imageUrl) {
      const secDirect = await canLoadCorsImage(story.secondaryImageUrl);
      if (secDirect) {
        secondaryImageUrl = story.secondaryImageUrl;
      } else {
        const secWsrv = `https://wsrv.nl/?url=${encodeURIComponent(story.secondaryImageUrl)}&w=1200`;
        if (await canLoadCorsImage(secWsrv)) secondaryImageUrl = secWsrv;
      }
    }

    // Only look up Wikimedia topic photos if no direct news photo loaded
    if (candidates.length === 0) {
      const queries = buildSearchQueries(story);
      for (const q of queries) {
        if (candidates.length >= 4) break;
        const [commonsHits, wikiHits] = await Promise.all([
          searchCommonsImages(q),
          searchWikipediaPhotos(q)
        ]);
        for (const hit of [...wikiHits, ...commonsHits]) {
          if (candidates.length >= 4) break;
          await tryPush(hit);
        }
      }
    }

    const base = candidates.length
      ? { ...candidates[0], candidates, activeIndex: 0 }
      : { imageUrl: '', sourceKind: 'backdrop_only', credit: 'Editorial colored backdrop', pageUrl: '', candidates: [], activeIndex: 0 };

    return {
      ...base,
      secondaryImageUrl,
      articleParagraphs
    };
  }

  window.ENROOTONE_MEDIA = {
    buildSearchQueries,
    resolveStoryImage
  };
  window.TERVIQ_MEDIA = window.ENROOTONE_MEDIA;
})();

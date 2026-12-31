(() => {
  const ENGINE = window.ENROOTONE_ENGINE;
  const LIMITS = ENGINE.LIMITS;

  function isTeluguChannel(channel) {
    return !channel || !channel.id || channel.id === 'telugu' || channel.id === 'ts-ap';
  }

  // A cover is the first editorial promise. Do not create a publishable card
  // from a headline plus a thin one-line summary.
  const COVER_MIN_HEADLINE_CHARS = 24;
  const COVER_MIN_SUMMARY_CHARS = 110;
  const COVER_MIN_INFO_CHARS = 130;

  const TELANGANA_TERMS = [
    'telangana', 'hyderabad', 'warangal', 'karimnagar', 'nizamabad', 'khammam',
    'nalgonda', 'mahabubnagar', 'adilabad', 'secunderabad', 'siddipet', 'kaleshwaram',
    'sircilla', 'rajanna sircilla', 'jagtial', 'peddapalli', 'kamareddy', 'sangareddy',
    'medak', 'vikarabad', 'nirmal', 'mancherial', 'suryapet', 'mahabubabad', 'wanaparthy',
    'gadwal', 'kothagudem', 'bhadradri', 'bhupalpally', 'mulugu', 'nagarkurnool', 'narayanpet', 'asifabad', 'jangaon',
    'తెలంగాణ', 'హైదరాబాద్', 'వరంగల్', 'కరీంనగర్', 'నిజామాబాద్', 'ఖమ్మం',
    'నల్గొండ', 'మహబూబ్', 'ఆదిలాబాద్', 'సికింద్రాబాద్', 'సిద్దిపేట', 'సిరిసిల్ల',
    'రాజన్న సిరిసిల్ల', 'జగిత్యాల', 'పెద్దపల్లి', 'కామారెడ్డి', 'సంగారెడ్డి', 'మెదక్',
    'వికారాబాద్', 'నిర్మల్', 'మంచిర్యాల', 'సూర్యాపేట', 'మహబూబాబాద్', 'వనపర్తి',
    'గద్వాల', 'కొత్తగూడెం', 'భద్రాద్రి', 'భూపాలపల్లి', 'ములుగు', 'జనగామ', 'కాళేశ్వరం', 'రేవంత్'
  ];

  const AP_TERMS = [
    'andhra', 'amaravati', 'vijayawada', 'visakhapatnam', 'vizag', 'tirupati',
    'kurnool', 'guntur', 'rajahmundry', 'kakinada', 'nellore', 'polavaram',
    'palnadu', 'narasaraopet', 'bapatla', 'eluru', 'machilipatnam', 'krishna',
    'ongole', 'prakasam', 'chittoor', 'madanapalle', 'anakapalli', 'vizianagaram',
    'srikakulam', 'amalapuram', 'nandyal', 'kadapa', 'anantapur', 'puttaparthi', 'rayachoti',
    'ఆంధ్ర', 'అమరావతి', 'విజయవాడ', 'విశాఖ', 'తిరుపతి', 'కర్నూలు',
    'గుంటూరు', 'రాజమండ్రి', 'కాకినాడ', 'నెల్లూరు', 'పోలవరం', 'పల్నాడు',
    'నరసరావుపేట', 'బాపట్ల', 'ఏలూరు', 'మచిలీపట్నం', 'ఒంగోలు', 'ప్రకాశం',
    'చిత్తూరు', 'అనకాపల్లి', 'విజయనగరం', 'శ్రీకాకుళం', 'నంద్యాల', 'కడప', 'అనంతపురం', 'చంద్రబాబు'
  ];

  const RULES = [
    {
      id: 'sports-score',
      presetId: 'post-004',
      altIds: ['post-002', 'post-001'],
      terms: ['cricket', 'ipl', 'srh', 'bcci', 't20', 'test match', 'wickets', 'scored runs', 'century', 'badminton', 'tennis', 'kabaddi', 'stadium', 'football', 'hockey', 'olympics', 'క్రికెట్', 'మ్యాచ్', 'వికెట్లు', 'పరుగులు', 'గోల్', 'ట్రోఫీ', 'బ్యాడ్మింటన్', 'కబడ్డీ', 'పతకం']
    },
    {
      id: 'weather-flood',
      presetId: 'post-003',
      altIds: ['post-005', 'post-001'],
      terms: ['rain', 'flood', 'cyclone', 'imd', 'monsoon', 'musi', 'heavy rain', 'వర్షం', 'వర్షాలు', 'వరద', 'తుపాను', 'వాతావరణ', 'మూసీ', 'అల్పపీడనం']
    },
    {
      id: 'official-go',
      presetId: 'post-006',
      altIds: ['post-005', 'post-001'],
      terms: ['cabinet', 'assembly', 'bill', 'g.o.', 'govt order', 'press release', 'scheme', 'welfare', 'cm ', 'chief minister', 'కేబినెట్', 'అసెంబ్లీ', 'జీవో', 'ప్రభుత్వం', 'ఉత్తర్వులు', 'పథకం', 'ముఖ్యమంత్రి', 'మంత్రివర్గ']
    },
    {
      id: 'breaking-wire',
      presetId: 'post-001',
      altIds: ['post-002', 'post-005'],
      terms: ['breaking', 'traffic', 'diversion', 'power cut', 'water supply', 'outage', 'accident', 'fire', 'curfew', 'alert', 'ట్రాఫిక్', 'ప్రమాదం', 'అగ్ని', 'విద్యుత్', 'బంద్', 'కలకలం', 'హెచ్చరిక']
    },
    {
      id: 'data-metrics',
      presetId: 'post-005',
      altIds: ['post-006', 'post-002'],
      terms: ['budget', 'crore', 'percent', '%', 'inflation', 'gdp', 'aqi', 'reservoir', 'vacancies', 'recruitment', 'బడ్జెట్', 'కోట్లు', 'శాతం', 'ఉద్యోగాలు', 'నోటిఫికేషన్', 'రిజర్వాయర్', 'నీటిమట్టం']
    },
    {
      id: 'public-service',
      presetId: 'post-006',
      altIds: ['post-003', 'post-005'],
      terms: ['advisory', 'helpline', 'dengue', 'exam', 'hall ticket', 'metro', 'train', 'cyber', 'scam', 'scholarship', 'పరీక్ష', 'హాల్ టికెట్', 'మెట్రో', 'రైలు', 'సైబర్', 'మోసం', 'హెల్ప్', 'వ్యాధి', 'డెంగ్యూ']
    },
    {
      id: 'health-civic',
      presetId: 'post-005',
      altIds: ['post-003', 'post-006'],
      terms: ['organ', 'jeevandan', 'hospital', 'doctor', 'medical', 'health', 'surgery', 'patients', 'ఆసుపత్రి', 'వైద్య', 'అవయవ', 'ఆరోగ్య']
    },
    {
      id: 'heritage-culture',
      presetId: 'post-004',
      altIds: ['post-003', 'post-006'],
      terms: ['festival', 'bonalu', 'bathukamma', 'temple', 'heritage', 'charminar', 'cinema', 'film', 'food', 'బోనాలు', 'బతుకమ్మ', 'జాతర', 'ఆలయం', 'చార్మినార్', 'సినిమా', 'పండుగ']
    },
    {
      id: 'profile-interview',
      presetId: 'post-002',
      altIds: ['post-004', 'post-005'],
      terms: ['interview', 'appointed', 'profile', 'founder', 'tribute', 'ఇంటర్వ్యూ', 'నియామకం', 'ప్రొఫైల్', 'నివాళి']
    },
    {
      id: 'court-report',
      presetId: 'post-002',
      altIds: ['post-001', 'post-006'],
      terms: ['high court', 'supreme court', 'verdict', 'bail', 'petition', 'హైకోర్టు', 'సుప్రీంకోర్టు', 'తీర్పు', 'బెయిల్', 'పిటిషన్']
    }
  ];

  function cleanHeadline(rawTitle, publisher) {
    let text = String(rawTitle || '').replace(/\s+/g, ' ').trim();
    const pub = String(publisher || '').trim();
    if (pub) {
      const esc = pub.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`(?:\\s+(?:[-–—|])\\s+${esc})+$`, 'i'), '').trim();
    }
    text = text.replace(
      /\s+(?:[-–—|])\s+(?:Telangana Today|The Hans India|Hans India|ABP Desam|10TV|Namasthe Telangana|Eenadu|Sakshi|Andhrajyothy|TV9 Telugu|NTV Telugu|V6 News|Greatandhra|Gulte|Siasat|Deccan Chronicle|The Hindu|Indian Express|NewsMeter|TNews)$/i,
      ''
    ).trim();
    text = text.replace(/\s+\|\s+[^|]{2,35}$/, '').trim();
    // Strip ASCII/English SEO prefix tags (e.g. "Telangana Global Summit: పర్యాటక...") when pure Telugu follows
    const teluguPrefixed = text.match(/^[A-Za-z0-9\s.'"&/,()-]{3,48}:\s+(.+)$/);
    if (teluguPrefixed && /[\u0C00-\u0C7F]/.test(teluguPrefixed[1]) && teluguPrefixed[1].trim().length >= 20) {
      text = teluguPrefixed[1].trim();
    }
    return text || rawTitle;
  }

  function hasTopicTerm(text, term) {
    if (!term) return false;
    if (/^[a-z0-9].*[a-z0-9]$/i.test(term)) {
      const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`, 'i').test(text);
    }
    return text.includes(term);
  }

  function detectRegion(story, channel = null) {
    const loc = String(story.sheetLocation || '').trim();
    const text = `${loc} ${story.title || ''} ${story.snippet || ''} ${story.regionHint || ''}`.toLowerCase();
    if (!isTeluguChannel(channel)) {
      for (const rule of channel.regionRules || []) {
        if ((rule.terms || []).some(t => hasTopicTerm(text, t))) {
          return { code: rule.code, label: rule.label };
        }
      }
      return channel.defaultRegion || { code: channel.id, label: String(channel.id).toUpperCase() };
    }
    const leadText = `${loc} ${story.title || ''} ${String(story.snippet || '').slice(0, 260)}`.toLowerCase();
    const isTS = TELANGANA_TERMS.some(t => hasTopicTerm(leadText, t)) || story.regionHint === 'telangana';
    const isAP = AP_TERMS.some(t => hasTopicTerm(leadText, t)) || story.regionHint === 'andhra-pradesh';
    if (isTS && isAP) return { code: 'telugu-states', label: 'TELANGANA · AP' };
    if (story.regionHint === 'andhra-pradesh' && isAP) return { code: 'andhra-pradesh', label: 'ANDHRA PRADESH' };
    if (isAP) return { code: 'andhra-pradesh', label: 'ANDHRA PRADESH' };
    return { code: 'telangana', label: 'TELANGANA' };
  }

  function formatIstDate(isoString) {
    if (!isoString) return 'RECENT EDITION';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return 'RECENT EDITION';
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }

  function extractMetric(text) {
    const m = String(text || '').match(/(?:₹\s?[\d,.]+\s?(?:Cr|Crore|Lakh|కోట్లు)?|\d+(?:\.\d+)?\s?%|\d+(?:,\d+)+\s?(?:posts|vacancies|mm|MW))/i);
    return m ? ENGINE.clampText(m[0], LIMITS.statValue) : '';
  }

  function extractScore(text) {
    const m = String(text || '').match(/\b\d{1,3}\/\d{1,2}\b|\b\d{1,2}-\d{1,2}\b/);
    return m ? ENGINE.clampText(m[0], LIMITS.score) : '';
  }

  const TEXT_FIRST_PRESET_IDS = ['post-001'];

  function explainPresetMatch(story, registry, hasPhoto, channel = null) {
    const fixedId = String(channel?.fixedTemplate || 'post-001').trim();
    const preset = (Array.isArray(registry) && (registry.find(p => p.id === fixedId) || registry[0])) || {
      id: 'post-001',
      number: '001',
      name: 'EnrootOne Fixed Editorial',
      posture: 'full-photo-cover'
    };
    return {
      preset,
      reason: `fixed:${preset.id}${hasPhoto ? '' : ':text-first'}`
    };
  }

  function pickPreset(story, registry, hasPhoto, channel = null) {
    return explainPresetMatch(story, registry, hasPhoto, channel).preset;
  }

  function splitIntoSentences(text) {
    const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return [];
    const MARK = '\uE000';
    const shielded = cleaned
      .replace(/\.{2,}/g, '. ')
      .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Rs|No|Sq|Km|Cr|vs)\./gi, `$1${MARK}`)
      .replace(/(^|[\s(])([A-Z])\.(?=\s+[A-Z])/g, `$1$2${MARK}`);
    return shielded
      .split(/(?<=[.!?।॥])\s+/)
      .map(s => s.replace(new RegExp(MARK, 'g'), '.').trim())
      .filter(Boolean);
  }

  function splitSentences(text) {
    return splitIntoSentences(text).filter(s => s.length >= 20);
  }

  function normCompare(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim();
  }

  function isSameOrSubsumed(a, b) {
    const na = normCompare(a);
    const nb = normCompare(b);
    if (!na || !nb) return false;
    return na === nb || (na.length > 20 && nb.includes(na)) || (nb.length > 20 && na.includes(nb));
  }

  function fitCompleteSentences(text, maxChars) {
    const clean = String(text || '').replace(/\s+/g, ' ').replace(/\.{2,}/g, '. ').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const ensureEnd = (str) => {
      const s = String(str || '').replace(/[,\s;:\-–—…]+$/g, '').trim();
      if (!s) return '';
      return /[.!?।॥]$/.test(s) ? s : `${s}.`;
    };
    if (clean.length <= maxChars) return ensureEnd(clean);
    const sents = splitIntoSentences(clean);
    let acc = '';
    for (const s of sents) {
      const next = acc ? `${acc} ${s}` : s;
      if (next.length > maxChars) break;
      acc = next;
    }
    if (acc.length >= Math.min(85, clean.length * 0.45)) return ensureEnd(acc);
    // Single oversized Telugu/English sentence: trim cleanly at clause/word boundary and close sentence
    const slice = clean.slice(0, maxChars);
    const clauseBreak = slice.match(/^([\s\S]{85,}?)(?:[,;–—-]|\s+:\s+)/);
    if (clauseBreak && clauseBreak[1].trim().length >= 85) {
      return ensureEnd(clauseBreak[1]);
    }
    const wordBound = slice.replace(/\s+\S*$/, '').trim();
    return ensureEnd(wordBound.length >= 60 ? wordBound : ENGINE.clampText(clean, maxChars - 1));
  }

  function assessCoverInfo(cardData = {}) {
    const headline = String(cardData.headline || '').trim();
    const summary = String(cardData.summary || '').trim();
    const reasons = [];
    if (headline.length < COVER_MIN_HEADLINE_CHARS) {
      reasons.push(`Cover headline too short (<${COVER_MIN_HEADLINE_CHARS} chars)`);
    }
    if (summary.length < COVER_MIN_SUMMARY_CHARS) {
      reasons.push(`Cover summary too short (<${COVER_MIN_SUMMARY_CHARS} chars)`);
    }
    if (headline.length + summary.length < COVER_MIN_INFO_CHARS) {
      reasons.push(`Cover slide information insufficient (<${COVER_MIN_INFO_CHARS} headline + summary chars)`);
    }
    if (summary && !/[.!?।॥]$/.test(summary)) {
      reasons.push('Cover summary must end with a complete sentence');
    }
    return { passed: reasons.length === 0, reasons };
  }

  function splitTextIntoBalancedPair(text) {
    const sents = splitIntoSentences(text);
    if (sents.length < 2) return [text];
    const target = text.length / 2;
    let bestIdx = 1;
    let bestDiff = Infinity;
    let accLen = 0;
    for (let i = 0; i < sents.length - 1; i++) {
      accLen += (i ? 1 : 0) + sents[i].length;
      const diff = Math.abs(accLen - target);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i + 1;
      }
    }
    return [sents.slice(0, bestIdx).join(' '), sents.slice(bestIdx).join(' ')];
  }

  function paginateParagraphs(paragraphs, pageCap = 760, maxPages = 3) {
    const units = [];
    for (const p of paragraphs) {
      if (p.length <= pageCap) {
        units.push(p);
      } else {
        // Split very long paragraph cleanly on sentence boundaries
        const sents = splitIntoSentences(p);
        let cur = '';
        for (const s of sents) {
          const test = cur ? `${cur} ${s}` : s;
          if (test.length > pageCap && cur) {
            units.push(cur);
            cur = s;
          } else {
            cur = test;
          }
        }
        if (cur) units.push(cur);
      }
    }

    const pages = [];
    let current = [];
    let curLen = 0;

    for (const unit of units) {
      const addedLen = (current.length ? 2 : 0) + unit.length;
      if (current.length && (curLen + addedLen > pageCap || current.length >= 6)) {
        pages.push(current.join('\n\n'));
        if (pages.length >= maxPages) break;
        current = [unit];
        curLen = unit.length;
      } else {
        current.push(unit);
        curLen += addedLen;
      }
    }
    if (current.length && pages.length < maxPages) {
      pages.push(current.join('\n\n'));
    }

    // Rebalance thin last slide (< 340 chars) so no slide looks empty
    if (pages.length >= 2 && pages[pages.length - 1].length < 340) {
      const combined = `${pages[pages.length - 2]}\n\n${pages[pages.length - 1]}`;
      if (combined.length <= 860) {
        pages.splice(pages.length - 2, 2, combined);
      } else {
        const balanced = splitTextIntoBalancedPair(combined);
        if (balanced.length === 2 && balanced[0].length >= 300 && balanced[1].length >= 300) {
          pages.splice(pages.length - 2, 2, balanced[0], balanced[1]);
        }
      }
    }
    return pages;
  }

  function dedupeRepeatedSentences(text, seenList) {
    const sents = splitIntoSentences(text);
    const kept = [];
    for (const s of sents) {
      if (seenList.some(prev => isSameOrSubsumed(prev, s))) continue;
      seenList.push(s);
      kept.push(s);
    }
    return kept.join(' ');
  }

  function fitCleanHeadline(rawHeadline, maxChars = LIMITS.headline) {
    const clean = String(rawHeadline || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length <= maxChars) return clean;
    const slice = clean.slice(0, maxChars + 1);
    const clauseBreak = slice.match(/^([\s\S]{42,}?)(?:[,;–—-]|\s+:\s+|\s+(?:with|amid|after|over|as|following)\b)/i);
    if (clauseBreak && clauseBreak[1].trim().length >= 42) {
      return clauseBreak[1].trim();
    }
    const wordBound = slice.slice(0, maxChars).replace(/\s+\S*$/, '').trim();
    return wordBound.length >= 42 ? wordBound : ENGINE.clampText(clean, maxChars);
  }

  function buildCardDataForStory(story, mediaResult = {}, channel = null) {
    const region = detectRegion(story, channel);
    const headline = fitCleanHeadline(cleanHeadline(story.title, story.publisher), LIMITS.headline);
    const rawSnippet = cleanHeadline(story.snippet || '', story.publisher);
    const distinctSnippet = rawSnippet && !isSameOrSubsumed(rawSnippet, headline) ? rawSnippet : '';

    const rawParagraphs = Array.isArray(mediaResult.articleParagraphs) && mediaResult.articleParagraphs.length
      ? mediaResult.articleParagraphs
      : (Array.isArray(story.rssParagraphs) && story.rssParagraphs.length
        ? story.rssParagraphs
        : splitSentences(distinctSnippet));

    const paragraphs = [];
    const seenSentences = [headline];
    for (let idx = 0; idx < rawParagraphs.length; idx++) {
      const cleanP = String(rawParagraphs[idx] || '').replace(/\s+/g, ' ').trim();
      if (cleanP.length < 25) continue;
      // Skip leading wire image captions (e.g. "Minister X with students on Monday") when article body follows
      if (idx === 0 && rawParagraphs.length > 1 && cleanP.length < 180 && !/[.?!।]$/.test(cleanP)) {
        continue;
      }
      const dedupedP = dedupeRepeatedSentences(cleanP, seenSentences);
      if (dedupedP.length >= 25) paragraphs.push(dedupedP);
    }

    const istTime = formatIstDate(story.publishedAt, channel);
    const hasVideoShortCopy = Boolean(story.videoUrl) && !paragraphs.length && !distinctSnippet;
    const firstPara = paragraphs[0] || distinctSnippet || (hasVideoShortCopy ? '' : `${region.label} update via ${story.publisher || 'news desk'} (${istTime}).`);
    const initialCover = firstPara ? fitCompleteSentences(firstPara, LIMITS.summary) : '';
    const coverLeadSource = (initialCover.length < COVER_MIN_SUMMARY_CHARS && paragraphs.length > 1)
      ? paragraphs.slice(0, 2).join(' ')
      : firstPara;
    const coverSummary = coverLeadSource ? fitCompleteSentences(coverLeadSource, LIMITS.summary) : '';

    // Preserve Paragraph 1 at the start of Slide 2 since Slide 1 cover displays Headline only
    const continuationParas = paragraphs;

    const allText = `${headline} ${paragraphs.join(' ')} ${distinctSnippet}`;
    const metric = extractMetric(allText);
    const score = extractScore(allText);
    const imageUrl = mediaResult.imageUrl || '';
    const secondaryImageUrl = (mediaResult.secondaryImageUrl && mediaResult.secondaryImageUrl !== imageUrl)
      ? mediaResult.secondaryImageUrl
      : '';

    let imageCredit = '';
    if (mediaResult.sourceKind === 'cloudinary_video') {
      imageCredit = mediaResult.credit || `Video: ${story.publisher || 'Eyewitness'}`;
    } else if (imageUrl) {
      if (mediaResult.sourceKind === 'gemini_editorial') {
        imageCredit = mediaResult.credit || 'Illustrative Visual: EnrootOne Desk';
      } else if (mediaResult.sourceKind === 'ai_openai' || mediaResult.sourceKind === 'video_poster_frame') {
        imageCredit = mediaResult.credit || 'Visual: EnrootOne Desk';
      } else if (mediaResult.sourceKind === 'stock_pexels' || mediaResult.sourceKind === 'stock_wikipedia' || mediaResult.sourceKind === 'wikipedia_similar' || mediaResult.sourceKind === 'commons_similar') {
        imageCredit = mediaResult.credit || 'Illustrative photo: Wikimedia';
      } else {
        imageCredit = `Photo: ${story.publisher || 'News feed'}`;
      }
    }

    // Fill each slide to full capacity (~760 chars); add more slides ONLY when content exceeds one slide's space
    const sourceUnits = continuationParas.length
      ? continuationParas
      : [distinctSnippet || (hasVideoShortCopy ? '' : `${headline}. Reported by ${story.publisher || 'regional news desk'} (${istTime}).`)].filter(Boolean);
    const pages = sourceUnits.length ? paginateParagraphs(sourceUnits, 760, 3) : [];
    const isCompleteStory = paragraphs.length >= 2 && pages.join('').length >= sourceUnits.join('').length * 0.85;

    const pubLabel = story.publisher || channel?.brandName || 'EnrootOne';
    const lastCredits = imageUrl
      ? `Credits · Source: ${pubLabel} · ${imageCredit}`
      : `Credits · Source: ${pubLabel} · ${region.label}`;

    const slides = pages.map((pageBody, idx) => {
      const isLast = idx === pages.length - 1;
      const useSecondary = idx === 0 && Boolean(secondaryImageUrl) && pageBody.length <= 460;
      // Keep the visual thread alive across the carousel. The cover image is the
      // story's verified visual anchor, so content slides inherit it unless a
      // deliberately different secondary image is available for slide one.
      const slideImage = useSecondary ? secondaryImageUrl : imageUrl;
      const slideType = isLast ? 'full-story' : 'point';
      let title = 'Story Report';
      if (isLast) {
        title = isCompleteStory ? 'Full Story' : 'Story Digest';
      } else if (idx > 0) {
        title = 'Continued';
      }
      return {
        type: slideType,
        title,
        body: pageBody,
        caption: isLast ? lastCredits : '',
        imageUrl: slideImage,
        imageTreatment: slideImage ? 'continuity' : '',
        textOnly: !slideImage
      };
    });

    const DESIGN = globalThis.ENROOTONE_DESIGN;
    const editorialCategory = DESIGN?.classifyEditorialCategory
      ? DESIGN.classifyEditorialCategory({
        category: story.category,
        kicker: story.kicker,
        headline,
        summary: coverSummary,
        body: paragraphs.join(' '),
        tags: story.customHashtags
      })
      : 'TRENDING';

    return ENGINE.normalizeData({
      storyId: story.id || '',
      category: editorialCategory,
      brandBadge: channel?.brandBadge || 'ENROOTONE',
      brandSuffix: channel?.brandSuffix || '',
      imageUrl,
      imageCredit,
      trimCornerWatermark: mediaResult.sourceKind === 'gemini_editorial',
      kicker: region.label,
      headline,
      summary: coverSummary,
      source: story.publisher || channel?.sourceFallback || 'ENROOTONE DESK',
      meta: `${istTime} · ${region.label}`,
      cta: 'SWIPE FOR MORE →',
      score: score || 'LIVE SCORE',
      statValue: metric || 'KEY',
      statLabel: region.label,
      slides
    });
  }

  const GEO_PLACES = [
    // Telangana cities & districts
    { code: 'hyderabad', city: 'Hyderabad', state: 'Telangana', country: 'IN', lat: 17.385, lng: 78.4867, cityTag: '#Hyderabad', stateTag: '#Telangana', terms: ['hyderabad', 'secunderabad', 'ghmc', 'hitec', 'cyberabad', 'gachibowli', 'shamshabad', 'charminar', 'musi', 'jubilee hills', 'banjara hills', 'kukatpally', 'vikarabad', 'medchal', 'malkajgiri', 'rangareddy', 'హైదరాబాద్', 'సికింద్రాబాద్', 'శంషాబాద్', 'చార్మినార్', 'మూసీ', 'వికారాబాద్', 'మేడ్చల్', 'రంగారెడ్డి'] },
    { code: 'sircilla', city: 'Sircilla', state: 'Telangana', country: 'IN', lat: 18.3895, lng: 78.8091, cityTag: '#Sircilla', stateTag: '#Telangana', terms: ['sircilla', 'rajanna sircilla', 'vemulawada', 'సిరిసిల్ల', 'రాజన్న సిరిసిల్ల', 'వేములవాడ'] },
    { code: 'warangal', city: 'Warangal', state: 'Telangana', country: 'IN', lat: 17.9689, lng: 79.5941, cityTag: '#Warangal', stateTag: '#Telangana', terms: ['warangal', 'hanamkonda', 'kazipet', 'jangaon', 'mahabubabad', 'bhupalpally', 'mulugu', 'వరంగల్', 'హనుమకొండ', 'జనగామ', 'మహబూబాబాద్', 'భూపాలపల్లి', 'ములుగు'] },
    { code: 'karimnagar', city: 'Karimnagar', state: 'Telangana', country: 'IN', lat: 18.4386, lng: 79.1288, cityTag: '#Karimnagar', stateTag: '#Telangana', terms: ['karimnagar', 'jagtial', 'peddapalli', 'ramagundam', 'manthani', 'కరీంనగర్', 'జగిత్యాల', 'పెద్దపల్లి', 'రామగుండం'] },
    { code: 'nizamabad', city: 'Nizamabad', state: 'Telangana', country: 'IN', lat: 18.6725, lng: 78.0941, cityTag: '#Nizamabad', stateTag: '#Telangana', terms: ['nizamabad', 'kamareddy', 'bodhan', 'armoor', 'నిజామాబాద్', 'కామారెడ్డి', 'బోధన్'] },
    { code: 'khammam', city: 'Khammam', state: 'Telangana', country: 'IN', lat: 17.2473, lng: 80.1514, cityTag: '#Khammam', stateTag: '#Telangana', terms: ['khammam', 'bhadradri', 'kothagudem', 'bhadrachalam', 'ఖమ్మం', 'భద్రాద్రి', 'కొత్తగూడెం', 'భద్రాచలం'] },
    { code: 'nalgonda', city: 'Nalgonda', state: 'Telangana', country: 'IN', lat: 17.0575, lng: 79.269, cityTag: '#Nalgonda', stateTag: '#Telangana', terms: ['nalgonda', 'yadadri', 'bhongir', 'suryapet', 'munugode', 'miryalaguda', 'నల్గొండ', 'యాదాద్రి', 'సూర్యాపేట', 'మునుగోడు'] },
    { code: 'mahabubnagar', city: 'Mahabubnagar', state: 'Telangana', country: 'IN', lat: 16.7488, lng: 78.0035, cityTag: '#Mahabubnagar', stateTag: '#Telangana', terms: ['mahabubnagar', 'nagarkurnool', 'wanaparthy', 'gadwal', 'narayanpet', 'మహబూబ్', 'నాగర్ కర్నూల్', 'వనపర్తి', 'గద్వాల', 'నారాయణపేట'] },
    { code: 'adilabad', city: 'Adilabad', state: 'Telangana', country: 'IN', lat: 19.6641, lng: 78.532, cityTag: '#Adilabad', stateTag: '#Telangana', terms: ['adilabad', 'mancherial', 'nirmal', 'asifabad', 'ఆదిలాబాద్', 'మంచిర్యాల', 'నిర్మల్', 'ఆసిఫాబాద్'] },
    { code: 'siddipet', city: 'Siddipet', state: 'Telangana', country: 'IN', lat: 18.1019, lng: 78.852, cityTag: '#Siddipet', stateTag: '#Telangana', terms: ['siddipet', 'gajwel', 'erravelli', 'medak', 'సిద్దిపేట', 'ఎర్రవెల్లి', 'మెదక్'] },
    { code: 'sangareddy', city: 'Sangareddy', state: 'Telangana', country: 'IN', lat: 17.6194, lng: 78.0816, cityTag: '#Sangareddy', stateTag: '#Telangana', terms: ['sangareddy', 'zaheerabad', 'patancheru', 'సంగారెడ్డి', 'జహీరాబాద్', 'పటాన్‌చెరు'] },
    // Andhra Pradesh cities & districts
    { code: 'tirupati', city: 'Tirupati', state: 'Andhra Pradesh', country: 'IN', lat: 13.6288, lng: 79.4192, cityTag: '#Tirupati', stateTag: '#AndhraPradesh', terms: ['tirupati', 'tirumala', 'ttd', 'chittoor', 'madanapalle', 'srikalahasti', 'తిరుపతి', 'తిరుమల', 'టీటీడీ', 'చిత్తూరు'] },
    { code: 'palnadu', city: 'Palnadu', state: 'Andhra Pradesh', country: 'IN', lat: 16.2351, lng: 80.0493, cityTag: '#Palnadu', stateTag: '#AndhraPradesh', terms: ['palnadu', 'narasaraopet', 'sattenapalle', 'macherla', 'piduguralla', 'పల్నాడు', 'నరసరావుపేట', 'మాచర్ల'] },
    { code: 'amaravati', city: 'Amaravati', state: 'Andhra Pradesh', country: 'IN', lat: 16.573, lng: 80.3575, cityTag: '#Amaravati', stateTag: '#AndhraPradesh', terms: ['amaravati', 'crda', 'అమరావతి'] },
    { code: 'vijayawada', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'IN', lat: 16.5062, lng: 80.648, cityTag: '#Vijayawada', stateTag: '#AndhraPradesh', terms: ['vijayawada', 'bezawada', 'ntr district', 'machilipatnam', 'eluru', 'gudivada', 'విజయవాడ', 'మచిలీపట్నం', 'ఏలూరు'] },
    { code: 'visakhapatnam', city: 'Visakhapatnam', state: 'Andhra Pradesh', country: 'IN', lat: 17.6868, lng: 83.2185, cityTag: '#Visakhapatnam', stateTag: '#AndhraPradesh', terms: ['visakhapatnam', 'vizag', 'araku', 'anakapalli', 'vizianagaram', 'srikakulam', 'parvathipuram', 'alluri', 'విశాఖ', 'వైజాగ్', 'అనకాపల్లి', 'విజయనగరం', 'శ్రీకాకుళం'] },
    { code: 'guntur', city: 'Guntur', state: 'Andhra Pradesh', country: 'IN', lat: 16.3067, lng: 80.4365, cityTag: '#Guntur', stateTag: '#AndhraPradesh', terms: ['guntur', 'mangalagiri', 'tenali', 'bapatla', 'ongole', 'prakasam', 'గుంటూరు', 'మంగళగిరి', 'బాపట్ల', 'ఒంగోలు', 'ప్రకాశం'] },
    { code: 'kurnool', city: 'Kurnool', state: 'Andhra Pradesh', country: 'IN', lat: 15.8281, lng: 78.0373, cityTag: '#Kurnool', stateTag: '#AndhraPradesh', terms: ['kurnool', 'nandyal', 'adoni', 'కర్నూలు', 'నంద్యాల'] },
    { code: 'nellore', city: 'Nellore', state: 'Andhra Pradesh', country: 'IN', lat: 14.4426, lng: 79.9865, cityTag: '#Nellore', stateTag: '#AndhraPradesh', terms: ['nellore', 'sricity', 'kavali', 'నెల్లూరు'] },
    { code: 'rajahmundry', city: 'Rajahmundry', state: 'Andhra Pradesh', country: 'IN', lat: 17.0005, lng: 81.804, cityTag: '#Rajahmundry', stateTag: '#AndhraPradesh', terms: ['rajahmundry', 'east godavari', 'kakinada', 'bhimavaram', 'amalapuram', 'west godavari', 'రాజమండ్రి', 'కాకినాడ', 'భీమవరం', 'అమలాపురం'] },
    { code: 'kadapa', city: 'Kadapa', state: 'Andhra Pradesh', country: 'IN', lat: 14.4673, lng: 78.8242, cityTag: '#Kadapa', stateTag: '#AndhraPradesh', terms: ['kadapa', 'cuddapah', 'rayachoti', 'annamayya', 'pulivendula', 'కడప'] },
    { code: 'anantapur', city: 'Anantapur', state: 'Andhra Pradesh', country: 'IN', lat: 14.6819, lng: 77.6006, cityTag: '#Anantapur', stateTag: '#AndhraPradesh', terms: ['anantapur', 'hindupur', 'puttaparthi', 'sri sathya sai', 'అనంతపురం', 'పుట్టపర్తి'] },
    // Pan-India metros & states
    { code: 'mumbai', city: 'Mumbai', state: 'Maharashtra', country: 'IN', lat: 19.076, lng: 72.8777, cityTag: '#Mumbai', stateTag: '#Maharashtra', terms: ['mumbai', 'maharashtra', 'sebi', 'rbi', 'sensex', 'nifty', 'bse', 'nse', 'pune', 'nagpur', 'ముంబై', 'మహారాష్ట్ర'] },
    { code: 'delhi-ncr', city: 'New Delhi', state: 'Delhi', country: 'IN', lat: 28.6139, lng: 77.209, cityTag: '#NewDelhi', stateTag: '#Delhi', terms: ['new delhi', 'delhi', 'parliament', 'lok sabha', 'rajya sabha', 'supreme court', 'niti aayog', 'noida', 'gurugram', 'rashtrapati', 'ఢిల్లీ', 'పార్లమెంట్', 'సుప్రీంకోర్టు'] },
    { code: 'bengaluru', city: 'Bengaluru', state: 'Karnataka', country: 'IN', lat: 12.9716, lng: 77.5946, cityTag: '#Bengaluru', stateTag: '#Karnataka', terms: ['bengaluru', 'bangalore', 'isro', 'karnataka', 'mysuru', 'బెంగళూరు', 'కర్ణాటక'] },
    { code: 'chennai', city: 'Chennai', state: 'Tamil Nadu', country: 'IN', lat: 13.0827, lng: 80.2707, cityTag: '#Chennai', stateTag: '#TamilNadu', terms: ['chennai', 'tamil nadu', 'coimbatore', 'madurai', 'చెన్నై', 'తమిళనాడు'] },
    { code: 'kolkata', city: 'Kolkata', state: 'West Bengal', country: 'IN', lat: 22.5726, lng: 88.3639, cityTag: '#Kolkata', stateTag: '#WestBengal', terms: ['kolkata', 'west bengal', 'park street', 'howrah', 'singur', 'jiaganj', 'కోల్‌కతా', 'పశ్చిమ బెంగాల్'] },
    { code: 'ahmedabad', city: 'Ahmedabad', state: 'Gujarat', country: 'IN', lat: 23.0225, lng: 72.5714, cityTag: '#Gujarat', stateTag: '#Gujarat', terms: ['ahmedabad', 'gujarat', 'surat', 'gandhinagar', 'vadodara', 'rajkot', 'గుజరాత్'] },
    { code: 'kochi', city: 'Kochi', state: 'Kerala', country: 'IN', lat: 9.9312, lng: 76.2673, cityTag: '#Kerala', stateTag: '#Kerala', terms: ['kochi', 'kerala', 'thiruvananthapuram', 'sabarimala', 'kozhikode', 'కొచ్చి', 'కేరళ', 'శబరిమల'] },
    { code: 'lucknow', city: 'Lucknow', state: 'Uttar Pradesh', country: 'IN', lat: 26.8467, lng: 80.9462, cityTag: '#UttarPradesh', stateTag: '#UttarPradesh', terms: ['lucknow', 'uttar pradesh', 'ayodhya', 'varanasi', 'vrindavan', 'kanpur', 'prayagraj', 'అయోధ్య'] },
    { code: 'jaipur', city: 'Jaipur', state: 'Rajasthan', country: 'IN', lat: 26.9124, lng: 75.7873, cityTag: '#Rajasthan', stateTag: '#Rajasthan', terms: ['jaipur', 'rajasthan', 'udaipur', 'jodhpur', 'రాజస్థాన్'] },
    { code: 'bhubaneswar', city: 'Bhubaneswar', state: 'Odisha', country: 'IN', lat: 20.2961, lng: 85.8245, cityTag: '#Odisha', stateTag: '#Odisha', terms: ['bhubaneswar', 'odisha', 'puri', 'cuttack', 'ఒడిశా'] },
    { code: 'patna', city: 'Patna', state: 'Bihar', country: 'IN', lat: 25.5941, lng: 85.1376, cityTag: '#Bihar', stateTag: '#Bihar', terms: ['patna', 'bihar', 'బీహార్'] },
    { code: 'chandigarh', city: 'Chandigarh', state: 'Punjab & Haryana', country: 'IN', lat: 30.7333, lng: 76.7794, cityTag: '#Chandigarh', stateTag: '#Punjab', terms: ['chandigarh', 'punjab', 'haryana', 'faridabad', 'ludhiana', 'పంజాబ్', 'హర్యానా'] },
    { code: 'chhattisgarh', city: 'Raipur', state: 'Chhattisgarh', country: 'IN', lat: 21.2514, lng: 81.6296, cityTag: '#Chhattisgarh', stateTag: '#Chhattisgarh', terms: ['chhattisgarh', 'raipur', 'ఛత్తీస్‌గఢ్'] },
    { code: 'meghalaya', city: 'Shillong', state: 'Meghalaya', country: 'IN', lat: 25.5788, lng: 91.8933, cityTag: '#Meghalaya', stateTag: '#NortheastIndia', terms: ['meghalaya', 'shillong', 'guwahati', 'assam', 'మేఘాలయ', 'అస్సాం'] }
  ];

  const CITY_TAGS = [
    [/\b(?:hyderabad|secunderabad|ghmc|hitec|cyberabad)\b|హైదరాబాద్|సికింద్రాబాద్/i, '#Hyderabad'],
    [/\b(?:sircilla|rajanna\s*sircilla|vemulawada)\b|సిరిసిల్ల/i, '#Sircilla'],
    [/\bwarangal\b|వరంగల్/i, '#Warangal'],
    [/\b(?:amaravati|crda)\b|అమరావతి/i, '#Amaravati'],
    [/\b(?:palnadu|narasaraopet)\b|పల్నాడు|నరసరావుపేట/i, '#Palnadu'],
    [/\bvijayawada\b|విజయవాడ/i, '#Vijayawada'],
    [/\b(?:visakhapatnam|vizag)\b|విశాఖ/i, '#Visakhapatnam'],
    [/\b(?:tirupati|tirumala|ttd)\b|తిరుపతి|తిరుమల/i, '#Tirupati'],
    [/\b(?:tirumala|ttd)\b|తిరుమల/i, '#Tirumala'],
    [/\bkarimnagar\b|కరీంనగర్/i, '#Karimnagar'],
    [/\bnizamabad\b|నిజామాబాద్/i, '#Nizamabad'],
    [/\bkhammam\b|ఖమ్మం/i, '#Khammam'],
    [/\bnalgonda\b|నల్గొండ/i, '#Nalgonda'],
    [/\bsiddipet\b|సిద్దిపేట/i, '#Siddipet'],
    [/\bsuryapet\b|సూర్యాపేట/i, '#Suryapet'],
    [/\bjagtial\b|జగిత్యాల/i, '#Jagtial'],
    [/\bguntur\b|గుంటూరు/i, '#Guntur'],
    [/\bkurnool\b|కర్నూలు/i, '#Kurnool'],
    [/\bnellore\b|నెల్లూరు/i, '#Nellore'],
    [/\brajahmundry\b|రాజమండ్రి/i, '#Rajahmundry'],
    [/\bkadapa\b|కడప/i, '#Kadapa'],
    [/\banantapur\b|అనంతపురం/i, '#Anantapur'],
    [/\bmumbai\b|ముంబై/i, '#Mumbai'],
    [/\b(?:new delhi|delhi|parliament)\b|ఢిల్లీ|పార్లమెంట్/i, '#NewDelhi'],
    [/\b(?:bengaluru|bangalore)\b|బెంగళూరు/i, '#Bengaluru'],
    [/\bchennai\b|చెన్నై/i, '#Chennai'],
    [/\bkolkata\b|కోల్‌కతా/i, '#Kolkata'],
    [/\b(?:ahmedabad|gujarat)\b|గుజరాత్/i, '#Gujarat'],
    [/\b(?:kochi|kerala|sabarimala)\b|కేరళ/i, '#Kerala']
  ];

  const TELUGU_TOPIC_TAGS = [
    [/\b(?:tgsrtc|tsrtc|apsrtc|rtc|mahalakshmi)\b|ఆర్టీసీ|మహాలక్ష్మి/i, '#TGSRTC'],
    [/\bmahalakshmi\b|మహాలక్ష్మి/i, '#MahalakshmiScheme'],
    [/\bmetro\b|మెట్రో/i, '#HyderabadMetro'],
    [/\b(?:job|recruitment|dsc|tgpsc|appsc|vacancies|notification)\b|ఉద్యోగాలు|నోటిఫికేషన్/i, '#TeluguJobs'],
    [/\brevanth\b|రేవంత్/i, '#RevanthReddy'],
    [/\b(?:chandrababu|lokesh)\b|చంద్రబాబు|లోకేష్/i, '#ChandrababuNaidu'],
    [/\b(?:farmer|rythu|paddy|irrigation)\b|రైతు|వరి|పంట/i, '#Farmers'],
    [/\b(?:rain|flood|monsoon|cyclone|imd)\b|వర్ష|తుఫాను|వరద/i, '#WeatherUpdate'],
    [/\b(?:tech|ai|startup|summit|aerospace|defence|mou|investment|crore)\b|టెక్|ఏఐ|డిఫెన్స్|సమ్మిట్|పెట్టుబడులు/i, '#TechAndGrowth'],
    [/\b(?:cricket|ipl|srh)\b|క్రికెట్/i, '#Cricket'],
    [/\b(?:health|hospital|virus|medical|doctor)\b|ఆరోగ్య|ఆసుపత్రి|వైరస్/i, '#HealthUpdate'],
    [/\b(?:exam|school|college|university|hall ticket)\b|విద్య|పరీక్ష|బడి/i, '#EducationNews'],
    [/\b(?:cinema|tollywood|film|movie)\b|సినిమా|టాలీవుడ్/i, '#Tollywood']
  ];

  function extractSocialHashtags(region = {}, fullText = '', channel = null) {
    const text = String(fullText || '');
    if (channel && Array.isArray(channel.baseHashtags) && channel.baseHashtags.length && !isTeluguChannel(channel)) {
      const base = [...channel.baseHashtags];
      for (const rule of channel.topicTags || []) {
        try {
          if (new RegExp(rule.pattern, 'i').test(text)) base.push(rule.tag);
        } catch (_) {}
      }
      return [...new Set(base)].slice(0, 8);
    }

    const tags = region.code === 'andhra-pradesh'
      ? ['#AndhraPradesh', '#APNews', '#TeluguNews']
      : ((region.code === 'telugu-states' || region.code === 'ts-ap') ? ['#Telangana', '#AndhraPradesh', '#TeluguNews'] : ['#Telangana', '#TelanganaNews', '#TeluguNews']);

    for (const [re, tag] of CITY_TAGS) {
      if (re.test(text)) tags.push(tag);
    }
    for (const [re, tag] of TELUGU_TOPIC_TAGS) {
      if (re.test(text)) tags.push(tag);
    }
    tags.push('#EnrootOne');
    return [...new Set(tags)].slice(0, 8);
  }

  function extractSearchKeywords(fullText = '', region = {}, channel = null, customKeywords = []) {
    const merged = [];
    const seen = new Set();
    const pushKw = (raw) => {
      const clean = String(raw || '').replace(/^#/, '').replace(/\s+/g, ' ').trim();
      if (!clean || /^Enroot\s*One$/i.test(clean)) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(clean);
    };
    for (const k of Array.isArray(customKeywords) ? customKeywords : []) pushKw(k);
    if (region.label) pushKw(region.label);
    const tags = extractSocialHashtags(region, fullText, channel);
    for (const t of tags) {
      pushKw(t.replace(/^#/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim());
    }
    return merged.slice(0, 8);
  }

  function pickBeatEngagement(fullText = '', { isSensitive = false, handle = '@enrootone.telugu.news', isTelugu = true } = {}) {
    const src = String(fullText || '');
    if (isSensitive) {
      return {
        commentQuestion: '',
        engagementLine: isTelugu
          ? `అప్రమత్తంగా ఉండండి — అధికారిక అప్‌డేట్స్ కోసం ${handle} ఫాలో అవ్వండి.`
          : `Stay safe — follow ${handle} for verified updates.`
      };
    }

    if (!isTelugu) {
      if (/\b(?:deadline|last date|how to apply|eligibility|subsidy|fee waiver|free registration|apply online|schedule)\b/i.test(src)) {
        return {
          commentQuestion: 'Tag someone eligible & did you apply yet? Comment below 👇',
          engagementLine: `📌 Save before the deadline & share with anyone eligible — any questions? Ask below 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:metro|rail|train|vande bharat|highway|expressway|airport|traffic|flight|indigo|air india)\b/i.test(src)) {
        return {
          commentQuestion: 'Will this upgrade actually cut commute time or is more capacity needed? 👇',
          engagementLine: `📌 Save & share with commuters — will this make travel smoother? Comment below 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:rbi|repo|inflation|gst|tax|budget|gdp|rupee|nifty|sensex|stock|market|bank|upi|emi|petrol|diesel)\b/i.test(src)) {
        return {
          commentQuestion: 'Good move for households & markets, or more relief needed? 👇',
          engagementLine: `📌 Save this update & share with someone tracking markets — your take below 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:isro|space|ai|artificial intelligence|tech|startup|semiconductor|5g|6g|cyber|ev|iphone|apple|google|meta)\b/i.test(src)) {
        return {
          commentQuestion: 'Game-changing milestone for India or still early days? Comment below 👇',
          engagementLine: `📌 Share with your tech circle — where does India stand next? Comment 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:job|jobs|hiring|layoff|upsc|ssc|neet|jee|exam|salary|recruitment|internship|campus)\b/i.test(src)) {
        return {
          commentQuestion: 'Tag someone preparing or hiring — does this move the needle? 👇',
          engagementLine: `📌 Save & share with job seekers & aspirants — drop your view below 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:supreme court|high court|parliament|lok sabha|rajya sabha|cabinet|bill|law|policy|election|pm modi|modi|centre)\b/i.test(src)) {
        return {
          commentQuestion: 'Do you back this decision or want a rethink? Share your view 👇',
          engagementLine: `📌 Save for reference & share — what is your verdict? Comment below 👇 | Follow ${handle}`
        };
      }
      if (/\b(?:cricket|ipl|bcci|virat|rohit|dhoni|bumrah|india vs|world cup|olympic|badminton|chess|gukesh|football)\b/i.test(src)) {
        return {
          commentQuestion: 'Agree with this call or big turning point ahead? Drop your take 👇',
          engagementLine: `📌 Share with sports fans — what is your prediction? Comment below 👇 | Follow ${handle}`
        };
      }
      return {
        commentQuestion: 'What is your take on this development? Comment below 👇',
        engagementLine: `📌 Save & share this update — what do you think? Comment below 👇 | Follow ${handle}`
      };
    }

    if (/\b(?:deadline|last date|eligibility|apply online|subsidy|fee|schedule|holidays)\b|గడువు|అర్హత|దరఖాస్తు|ఉచిత|సబ్సిడీ|షెడ్యూల్|సెలవు/i.test(src)) {
      return {
        commentQuestion: 'మీరు లేదా మీ కుటుంబంలో ఎవరైనా దీని కోసం దరఖాస్తు చేస్తున్నారా? 👇',
        engagementLine: `📌 చివరి తేదీ దాటకముందే ఇప్పుడే Save చేసుకొని మీ వాళ్లకు షేర్ చేయండి 👇 | ${handle}`
      };
    }
    if (/\b(?:metro|tgsrtc|tsrtc|apsrtc|rtc|traffic|brts|bus|train)\b|మెట్రో|ఆర్టీసీ|ట్రాఫిక్|బస్సు|రైలు/i.test(src)) {
      return {
        commentQuestion: 'మీ రూట్‌లో రోజూ ట్రాఫిక్ ఎక్కువగా ఉండే చోటు ఏది? 👇',
        engagementLine: `📌 ఈ రూట్ వెళ్లే ఫ్రెండ్స్‌కి షేర్ చేయండి | మీ రూట్‌లో ట్రాఫిక్ ఎక్కడ ఎక్కువ? 👇 | ${handle}`
      };
    }
    if (/\b(?:job|recruitment|dsc|tgpsc|appsc|exam|hall ticket|coaching|scholarship)\b|ఉద్యోగ|నోటిఫికేషన్|పరీక్ష|కోచింగ్|గ్రూప్/i.test(src)) {
      return {
        commentQuestion: 'మీరు ఏ పోటీ పరీక్షకు ప్రిపేర్ అవుతున్నారు? (Group-2 / SI / DSC) 👇',
        engagementLine: `📌 ఇప్పుడే సేవ్ చేసుకొని ప్రిపేర్ అవుతున్న ఫ్రెండ్‌ని ట్యాగ్ చేయండి | మీరు ఏ ఎగ్జామ్‌కు ప్రిపేర్ అవుతున్నారు? 👇`
      };
    }
    if (/\b(?:scheme|welfare|farmer|rythu|pension|subsidy|housing|mahalakshmi)\b|పథకం|రైతు|పెన్షన్|సబ్సిడీ|మహాలక్ష్మి|లబ్ధి/i.test(src)) {
      return {
        commentQuestion: 'ఈ పథకం మీ కుటుంబంలో ఇప్పటికే అందిందా? Yes / No కామెంట్ చేయండి 👇',
        engagementLine: `📌 అవసరమైన వారికి షేర్ & సేవ్ చేయండి | ఈ నిర్ణయం ఎంతవరకు ఉపయోగకరం? 👇 | ${handle}`
      };
    }
    if (/\b(?:rain|weather|cyclone|imd|hospital|health|medicine|stent|water)\b|వర్ష|తుఫాను|ఆసుపత్రి|వైద్య|ఆరోగ్య|మందులు/i.test(src)) {
      return {
        commentQuestion: 'మీ ఏరియాలో ప్రస్తుత పరిస్థితి ఎలా ఉందో కామెంట్ చేయండి 👇',
        engagementLine: `📌 తర్వాత కోసం సేవ్ & ఫ్యామిలీకి షేర్ చేయండి | దీనిపై మీ అభిప్రాయం? 👇 | ${handle}`
      };
    }
    if (/\b(?:cricket|ipl|srh|match|kohli|rohit|dhoni|win|medal|cinema)\b|క్రికెట్|మ్యాచ్|కోహ్లీ|రోహిత్|విజయం|సినిమా/i.test(src)) {
      return {
        commentQuestion: 'ఈ ప్రదర్శనకు 10కి ఎన్ని మార్కులు ఇస్తారు? 🔥👇',
        engagementLine: `🔥 మీ ఫ్రెండ్స్‌కి షేర్ చేయండి | 10కి ఎన్ని మార్కులు ఇస్తారు? 👇 | ${handle}`
      };
    }

    return {
      commentQuestion: 'దీనిపై మీ అభిప్రాయం ఏంటి? 1–10 మార్కులు ఇవ్వండి 👇',
      engagementLine: `📌 ఇప్పుడే సేవ్ చేసుకొని షేర్ చేయండి | దీనిపై మీ అభిప్రాయం కామెంట్ చేయండి 👇 | ${handle}`
    };
  }

  function classifyAudienceAndBeat(fullText = '', { isTelugu = true, isSensitive = false } = {}) {
    const src = String(fullText || '');
    if (isSensitive) {
      return {
        beat: 'Breaking & Civic Safety',
        audience: isTelugu ? 'స్థానిక ప్రజలు & ప్రయాణికులు' : 'Local Residents & Commuters',
        beatEn: 'Breaking & Civic Safety',
        audienceEn: 'Local Residents & Commuters'
      };
    }
    if (/\b(?:farmer|rythu|paddy|irrigation|crop|urea|fertilizer|agriculture)\b|రైతు|వరి|పంట|ఎరువు|సాగు/i.test(src)) {
      return {
        beat: 'Agriculture & Farmers',
        audience: isTelugu ? 'తెలుగు రాష్ట్రాల రైతులు' : 'Farmers & Rural Households',
        beatEn: 'Agriculture & Farmers',
        audienceEn: 'Farmers & Rural Households'
      };
    }
    if (/\b(?:job|recruitment|dsc|tgpsc|appsc|upsc|ssc|neet|jee|cuet|exam|hall ticket|vacancies|salary|placement|campus)\b|ఉద్యోగ|నిరుద్యోగ|నోటిఫికేషన్|పరీక్ష|హాల్ టికెట్|గ్రూప్/i.test(src)) {
      return {
        beat: 'Jobs, Exams & Careers',
        audience: isTelugu ? 'విద్యార్థులు & ఉద్యోగార్థులు' : 'Students & Job Seekers',
        beatEn: 'Jobs, Exams & Careers',
        audienceEn: 'Students & Job Seekers'
      };
    }
    if (/\b(?:rbi|sebi|repo|inflation|gst|tax|budget|gdp|rupee|nifty|sensex|ipo|demat|gold|etf|upi|bank|refund|lakh|crore)\b|రూ\.|కోట్లు|జీఎస్టీ|బ్యాంక్|యూపీఐ|పెట్టుబడులు/i.test(src)) {
      return {
        beat: 'Finance, Tax & Economy',
        audience: isTelugu ? 'వ్యాపారులు & సామాన్య ప్రజలు' : 'Investors, Taxpayers & Savers',
        beatEn: 'Finance, Tax & Economy',
        audienceEn: 'Investors, Taxpayers & Savers'
      };
    }
    if (/\b(?:metro|tgsrtc|tsrtc|apsrtc|rtc|traffic|bus|train|railway|vande bharat|highway|expressway|airport|flight|flyover)\b|మెట్రో|ఆర్టీసీ|ట్రాఫిక్|బస్సు|రైలు|ఫ్లైఓవర్/i.test(src)) {
      return {
        beat: 'Transit, Rail & Commute',
        audience: isTelugu ? 'రోజువారీ ప్రయాణికులు' : 'Daily Commuters & Travelers',
        beatEn: 'Transit, Rail & Commute',
        audienceEn: 'Daily Commuters & Travelers'
      };
    }
    if (/\b(?:temple|tirumala|ttd|darshan|vaikuntha|sabarimala|devotees|ayyappa|festival)\b|తిరుమల|టీటీడీ|దర్శనం|ఆలయం|భక్తు|పండుగ|వైకుంఠ/i.test(src)) {
      return {
        beat: 'Devotional & Heritage',
        audience: isTelugu ? 'భక్తులు & కుటుంబాలు' : 'Pilgrims, Devotees & Families',
        beatEn: 'Devotional & Heritage',
        audienceEn: 'Pilgrims, Devotees & Families'
      };
    }
    if (/\b(?:hospital|health|doctor|medical|kidney|transplant|cpr|dengue|virus|water supply)\b|ఆసుపత్రి|వైద్య|డాక్టర్|ఆరోగ్య|కిడ్నీ|మంచినీ|నల్లా/i.test(src)) {
      return {
        beat: 'Health & Civic Utilities',
        audience: isTelugu ? 'ప్రజలు & కుటుంబాలు' : 'Citizens & Families',
        beatEn: 'Health & Civic Utilities',
        audienceEn: 'Citizens & Families'
      };
    }
    if (/\b(?:isro|gaganyaan|ai|artificial intelligence|tech|quantum|startup|semiconductor|ev|pixel|iphone|cyber)\b|ఏఐ|టెక్|క్వాంటం|సైబర్/i.test(src)) {
      return {
        beat: 'Tech, Space & Innovation',
        audience: isTelugu ? 'టెక్ యువత & విద్యార్థులు' : 'Tech Professionals & Students',
        beatEn: 'Tech, Space & Innovation',
        audienceEn: 'Tech Professionals & Students'
      };
    }
    if (/\b(?:cricket|ipl|srh|bcci|olympic|khelo india|match|kohli|rohit|medal)\b|క్రికెట్|మ్యాచ్|ఒలింపిక్|పతకం/i.test(src)) {
      return {
        beat: 'Sports & Athletics',
        audience: isTelugu ? 'క్రీడాభిమానులు' : 'Cricket & Sports Fans',
        beatEn: 'Sports & Athletics',
        audienceEn: 'Cricket & Sports Fans'
      };
    }
    if (/\b(?:cinema|tollywood|movie|trailer|actor|singer|arijit|balayya|vijay|chiranjeevi|keerthy)\b|సినిమా|టాలీవుడ్|ట్రైలర్|హీరో|సింగర్/i.test(src)) {
      return {
        beat: 'Entertainment & Viral',
        audience: isTelugu ? 'సినిమా & వైరల్ ప్రేక్షకులు' : 'Entertainment & Viral Viewers',
        beatEn: 'Entertainment & Viral',
        audienceEn: 'Entertainment & Viral Viewers'
      };
    }
    return {
      beat: 'Regional & Public Policy',
      audience: isTelugu ? 'తెలుగు ప్రజలు' : 'Indian News Readers',
      beatEn: 'Public Policy & Current Affairs',
      audienceEn: 'General News Audience'
    };
  }

  function detectLocationAndSignals({ story = {}, cardData = {}, region = null, channel = null, envLocationIds = null, isSensitive = false } = {}) {
    const resolvedRegion = region || detectRegion(story, channel);
    const bodyText = Array.isArray(cardData.slides) ? cardData.slides.map(s => s.body || '').join(' ') : '';
    const sheetLocRaw = String(story.sheetLocation || '').trim();
    const sheetLocLower = sheetLocRaw.toLowerCase();
    const leadText = `${cardData.headline || story.title || ''} ${String(story.snippet || '').slice(0, 260)}`.toLowerCase();
    const fullText = `${sheetLocLower} ${leadText} ${String(cardData.summary || '').toLowerCase()} ${bodyText.toLowerCase()} ${String(story.regionHint || '').toLowerCase()}`;
    const isTelugu = /[\u0C00-\u0C7F]/.test(`${cardData.headline || story.title || ''} ${cardData.summary || ''} ${bodyText}`) || isTeluguChannel(channel);

    // Explicit Sheet location takes top priority; never let unrelated out-of-state body mentions
    // override an explicit Sheet city/town whose state comes from the Telugu/India region resolver.
    const isGenericRegionSheetLoc = /^(?:telangana|andhra pradesh|ap|ts|india)$/i.test(sheetLocLower);
    let matchedPlace = sheetLocLower
      ? (GEO_PLACES.find(p =>
        p.city.toLowerCase() === sheetLocLower
        || p.state.toLowerCase() === sheetLocLower
        || p.code === sheetLocLower
        || (p.terms || []).some(t => hasTopicTerm(sheetLocLower, t))
      ) || null)
      : null;

    if (!matchedPlace) {
      if (!sheetLocLower || isGenericRegionSheetLoc) {
        matchedPlace = GEO_PLACES.find(p => (p.terms || []).some(t => hasTopicTerm(leadText, t)))
          || GEO_PLACES.find(p => (p.terms || []).some(t => hasTopicTerm(fullText, t)))
          || null;
      } else {
        const isApExplicit = resolvedRegion.code === 'andhra-pradesh' || hasTopicTerm(sheetLocLower, 'andhra') || hasTopicTerm(sheetLocLower, 'ap');
        const isTsExplicit = resolvedRegion.code === 'telangana' || resolvedRegion.code === 'telugu-states' || resolvedRegion.code === 'ts-ap' || hasTopicTerm(sheetLocLower, 'telangana') || hasTopicTerm(sheetLocLower, 'ts');
        const allowedState = isApExplicit ? 'Andhra Pradesh' : (isTsExplicit || isTeluguChannel(channel) ? 'Telangana' : '');
        const scopedPlaces = allowedState ? GEO_PLACES.filter(p => p.state === allowedState) : GEO_PLACES;
        matchedPlace = scopedPlaces.find(p => (p.terms || []).some(t => hasTopicTerm(leadText, t))) || null;
      }
    }

    if (!matchedPlace) {
      if (resolvedRegion.code === 'andhra-pradesh') {
        matchedPlace = GEO_PLACES.find(p => p.code === 'amaravati');
      } else if (resolvedRegion.code === 'telangana' || resolvedRegion.code === 'telugu-states' || resolvedRegion.code === 'ts-ap' || isTeluguChannel(channel)) {
        matchedPlace = GEO_PLACES.find(p => p.code === 'hyderabad');
      } else {
        matchedPlace = GEO_PLACES.find(p => p.code === 'delhi-ncr');
      }
    }

    const hasGeoMention = Boolean(sheetLocLower) || GEO_PLACES.some(p => (p.terms || []).some(t => hasTopicTerm(fullText, t)));
    const isNationalFallback = !hasGeoMention && !isTeluguChannel(channel);
    const customCity = sheetLocRaw && !isGenericRegionSheetLoc && sheetLocRaw.length <= 28
      ? sheetLocRaw
      : '';
    const city = isNationalFallback ? '' : (customCity || matchedPlace.city);
    const state = isNationalFallback ? 'India' : matchedPlace.state;
    const country = channel?.defaultCountry || 'IN';
    const rawLocationParts = (city && state && state !== 'India' && city.toLowerCase() !== state.toLowerCase()
      ? `${city}, ${state}`
      : (city || state || 'India'))
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const dedupedLocationParts = [];
    for (const part of rawLocationParts) {
      if (!dedupedLocationParts.length || dedupedLocationParts[dedupedLocationParts.length - 1].toLowerCase() !== part.toLowerCase()) {
        dedupedLocationParts.push(part);
      }
    }
    const locationDisplay = dedupedLocationParts.join(', ') || 'India';

    const geoCode = isNationalFallback ? 'india' : matchedPlace.code;
    const cfgLocMap = channel?.locationPageIds || {};
    const envLocMap = envLocationIds && typeof envLocationIds === 'object' ? envLocationIds : {};
    const locationPageId = String(
      envLocMap[geoCode]
      || cfgLocMap[geoCode]
      || envLocMap[resolvedRegion.code]
      || cfgLocMap[resolvedRegion.code]
      || channel?.defaultLocationPageId
      || ''
    ).trim();

    const beatInfo = classifyAudienceAndBeat(`${cardData.headline || story.title || ''} ${cardData.summary || ''} ${bodyText} ${story.snippet || ''}`, {
      isTelugu,
      isSensitive
    });
    if (story.beat) {
      beatInfo.beatEn = String(story.beat).trim();
    }

    const cleanCustomTag = customCity && !GEO_PLACES.some(p => p.city.toLowerCase() === customCity.toLowerCase())
      ? `#${customCity.replace(/[^A-Za-z0-9\u0C00-\u0C7F]+/g, '')}`
      : '';

    return {
      geoCode,
      city: city || (state === 'India' ? 'New Delhi' : state),
      state,
      country,
      locationDisplay,
      latitude: matchedPlace.lat,
      longitude: matchedPlace.lng,
      cityTag: isNationalFallback ? '#India' : (cleanCustomTag || matchedPlace.cityTag),
      stateTag: isNationalFallback ? '#IndiaNews' : matchedPlace.stateTag,
      locationPageId,
      language: String(channel?.defaultLanguage || (isTelugu ? 'te' : 'en')).trim(),
      audioLanguage: String(channel?.defaultAudioLanguage || (isTelugu ? 'te' : 'en-IN')).trim(),
      isTelugu,
      ...beatInfo
    };
  }

  function sanitizeStrictFactualCopy(text = '') {
    return String(text || '')
      .replace(/[🔥😱🎉🥳👇🤯🤣😂💥👏😍🤩🚨]/gu, '')
      .replace(/!{2,}/g, '.')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function formatMobileFoldCopy(text = '') {
    const clean = String(text || '').trim();
    if (!clean || clean.includes('\n')) return clean;
    const m = clean.match(/^([^\n]{32,120}?[.!?])\s+(.{24,})$/);
    return m ? `${m[1].trim()}\n\n${m[2].trim()}` : clean;
  }

  function buildSocialCaption({ story = {}, cardData = {}, region = {}, locationSignals = null, channel = null, aiLead = '', isSensitive = false } = {}) {
    const bodyText = (cardData.slides || []).map(s => s.body || '').join(' ');
    const fullText = `${cardData.headline || ''} ${cardData.summary || ''} ${bodyText} ${story.snippet || ''}`;
    const sig = locationSignals || detectLocationAndSignals({ story, cardData, region, channel, isSensitive });
    const autoTags = extractSocialHashtags(region, fullText, channel);
    const customTags = Array.isArray(story.customHashtags) ? story.customHashtags.filter(t => /^#/.test(t)) : [];
    const brandTag = customTags.find(t => /^#enroot(?:one|india)$/i.test(t)) || '#EnrootOne';
    const candidateTags = customTags.length
      ? [...new Set([...customTags, sig.cityTag].filter(Boolean))]
      : [...new Set([sig.cityTag, ...autoTags].filter(Boolean))];
    const nonBrandTags = candidateTags.filter(t => t.toLowerCase() !== brandTag.toLowerCase()).slice(0, 5);
    const tags = [...nonBrandTags, brandTag];
    const keywords = extractSearchKeywords(fullText, region, channel, story.customKeywords);
    const handle = channel?.brandHandle || `@${channel?.postingBrand || channel?.brandName || 'enrootone.telugu.news'}`;
    const publisher = story.publisher || cardData.source || channel?.brandName || 'EnrootOne';
    const creditPart = cardData.imageCredit ? ` | ${cardData.imageCredit}` : '';
    const isTelugu = sig.isTelugu;
    const locationLine = `📍 ${sig.locationDisplay}, India | ${sig.beatEn}`;

    let curatedDesc = String(story.customCaption || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/#[A-Za-z0-9_\u0C00-\u0C7F]+/g, '')
      .replace(/\s+\n/g, '\n')
      .trim();
    if (isSensitive && curatedDesc) curatedDesc = sanitizeStrictFactualCopy(curatedDesc);
    const minCustomCapLen = story.videoUrl ? 12 : 40;
    if (curatedDesc && curatedDesc.length >= minCustomCapLen) {
      const hasEmbeddedKeywords = /(?:^|\n)Keywords:/im.test(curatedDesc);
      const foldedDesc = formatMobileFoldCopy(curatedDesc);
      const curatedLines = [foldedDesc, '', locationLine, `Credits: Source ${publisher}${creditPart}`];
      if (!hasEmbeddedKeywords && keywords.length) curatedLines.push(`Keywords: ${keywords.join(', ')}`);
      if (tags.length) curatedLines.push(tags.join(' '));
      return curatedLines.join('\n').trim();
    }

    const hookPrefix = isSensitive
      ? '📌'
      : (/\b(?:alert|warning|heavy rain|cyclone)\b|హెచ్చరిక|అలర్ట్|తుఫాను/i.test(fullText)
        ? '🚨'
        : (/\b(?:crore|percent|%|jobs|budget|investment|metric)\b|కోట్లు|ఉద్యోగాలు|పెట్టుబడులు/i.test(fullText) ? '📊' : '🔥'));
    const hookLine = `${hookPrefix} ${cardData.headline || story.title || ''}`.trim();

    const mainNarrative = String(aiLead || '').trim() || String(cardData.summary || '').trim();
    const { engagementLine } = pickBeatEngagement(fullText, { isSensitive, handle, isTelugu });

    const lines = [hookLine];
    if (mainNarrative) lines.push('', mainNarrative);
    if (engagementLine) lines.push('', engagementLine);
    lines.push('', locationLine);
    lines.push(`Credits: Source ${publisher}${creditPart}`);
    if (keywords.length) lines.push(`Keywords: ${keywords.join(', ')}`);
    if (tags.length) lines.push(tags.join(' '));
    return lines.join('\n').trim();
  }

  function buildPlatformCaptions({ story = {}, cardData = {}, region = {}, locationSignals = null, channel = null, aiLead = '', isSensitive = false } = {}) {
    const resolvedRegion = region || detectRegion(story, channel);
    const sig = locationSignals || detectLocationAndSignals({ story, cardData, region: resolvedRegion, channel, isSensitive });
    const bodyText = (cardData.slides || []).map(s => s.body || '').join(' ');
    const fullText = `${cardData.headline || ''} ${cardData.summary || ''} ${bodyText} ${story.snippet || ''}`;
    const igCaption = buildSocialCaption({ story, cardData, region: resolvedRegion, locationSignals: sig, channel, aiLead, isSensitive });

    const publisher = story.publisher || cardData.source || channel?.brandName || 'EnrootOne';
    const creditPart = cardData.imageCredit ? ` | ${cardData.imageCredit}` : '';
    const customTags = Array.isArray(story.customHashtags) ? story.customHashtags.filter(t => /^#/.test(t)) : [];
    const autoTags = extractSocialHashtags(resolvedRegion, fullText, channel);
    const fbTags = [...new Set([
      sig.cityTag,
      sig.stateTag,
      ...(customTags.length ? customTags : autoTags),
      '#EnrootOne'
    ].filter(Boolean))].slice(0, 3);

    let curatedDesc = String(story.customCaption || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/#[A-Za-z0-9_\u0C00-\u0C7F]+/g, '')
      .replace(/\s+\n/g, '\n')
      .trim();
    if (isSensitive && curatedDesc) curatedDesc = sanitizeStrictFactualCopy(curatedDesc);
    const minCustomCapLen = story.videoUrl ? 12 : 40;
    const headlineText = String(cardData.headline || story.title || '').trim();
    const mainNarrative = String(aiLead || '').trim() || String(cardData.summary || '').trim();
    const { engagementLine } = pickBeatEngagement(fullText, {
      isSensitive,
      handle: channel?.brandName || (sig.isTelugu ? 'EnrootOne Telugu' : 'EnrootOne India'),
      isTelugu: sig.isTelugu
    });

    const fbBodyLines = (curatedDesc && curatedDesc.length >= minCustomCapLen)
      ? [formatMobileFoldCopy(curatedDesc)]
      : [
        headlineText,
        ...(mainNarrative ? ['', mainNarrative] : []),
        ...(engagementLine ? ['', engagementLine] : [])
      ];
    const facebook = [
      ...fbBodyLines,
      '',
      `📍 ${sig.locationDisplay}, India · ${sig.beatEn}`,
      `Credits: Source ${publisher}${creditPart}`,
      fbTags.join(' ')
    ].filter(Boolean).join('\n').trim();

    // YouTube Shorts & FB Reel SEO: prefer explicit Sheet seoTitle/ytTitle when supplied
    const explicitYtTitle = String(story.seoTitle || story.ytTitle || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    const fbReelTitle = explicitYtTitle
      ? explicitYtTitle.replace(/\s*#shorts\b/gi, '').trim().slice(0, 240)
      : headlineText;
    const cleanHead = (explicitYtTitle || headlineText).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    const ytBase = (!explicitYtTitle && sig.city && !cleanHead.toLowerCase().includes(sig.city.toLowerCase()) && cleanHead.length + sig.city.length + 12 <= 100)
      ? `${sig.city}: ${cleanHead}`
      : cleanHead;
    const ytSuffix = ' #Shorts';
    const youtubeTitle = (ytBase + ytSuffix).length <= 100
      ? (/#shorts\b/i.test(ytBase) ? ytBase : `${ytBase}${ytSuffix}`)
      : `${ytBase.slice(0, 100 - ytSuffix.length - 1).trimEnd()}…${ytSuffix}`;

    const ytBodyText = (curatedDesc && curatedDesc.length >= minCustomCapLen)
      ? curatedDesc
      : `${headlineText}${mainNarrative ? `\n\n${mainNarrative}` : ''}`;
    const ytSubCta = isSensitive
      ? ''
      : (sig.isTelugu
        ? '🔔 ప్రతిరోజూ 60 సెకన్లలో స్వచ్ఛమైన తెలుగు వార్తల కోసం Subscribe చేసుకోండి.'
        : '🔔 Subscribe for crisp 60-second verified India news updates.');
    const ytHashLine = [...new Set([sig.cityTag, sig.stateTag, sig.isTelugu ? '#TeluguNews' : '#IndiaNews', '#Shorts', '#EnrootOne'].filter(Boolean))].join(' ');
    const youtubeDescription = [
      ytBodyText,
      ...(ytSubCta ? ['', ytSubCta] : []),
      '',
      `📍 Location: ${sig.locationDisplay}, India`,
      `Category: ${sig.beatEn} | Audience: ${sig.audienceEn}`,
      `Source: ${publisher}${creditPart}`,
      ytHashLine
    ].join('\n').slice(0, 4800).trim();

    const youtubeTags = [...new Set([
      ...(Array.isArray(story.customKeywords) ? story.customKeywords : []),
      sig.city,
      sig.state,
      'India',
      'India News',
      sig.isTelugu ? 'Telugu News' : 'Breaking News',
      sig.beatEn,
      ...[...customTags, ...autoTags].map(t => t.replace(/^#+/, '').trim()),
      'Shorts'
    ].filter(Boolean))].slice(0, 15);

    return {
      instagram: igCaption,
      facebook,
      facebookReelTitle: fbReelTitle,
      youtubeTitle,
      youtubeDescription,
      youtubeTags,
      locationSignals: sig
    };
  }

  window.ENROOTONE_EDITORIAL = {
    cleanHeadline,
    fitCleanHeadline,
    fitCompleteSentences,
    assessCoverInfo,
    detectRegion,
    detectLocationAndSignals,
    classifyAudienceAndBeat,
    formatIstDate,
    pickPreset,
    explainPresetMatch,
    TEXT_FIRST_PRESET_IDS,
    hasTopicTerm,
    extractSocialHashtags,
    extractSearchKeywords,
    pickBeatEngagement,
    buildSocialCaption,
    buildPlatformCaptions,
    buildCardDataForStory
  };
})();

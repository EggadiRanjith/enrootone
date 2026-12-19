(() => {
  const EN_STOP_WORDS = new Set([
    'a', 'an', 'the', 'in', 'on', 'at', 'to', 'for', 'of', 'as', 'by', 'with',
    'from', 'into', 'over', 'after', 'amid', 'under', 'is', 'are', 'was', 'were',
    'be', 'been', 'will', 'would', 'and', 'or', 'but', 'that', 'this', 'his', 'her',
    'their', 'its', 'says', 'said'
  ]);

  const TE_PARTICLES = new Set([
    'మరియు', 'కోసం', 'లో', 'లోపల', 'కు', 'కి', 'ని', 'ను', 'పై', 'పైన', 'తో',
    'కూడా', 'నుండి', 'నుంచి', 'ద్వారా', 'గురించి', 'అని', 'అంటూ', 'చేశారు', 'చేసింది'
  ]);

  function stripTokenEdgePunct(token) {
    return String(token || '').replace(/^["'“‘(\[]+|["'”’),.!?:;—–\-]+$/g, '').trim();
  }

  function isStopToken(token) {
    const clean = stripTokenEdgePunct(token).toLowerCase();
    return !clean || EN_STOP_WORDS.has(clean) || TE_PARTICLES.has(clean);
  }

  function mapCharSpanToTokenRange(tokens, startChar, endChar, originalText, maxTokens = 4) {
    let cursor = 0;
    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < tokens.length; i++) {
      const idx = originalText.indexOf(tokens[i], cursor);
      const tokStart = idx >= 0 ? idx : cursor;
      const tokEnd = tokStart + tokens[i].length;
      cursor = tokEnd;
      if (tokEnd > startChar && tokStart < endChar) {
        if (firstIdx === -1) firstIdx = i;
        lastIdx = i;
      }
    }
    if (firstIdx === -1) return null;
    while (firstIdx < lastIdx && isStopToken(tokens[firstIdx])) firstIdx++;
    while (lastIdx > firstIdx && isStopToken(tokens[lastIdx])) lastIdx--;
    if (lastIdx - firstIdx + 1 > maxTokens) {
      lastIdx = firstIdx + maxTokens - 1;
      while (lastIdx > firstIdx && isStopToken(tokens[lastIdx])) lastIdx--;
    }
    return { startIdx: firstIdx, endIdx: lastIdx };
  }

  /**
   * Deterministically picks a restrained 2-4 word impact phrase inside a headline
   * for subtle EnrootOne Red (#b91c1c) typographic emphasis.
   */
  function pickHighlightRange(headline = '', maxTokens = 4) {
    const text = String(headline || '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const tokens = text.split(/\s+/).filter(Boolean);
    if (tokens.length < 3) return null;

    const patternPriorities = [
      /(?:₹|Rs\.?|రూ\.?)\s?[\d,.]+\s*(?:Cr|Crore|Lakh|Billion|Million|కోట్ల?|లక్షల?|వేల?కే?)?(?:\s+[A-Za-z\u0C00-\u0C7F]+)?/i,
      /\b\d+(?:st|nd|rd|th)?\s+(?:ODI|T20|Test)?\s*(?:century|wickets?|runs?|medals?|phase|corridor|anniversary|jobs?|crore|posts?)\b/i,
      /\d+(?:\.\d+)?\s*(?:%|శాతం)\s*(?:తగ్గింపుతో?|పెరుగుదల|discount|hike|relief|quota|steady|cut)?(?:\s+\S+)?/i,
      /\d+\s+(?:రోజులు|వేల|వందల|కోట్ల|కొత్త)\s+\S+(?:\s+\S+)?/,
      /['"“‘]([^'"”’]{5,28})['"”’]/,
      /\b(?:becomes law|smashes century|officially \w+|green signal|major relief|cuts? repo rate|holds \w+ steady|critically injured|sets? new record|hits? record high|wins? gold|gets? final nod|orders? probe)\b/i,
      /(?:గ్రీన్ సిగ్నల్|భారీ ఊరట|భారీ తగ్గింపు|భారీ శుభవార్త|కీలక నిర్ణయం|కీలక ఆదేశాలు|కొత్త చరిత్ర|మరో రికార్డు|హై అలర్ట్|మనసులు గెలుచు|ప్రాణాలు కాపాడిన|రియల్ హీరో|ఉచిత కోచింగ్)/
    ];

    for (const re of patternPriorities) {
      const m = text.match(re);
      if (!m || m.index === undefined) continue;
      const candidateText = (m[1] && re.source.startsWith('[\'"')) ? m[1] : m[0];
      const startChar = text.indexOf(candidateText, m.index);
      const endChar = startChar + candidateText.length;
      const range = mapCharSpanToTokenRange(tokens, startChar, endChar, text, maxTokens);
      if (range) {
        if (range.startIdx === range.endIdx && range.startIdx > 0 && /\d/.test(tokens[range.startIdx])) {
          let back = range.startIdx - 1;
          if (back > 0 && isStopToken(tokens[back])) back--;
          if (!isStopToken(tokens[back])) range.startIdx = back;
        }
        const spanStr = tokens.slice(range.startIdx, range.endIdx + 1).join(' ');
        if (spanStr.length >= 4 && spanStr.length <= 32) {
          return range;
        }
      }
    }

    const n = tokens.length;
    const minSpan = n >= 6 ? 2 : (n >= 4 ? 2 : 1);
    const maxSpan = Math.min(maxTokens, n >= 6 ? 3 : 2);
    let best = null;

    for (let i = 0; i < n; i++) {
      if (isStopToken(tokens[i])) continue;
      for (let len = minSpan; len <= maxSpan && i + len <= n; len++) {
        const j = i + len - 1;
        if (isStopToken(tokens[j])) continue;
        const slice = tokens.slice(i, j + 1);
        const joined = slice.join(' ');
        if (joined.length > 28 || joined.length < 6) continue;
        const centerDist = Math.abs(((i + j) / 2) - (n - 1) * 0.45);
        let score = 20 - centerDist * 3;
        if (i === 0 && n >= 6) score -= 5;
        if (len === 2 || len === 3) score += 4;
        if (/\d/.test(joined)) score += 6;
        if (/[A-Z]{2,}/.test(joined)) score += 4;
        if (slice.every(t => !isStopToken(t))) score += 3;
        if (!best || score > best.score) {
          best = { startIdx: i, endIdx: j, score };
        }
      }
    }
    return best ? { startIdx: best.startIdx, endIdx: best.endIdx } : null;
  }

  function tokenizeHeadlineRuns(headline = '', highlightRange = undefined) {
    const tokens = String(headline || '').replace(/\s+/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const range = highlightRange === undefined ? pickHighlightRange(headline) : highlightRange;
    return tokens.map((word, idx) => ({
      text: word,
      highlighted: Boolean(range && idx >= range.startIdx && idx <= range.endIdx)
    }));
  }

  const CATEGORIES = ['BREAKING', 'BIG STORY', 'ALERT', 'POLICY', 'TRENDING', 'EXCLUSIVE', 'SPOTLIGHT'];

  const CATEGORY_PALETTES = {
    BREAKING: [
      {
        id: 'breaking-white',
        category: 'BREAKING',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#111111',
        mastheadColor: '#111111',
        accent: '#c62828',
        muted: '#444444',
        border: '#e5e7eb',
        dark: false
      },
      {
        id: 'breaking-ivory',
        category: 'BREAKING',
        bg: '#faf6ee',
        surface: '#ffffff',
        ink: '#111111',
        mastheadColor: '#111111',
        accent: '#b91c1c',
        muted: '#4a423c',
        border: '#ddd3c2',
        dark: false
      }
    ],
    'BIG STORY': [
      {
        id: 'bigstory-white',
        category: 'BIG STORY',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#111827',
        mastheadColor: '#111827',
        accent: '#b91c1c',
        muted: '#4b5563',
        border: '#e5e7eb',
        dark: false
      },
      {
        id: 'bigstory-warm',
        category: 'BIG STORY',
        bg: '#fbf8f3',
        surface: '#ffffff',
        ink: '#111827',
        mastheadColor: '#111827',
        accent: '#991b1b',
        muted: '#4b5563',
        border: '#e5dccb',
        dark: false
      }
    ],
    ALERT: [
      {
        id: 'alert-white',
        category: 'ALERT',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#18181b',
        mastheadColor: '#18181b',
        accent: '#c2410c',
        muted: '#52525b',
        border: '#fed7aa',
        dark: false
      },
      {
        id: 'alert-cream',
        category: 'ALERT',
        bg: '#fffaf2',
        surface: '#ffffff',
        ink: '#1c1917',
        mastheadColor: '#1c1917',
        accent: '#b45309',
        muted: '#57534e',
        border: '#fde68a',
        dark: false
      }
    ],
    POLICY: [
      {
        id: 'policy-white',
        category: 'POLICY',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#0f172a',
        mastheadColor: '#0f172a',
        accent: '#1e3a8a',
        muted: '#475569',
        border: '#cbd5e1',
        dark: false
      },
      {
        id: 'policy-slate',
        category: 'POLICY',
        bg: '#f4f6fa',
        surface: '#ffffff',
        ink: '#0f172a',
        mastheadColor: '#0f172a',
        accent: '#1e40af',
        muted: '#475569',
        border: '#dbe3f0',
        dark: false
      }
    ],
    TRENDING: [
      {
        id: 'trending-white',
        category: 'TRENDING',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#0c1424',
        mastheadColor: '#0c1424',
        accent: '#1d4ed8',
        muted: '#475569',
        border: '#dbeafe',
        dark: false
      },
      {
        id: 'trending-ice',
        category: 'TRENDING',
        bg: '#f3f7fe',
        surface: '#ffffff',
        ink: '#0b1528',
        mastheadColor: '#0b1528',
        accent: '#1d4ed8',
        muted: '#475569',
        border: '#dbeafe',
        dark: false
      }
    ],
    EXCLUSIVE: [
      {
        id: 'exclusive-white',
        category: 'EXCLUSIVE',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#0d1f18',
        mastheadColor: '#0d1f18',
        accent: '#14532d',
        muted: '#445d53',
        border: '#d4e2dc',
        dark: false
      },
      {
        id: 'exclusive-ivory',
        category: 'EXCLUSIVE',
        bg: '#f7f4eb',
        surface: '#ffffff',
        ink: '#0a241b',
        mastheadColor: '#0a241b',
        accent: '#855f11',
        muted: '#445d53',
        border: '#ded5c3',
        dark: false
      }
    ],
    SPOTLIGHT: [
      {
        id: 'spotlight-white',
        category: 'SPOTLIGHT',
        bg: '#ffffff',
        surface: '#ffffff',
        ink: '#1a1612',
        mastheadColor: '#1a1612',
        accent: '#855f11',
        muted: '#57534e',
        border: '#e7dfd0',
        dark: false
      },
      {
        id: 'spotlight-ivory',
        category: 'SPOTLIGHT',
        bg: '#faf6ee',
        surface: '#ffffff',
        ink: '#1c1917',
        mastheadColor: '#1c1917',
        accent: '#92400e',
        muted: '#57534e',
        border: '#e5dac5',
        dark: false
      }
    ]
  };

  function hashDeterministic(text = '') {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hexToRgbTuple(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return { r: 10, g: 17, b: 31 };
    const n = parseInt(clean, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgbTuple(hex);
    const ch = v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  }

  function contrastRatio(hexA, hexB) {
    const l1 = relativeLuminance(hexA);
    const l2 = relativeLuminance(hexB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function normalizeExplicitCategory(raw) {
    const upper = String(raw || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (upper === 'BREAKING' || upper === 'BREAKINGNEWS') return 'BREAKING';
    if (upper === 'BIGSTORY' || upper === 'TOPSTORY' || upper === 'NATIONAL' || upper === 'LEADSTORY') return 'BIG STORY';
    if (upper === 'ALERT' || upper === 'WARNING' || upper === 'ADVISORY' || upper === 'WEATHERALERT') return 'ALERT';
    if (upper === 'POLICY' || upper === 'EXPLAINED' || upper === 'EXPLAINER' || upper === 'GOVT' || upper === 'ECONOMY') return 'POLICY';
    if (upper === 'TRENDING' || upper === 'TRENDINGNEWS' || upper === 'VIRAL') return 'TRENDING';
    if (upper === 'EXCLUSIVE' || upper === 'EXCLUSIVES' || upper === 'SPECIALREPORT') return 'EXCLUSIVE';
    if (upper === 'SPOTLIGHT' || upper === 'FEATURE' || upper === 'INSPIRING' || upper === 'HERITAGE') return 'SPOTLIGHT';
    return '';
  }

  /**
   * Classifies a story across 7 editorial mastheads (BREAKING, BIG STORY, ALERT, POLICY, TRENDING, EXCLUSIVE, SPOTLIGHT)
   * matched strictly to actual story content, with deterministic tie-breaking so consecutive stories vary cleanly.
   */
  function classifyEditorialCategory(input = {}) {
    const explicit = normalizeExplicitCategory(input.category)
      || normalizeExplicitCategory(input.editorialCategory)
      || normalizeExplicitCategory(input.kicker);
    if (explicit) return explicit;

    if (Array.isArray(input.tags)) {
      for (const tag of input.tags) {
        const tagCat = normalizeExplicitCategory(String(tag || '').replace(/^#/, ''));
        if (tagCat) return tagCat;
      }
    }

    const head = String(input.headline || input.title || '').trim();
    const sum = String(input.summary || '').trim();
    const body = String(input.body || '').trim();
    const headLower = head.toLowerCase();
    const leadLower = `${head} ${sum}`.toLowerCase();
    const bodyOnlyLower = body.slice(0, 600).toLowerCase();

    const passiveExplainerRe = /\b(?:explainer|explained|how to|tips|guide|analysis|opinion|history of|routine|hearing adjourned|seeks report|status report|seeks reply)\b|విశ్లేషణ|ఎలా\s+చేయాలి|సూచనలు|వాయిదా/i;
    const isPassiveExplainer = passiveExplainerRe.test(headLower);

    const scores = {
      BREAKING: 0,
      'BIG STORY': 0,
      ALERT: 0,
      POLICY: 0,
      TRENDING: 0,
      EXCLUSIVE: 0,
      SPOTLIGHT: 0
    };

    // 1. BREAKING: urgent emergencies, fatal incidents, acute disasters, strikes, actionable court stays/verdicts
    if (!isPassiveExplainer) {
      if (/\b(?:breaking|just in|red alert|flash flood|earthquake|derail|plane crash|building collapse|stampede|curfew|blast|explosion|massive fire|tragic death)\b|బ్రేకింగ్|రెడ్ అలర్ట్|భూకంప|కూలిన|పేలుడు|భారీ అగ్ని|విషాద/i.test(headLower)) {
        scores.BREAKING += 6;
      }
      if (/\b(?:killed|dead|dies|died|injured|fatal|accident|crash|collision|drowned|cyclone|evacuate|arrested|raids?|suspended|dismissed|seized)\b|మృతి|మరణం|గాయాలు|ప్రమాదం|తుఫాను|వరద|అరెస్ట్|దాడులు|సస్పెండ్|సీజ్/i.test(headLower)) {
        scores.BREAKING += 4;
      }
      if (/\b(?:supreme court|high court)\b[\s\S]{0,45}\b(?:strikes down|quashes|stays|convicts|grants bail|rejects bail|orders immediate|bans|halts)\b|సుప్రీంకోర్టు\s+సంచలన\s+తీర్పు|హైకోర్టు\s+కీలక\s+ఆదేశాలు|స్టే/i.test(headLower)) {
        scores.BREAKING += 5;
      }
      if (/\b(?:bandh|shutdown|evacuations?|emergency|rescue ops|toxic leak|bridge collapse)\b|బంద్|అత్యవసర|రెస్క్యూ/i.test(leadLower)) {
        scores.BREAKING += 3;
      }
    }

    // 2. ALERT: weather warnings, recalls, advisories, traffic/rail disruptions, exam/hall-ticket deadlines
    if (/\b(?:alert|warning|advisory|imd|rain forecast|heatwave|cold wave|fog|recall|contaminated|deadline|last date|cancelled|diverted|power cut|water supply|traffic jam)\b|హెచ్చరిక|అలర్ట్|వర్ష సూచన|వడగాల్పు|చలి|పొగమంచు|రీకాల్|రద్దు|దారి మళ్లింపు|గడువు|హాల్ టికెట్/i.test(leadLower)) {
      scores.ALERT += 5;
    }

    // 3. EXCLUSIVE: investigations, audits, special reports, multi-crore infra/ISRO/tech scoops
    if (/\b(?:exclusive|special report|investigation|investigates|exposed|audit reveals|inside story|confidential|leaked report|data reveals|white paper)\b|ఎక్స్‌క్లూజివ్|ప్రత్యేక కథనం|బట్టబయలు|నివేదికలో సంచలన/i.test(leadLower)) {
      scores.EXCLUSIVE += 7;
    }
    if (/\b(?:shake-up|overhaul|structural reform|masterplan|cabinet clears|cabinet approves|parliament passes|bill becomes law|phase-2|corridor cleared|isro launches|lunar mission)\b|కీలక సంస్కరణ|కేబినెట్ ఆమోదం|మాస్టర్ ప్లాన్|రెండో దశ|కొత్త విధానం/i.test(headLower)) {
      scores.EXCLUSIVE += 5;
    }
    if (/(?:₹\s?[\d,.]+\s*(?:cr|crore|lakh crore)|కోట్ల\s*(?:రూపాయల|ప్రాజెక్ట్|ప్రతిపాదన))/i.test(headLower)
      && /\b(?:cabinet|centre|ministry|corridor|metro|policy|scheme|investment|reserve bank|rbi|repo rate|sebi|infrastructure|approved|clears|sanctioned)\b|ప్రభుత్వం|కేబినెట్|మెట్రో|పెట్టుబడి|పథకం|ఆమోదం|ఆర్బీఐ/i.test(`${leadLower} ${bodyOnlyLower}`)) {
      scores.EXCLUSIVE += 4;
    }

    // 4. POLICY: rules, SEBI/RBI/NMC portals, tax/fee waivers, govt schemes, pensions, jobs, budgets, admissions
    if (/\b(?:policy|mandates|rules|guidelines|sebi|rbi|nmc|ugc|cbse|neet|upsc|tgpsc|appsc|scheme|welfare|subsidy|waives?|waiver|exemption|stamp duty|registration|pension|allowance|recruitment|notification|jobs?|vacancies|budget|tax|gst|repo rate|tariff)\b|పథకం|నిబంధన|మార్గదర్శక|రాయితీ|మాఫీ|రద్దు|ఉద్యోగాలు|నోటిఫికేషన్|ప్రిలిమ్స్|పింఛన్|సబ్సిడీ|బడ్జెట్|పన్ను|బోనస్/i.test(leadLower)) {
      scores.POLICY += 5;
    }

    // 5. SPOTLIGHT: human achievements, fellowships, farmers, toppers, temple/heritage/pilgrimage, community pride
    if (/\b(?:fellowship|scholarship|topper|record|success story|farmer|village|youth|student|temple|darshan|prayers|pilgrim|heritage|award|honoured|inspire|inspiring|hero|saves? life)\b|రికార్డు|విజయం|రైతు|యువతి|యువకుడు|విద్యార్థి|ఫెలోషిప్|ఆలయం|దర్శనం|పూజలు|సన్మానం|అవార్డు|స్ఫూర్తి/i.test(leadLower)) {
      scores.SPOTLIGHT += 5;
    }

    // 6. BIG STORY: PM/CM/President/Cabinet/international diplomacy, airspace/border bans, major corporate/national moves
    if (/\b(?:pm modi|prime minister|president|rahul gandhi|cm |chief minister|chandrababu|revanth|parliament|supreme court|high court|summit|bilateral|airspace|pakistan|china|usa|extends ban|strategic|nationwide|cabinet|minister|election|governor|budget|railways?|highway|airport|metro)\b|ప్రధాని|మోదీ|ముఖ్యమంత్రి|చంద్రబాబు|రేవంత్|రాహుల్|పార్లమెంట్|దేశవ్యాప్త|అంతర్జాతీయ|మంత్రి|ఎన్నిక|మెట్రో|రైల్వే|విమానాశ్రయ/i.test(leadLower)) {
      scores['BIG STORY'] += 4;
    }

    // 7. TRENDING: viral clips, sports/cricket, cinema/trailers, gold/silver prices, social buzz
    if (/\b(?:viral|trending|watch|spotted|crowd|fans|celebration|reaction|debate|century|ipl|cricket|world cup|t20|medal|gold price|silver price|trailer|teaser|cinema|movie|actor|autograph)\b|వైరల్|ట్రెండింగ్|సెంచరీ|క్రికెట్|మ్యాచ్|అభిమానులు|ట్రైలర్|టీజర్|సినిమా|మూవీ|బంగారం|వెండి/i.test(leadLower)) {
      scores.TRENDING += 5;
    }

    // Secondary body-text tie-breakers (+2) only when headline/lead wasn't decisive
    if (bodyOnlyLower) {
      if (/\b(?:policy|scheme|guidelines|rules|subsidy|tax|pension|jobs|vacancies)\b|పథకం|నిబంధన|రాయితీ|ఉద్యోగాలు/i.test(bodyOnlyLower)) {
        scores.POLICY += 2;
      }
      if (/\b(?:alert|warning|advisory|forecast|recall|deadline)\b|హెచ్చరిక|అలర్ట్|గడువు/i.test(bodyOnlyLower)) {
        scores.ALERT += 2;
      }
      if (/\b(?:award|fellowship|farmer|student|temple|heritage|inspiring)\b|అవార్డు|రైతు|విద్యార్థి|ఆలయం/i.test(bodyOnlyLower)) {
        scores.SPOTLIGHT += 2;
      }
      if (/\b(?:viral|trending|fans|cricket|cinema|gold)\b|వైరల్|క్రికెట్|సినిమా/i.test(bodyOnlyLower)) {
        scores.TRENDING += 2;
      }
    }

    // Viral/fans clips stay TRENDING unless extreme BREAKING emergency
    if (/\b(?:viral|trending|spotted|fans|celebrates|autograph|trailer|teaser)\b|వైరల్|అభిమానులు|ట్రైలర్/i.test(headLower) && scores.BREAKING < 5) {
      return 'TRENDING';
    }

    let bestCat = '';
    let bestScore = 0;
    const priorityOrder = ['BREAKING', 'EXCLUSIVE', 'ALERT', 'POLICY', 'SPOTLIGHT', 'BIG STORY', 'TRENDING'];
    for (const cat of priorityOrder) {
      if (scores[cat] > bestScore) {
        bestScore = scores[cat];
        bestCat = cat;
      }
    }
    // Pure content match only (never random): fallback cleanly to BIG STORY for general news
    return bestScore >= 2 ? bestCat : 'BIG STORY';
  }

  function resolveCategoryPalette(categoryInput = '', seedText = '', opts = {}) {
    const category = normalizeExplicitCategory(categoryInput) || classifyEditorialCategory({ headline: seedText, category: categoryInput });
    const list = CATEGORY_PALETTES[category] || CATEGORY_PALETTES.TRENDING;
    const seed = hashDeterministic(`${category}|${seedText}`);
    let idx = seed % list.length;

    const avoidIdx = Number.isInteger(opts.avoidVariantIndex) ? opts.avoidVariantIndex : -1;
    if (avoidIdx >= 0 && list.length > 1 && idx === avoidIdx) {
      idx = (idx + 1) % list.length;
    }
    if (opts.preferLight === true) {
      const lightIdx = list.findIndex(p => !p.dark);
      if (lightIdx >= 0 && lightIdx !== avoidIdx) idx = lightIdx;
    } else if (opts.preferDark === true) {
      const darkIdx = list.findIndex(p => p.dark && p.id !== (list[avoidIdx]?.id || ''));
      if (darkIdx >= 0) idx = darkIdx;
    }

    const chosen = list[idx] || list[0];
    const safeInk = contrastRatio(chosen.ink, chosen.bg) >= 7.0 ? chosen.ink : (chosen.dark ? '#ffffff' : '#09090b');
    const safeAccent = contrastRatio(chosen.accent, chosen.bg) >= 4.5 ? chosen.accent : safeInk;
    const safeMasthead = contrastRatio(chosen.mastheadColor, chosen.bg) >= 4.5 ? chosen.mastheadColor : safeInk;

    return {
      ...chosen,
      variantIndex: idx,
      ink: safeInk,
      accent: safeAccent,
      mastheadColor: safeMasthead
    };
  }

  function detectScriptMode(text = '') {
    const s = String(text || '');
    const hasTelugu = /[\u0C00-\u0C7F]/.test(s);
    const hasLatinWords = /\b[A-Za-z]{2,}\b/.test(s);
    if (hasTelugu && hasLatinWords) return 'mixed';
    if (hasTelugu) return 'telugu';
    return 'english';
  }

  function detectLargeStatistic(text = '') {
    const m = String(text || '').match(/(?:₹\s?[\d,.]+(?:\s*(?:Cr|Crore|Lakh|Lakh Cr))?|\d+(?:\.\d+)?\s?(?:%|శాతం)|[\d,]{3,}\s*(?:కొట్ల|కోట్ల|లక్షల|posts|vacancies|crore|MW|km))/i);
    return m ? m[0].trim() : '';
  }

  function resolveTypographyTokens(category = 'TRENDING', headline = '', supporting = '') {
    const cat = normalizeExplicitCategory(category) || 'TRENDING';
    const script = detectScriptMode(headline || supporting);
    const supportingScript = detectScriptMode(supporting || headline);
    const stat = detectLargeStatistic(headline);

    const buildMastheadSpec = (fallbackFamily, highlightTailChars = 3) => ({
      family: `"Perandory", ${fallbackFamily}, Georgia, "Arial Narrow", sans-serif`,
      weight: 400,
      letterSpacingEm: 0,
      stretchToFit: true,
      highlightTailChars,
      textTransform: 'uppercase'
    });

    const mastheadByCat = {
      BREAKING: buildMastheadSpec('"Bodoni Moda"', 3),
      'BIG STORY': buildMastheadSpec('"Bodoni Moda"', 5),
      ALERT: buildMastheadSpec('"Bebas Neue"', 3),
      POLICY: buildMastheadSpec('"Playfair Display"', 3),
      TRENDING: buildMastheadSpec('"Bebas Neue"', 3),
      EXCLUSIVE: buildMastheadSpec('"Playfair Display"', 3),
      SPOTLIGHT: buildMastheadSpec('"Playfair Display"', 5)
    };

    const headlineFont = script === 'english'
      ? {
        family: '"Playfair Display", Georgia, "Times New Roman", serif',
        weight: 700,
        lineHeight: 1.08
      }
      : {
        family: '"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif',
        weight: 800,
        lineHeight: 1.24
      };

    const supportingFont = supportingScript === 'english'
      ? { family: '"Playfair Display", "Inter", Georgia, serif', weight: 500, lineHeight: 1.48 }
      : { family: '"Noto Sans Telugu", "Nirmala UI", sans-serif', weight: 400, lineHeight: 1.56 };

    const numberFont = {
      family: '"Oswald", "Inter", sans-serif',
      weight: 700
    };

    return {
      category: cat,
      script,
      supportingScript,
      stat,
      masthead: mastheadByCat[cat] || mastheadByCat.TRENDING,
      headline: headlineFont,
      supporting: supportingFont,
      number: numberFont
    };
  }

  globalThis.ENROOTONE_DESIGN = {
    CATEGORIES,
    CATEGORY_PALETTES,
    pickHighlightRange,
    tokenizeHeadlineRuns,
    classifyEditorialCategory,
    resolveCategoryPalette,
    detectScriptMode,
    detectLargeStatistic,
    resolveTypographyTokens,
    contrastRatio
  };
})();

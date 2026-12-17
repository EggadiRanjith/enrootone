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

  const CATEGORIES = ['BREAKING', 'TRENDING', 'EXCLUSIVE'];

  const CATEGORY_PALETTES = {
    BREAKING: [
      {
        id: 'breaking-ivory',
        category: 'BREAKING',
        bg: '#faf6ee',
        surface: '#ffffff',
        ink: '#0d0d0f',
        mastheadColor: '#991b1b',
        accent: '#b91c1c',
        muted: '#4a423c',
        border: '#ddd3c2',
        dark: false
      },
      {
        id: 'breaking-obsidian',
        category: 'BREAKING',
        bg: '#13090c',
        surface: '#1d0e13',
        ink: '#faf6ee',
        mastheadColor: '#faf6ee',
        accent: '#ff6b7a',
        muted: '#d6c7ca',
        border: '#3b1821',
        dark: true
      },
      {
        id: 'breaking-crimson',
        category: 'BREAKING',
        bg: '#7c1118',
        surface: '#6a0e14',
        ink: '#faf6ee',
        mastheadColor: '#faf6ee',
        accent: '#ffd5d0',
        muted: '#f3d9d7',
        border: '#99262d',
        dark: true
      }
    ],
    TRENDING: [
      {
        id: 'trending-navy',
        category: 'TRENDING',
        bg: '#071224',
        surface: '#0e1d36',
        ink: '#ffffff',
        mastheadColor: '#38a3ff',
        accent: '#38a3ff',
        muted: '#cbd5e1',
        border: '#1b345e',
        dark: true
      },
      {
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
      },
      {
        id: 'trending-electric',
        category: 'TRENDING',
        bg: '#0b2a6f',
        surface: '#103587',
        ink: '#ffffff',
        mastheadColor: '#ffffff',
        accent: '#7dd3fc',
        muted: '#dbeafe',
        border: '#2552b5',
        dark: true
      }
    ],
    EXCLUSIVE: [
      {
        id: 'exclusive-forest',
        category: 'EXCLUSIVE',
        bg: '#092219',
        surface: '#0f2f23',
        ink: '#faf6ee',
        mastheadColor: '#e6c667',
        accent: '#e6c667',
        muted: '#cde0d6',
        border: '#194435',
        dark: true
      },
      {
        id: 'exclusive-ivory',
        category: 'EXCLUSIVE',
        bg: '#f7f3ea',
        surface: '#ffffff',
        ink: '#0a241b',
        mastheadColor: '#0d3829',
        accent: '#855f11',
        muted: '#445d53',
        border: '#ded5c3',
        dark: false
      },
      {
        id: 'exclusive-emerald',
        category: 'EXCLUSIVE',
        bg: '#12382b',
        surface: '#174535',
        ink: '#faf6ee',
        mastheadColor: '#f3d98b',
        accent: '#f3d98b',
        muted: '#d1e6dc',
        border: '#235645',
        dark: true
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
    if (upper === 'TRENDING' || upper === 'TRENDINGNEWS') return 'TRENDING';
    if (upper === 'EXCLUSIVE' || upper === 'EXCLUSIVES' || upper === 'SPECIALREPORT') return 'EXCLUSIVE';
    return '';
  }

  /**
   * Classifies a story strictly into BREAKING, TRENDING, or EXCLUSIVE.
   * Respects explicit metadata first and avoids false positives on passive mentions of courts/budgets/viral terms.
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
    const fullLower = `${leadLower} ${body.slice(0, 600)}`.toLowerCase();

    // Strong passive/explanatory disqualifiers so backgrounders or tips don't trigger BREAKING
    const passiveExplainerRe = /\b(?:explainer|explained|how to|tips|guide|analysis|opinion|history of|routine|hearing adjourned|seeks report|status report|seeks reply)\b|విశ్లేషణ|ఎలా\s+చేయాలి|సూచనలు|వాయిదా/i;
    const isPassiveExplainer = passiveExplainerRe.test(headLower);

    // 1. BREAKING scoring (active emergencies, fatal/severe incidents, acute weather red-alerts, active court orders/verdicts, urgent crackdowns)
    let breakingScore = 0;
    if (!isPassiveExplainer) {
      if (/\b(?:breaking|just in|red alert|orange alert|flash flood|earthquake|derail|plane crash|building collapse|stampede|curfew|blast|explosion|massive fire|tragic death)\b|బ్రేకింగ్|రెడ్ అలర్ట్|భూకంప|కూలిన|పేలుడు|భారీ అగ్ని|విషాద/i.test(headLower)) {
        breakingScore += 5;
      }
      if (/\b(?:killed|dead|dies|died|injured|fatal|accident|crash|collision|drowned|cyclone|evacuate|arrested|raids?|suspended|dismissed|seized)\b|మృతి|మరణం|గాయాలు|ప్రమాదం|తుఫాను|వరద|అరెస్ట్|దాడులు|సస్పెండ్|సీజ్/i.test(headLower)) {
        breakingScore += 3;
      }
      // Active court rulings ONLY when headline signals an actionable order/verdict/stay/conviction (never mere court mention)
      if (/\b(?:supreme court|high court)\b[\s\S]{0,45}\b(?:strikes down|quashes|stays|convicts|grants bail|rejects bail|orders immediate|bans|halts)\b|సుప్రీంకోర్టు\s+సంచలన\s+తీర్పు|హైకోర్టు\s+కీలక\s+ఆదేశాలు|స్టే/i.test(headLower)) {
        breakingScore += 4;
      }
      // Acute civic disruption in headline
      if (/\b(?:bandh|shutdown|evacuation|emergency|rescue ops|toxic leak|bridge collapse)\b|బంద్|అత్యవసర|రెస్క్యూ|భారీ\s+వర్ష\s+హెచ్చరిక/i.test(leadLower)) {
        breakingScore += 3;
      }
    }

    // 2. EXCLUSIVE scoring (investigative findings, special reports, major policy/tax shake-ups, cabinet structural approvals, space/infra milestones)
    let exclusiveScore = 0;
    if (/\b(?:exclusive|special report|investigation|investigates|exposed|audit reveals|inside story|confidential|leaked report|data reveals|white paper)\b|ఎక్స్‌క్లూజివ్|ప్రత్యేక కథనం|బట్టబయలు|నివేదికలో సంచలన/i.test(leadLower)) {
      exclusiveScore += 6;
    }
    if (/\b(?:shake-up|overhaul|structural reform|new framework|masterplan|cabinet clears|cabinet approves|parliament passes|bill becomes law|phase-2|corridor cleared|isro launches|lunar mission|deep-dive)\b|కీలక సంస్కరణ|కేబినెట్ ఆమోదం|మాస్టర్ ప్లాన్|రెండో దశ|కొత్త విధానం/i.test(headLower)) {
      exclusiveScore += 4;
    }
    // Multi-crore policy/infra approval (must have large capital/institutional signal, NOT ordinary household budget tips)
    if (/(?:₹\s?[\d,.]+\s*(?:cr|crore|lakh crore)|కోట్ల\s*(?:రూపాయల|ప్రాజెక్ట్|ప్రతిపాదన))/i.test(headLower)
      && /\b(?:cabinet|centre|ministry|corridor|metro|policy|scheme|investment|reserve bank|rbi|repo rate|sebi|infrastructure|approved|clears|sanctioned)\b|ప్రభుత్వం|కేబినెట్|మెట్రో|పెట్టుబడి|పథకం|ఆమోదం|ఆర్బీఐ/i.test(fullLower)) {
      exclusiveScore += 3;
    }

    // 3. TRENDING scoring (viral clips, sports, consumer life, weather updates, exams/jobs, cinema/festivals, public debate)
    let trendingScore = 1; // clean baseline for lively newsroom coverage when neither urgent emergency nor deep exclusive dominates
    if (/\b(?:viral|trending|watch|spotted|crowd|fans|celebration|reaction|debate|record|century|ipl|cricket|world cup|t20|medal|gold price|silver price|metro trial|bus|traffic|weather|rain forecast|fog|hall ticket|results|exam)\b|వైరల్|ట్రెండింగ్|సెంచరీ|క్రికెట్|మ్యాచ్|అభిమానులు|విజయం|బంగారం|మెట్రో|ట్రాఫిక్|వర్ష సూచన|పొగమంచు|ఫలితాలు|హాల్ టికెట్/i.test(leadLower)) {
      trendingScore += 4;
    }
    // Viral/popular stories must stay TRENDING rather than falsely escalating to BREAKING unless extreme emergency
    if (/\b(?:viral|trending|spotted|fans|celebrates|autograph)\b|వైరల్|అభిమానులు/i.test(headLower) && breakingScore < 5) {
      return 'TRENDING';
    }

    if (breakingScore >= 4 && breakingScore >= exclusiveScore) return 'BREAKING';
    if (exclusiveScore >= 4 && exclusiveScore > breakingScore) return 'EXCLUSIVE';
    if (breakingScore >= 3 && trendingScore <= 2) return 'BREAKING';
    return 'TRENDING';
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

    const mastheadByCat = {
      BREAKING: {
        family: '"Bodoni Moda", "Playfair Display", Georgia, "Times New Roman", serif',
        weight: 900,
        letterSpacingEm: -0.025,
        textTransform: 'uppercase'
      },
      TRENDING: {
        family: '"Bebas Neue", "Oswald", Impact, "Arial Narrow", sans-serif',
        weight: 400,
        letterSpacingEm: 0.03,
        textTransform: 'uppercase'
      },
      EXCLUSIVE: {
        family: '"Playfair Display", "Newsreader", Georgia, "Times New Roman", serif',
        weight: 700,
        letterSpacingEm: -0.015,
        textTransform: 'uppercase'
      }
    };

    const headlineFont = script === 'english'
      ? {
        family: cat === 'TRENDING'
          ? '"Newsreader", "Inter", Georgia, serif'
          : '"Bodoni Moda", "Newsreader", Georgia, serif',
        weight: 700,
        lineHeight: 1.18
      }
      : {
        family: '"Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif',
        weight: 800,
        lineHeight: 1.24
      };

    const supportingFont = supportingScript === 'english'
      ? { family: '"Inter", "Plus Jakarta Sans", "Segoe UI", sans-serif', weight: 400, lineHeight: 1.48 }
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

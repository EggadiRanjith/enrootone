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

  globalThis.ENROOTONE_DESIGN = {
    pickHighlightRange,
    tokenizeHeadlineRuns
  };
})();

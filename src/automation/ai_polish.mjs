import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const SENSITIVE_RE = /\b(accident|crash|dead|death|killed|murder|suicide|arrest|raid|nipah|virus|outbreak|flood|cyclone|court|verdict|bail|riot|fire|curfew)\b|(?:ప్రమాదం|మృతి|హత్య|ఆత్మహత్య|అరెస్ట్|నిపా|వరద|కోర్టు|అగ్ని)/i;
const ENGAGING_RE = /\b(scheme|welfare|scholarship|metro|inaugurat|launch|festival|temple|heritage|cricket|match|organ|jeevandan|job|recruitment|budget)\b|(?:పథకం|మెట్రో|శుభవార్త|పండుగ|ఆలయం|క్రికెట్|అవయవ|ఉద్యోగాలు)/i;

const OPENAI_DEFAULT_MODEL = 'gpt-4o-mini';
const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash';

export function classifyTonePolicy(story, channel = null) {
  if (channel?.toneOverride === 'STRICT_FACTUAL') {
    return {
      mode: 'STRICT_FACTUAL',
      guidance: 'Strict dignified newsroom accuracy. Zero exaggeration, zero miracle claims or unverified advice.'
    };
  }
  const text = `${story.title || ''} ${story.snippet || ''}`;
  if (SENSITIVE_RE.test(text)) {
    return {
      mode: 'STRICT_FACTUAL',
      guidance: 'Strict dignified newsroom tone. Zero exaggeration or clickbait.'
    };
  }
  if (ENGAGING_RE.test(text)) {
    return {
      mode: 'ENGAGING_HUMAN',
      guidance: 'Warm citizen-first tone highlighting public benefit using ONLY input facts.'
    };
  }
  return {
    mode: 'CLEAR_EDITORIAL',
    guidance: 'Crisp modern newsroom clarity highlighting key takeaway without clickbait.'
  };
}

export async function loadBrowserMatcherContext(repoRoot) {
  const ctx = {
    window: { location: { search: '' }, PRESSROOM_TEMPLATES: [] },
    document: { createElement: () => ({ getContext: () => ({}) }) },
    Intl,
    URLSearchParams,
    console
  };
  vm.createContext(ctx);
  for (const rel of [
    'src/engine/registry.js',
    'src/engine/renderer.js',
    'src/engine/matcher.js'
  ]) {
    const code = await fs.readFile(path.join(repoRoot, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    ENGINE: ctx.window.ENROOTONE_ENGINE || ctx.window.PRESSROOM_ENGINE,
    MATCHER: ctx.window.ENROOTONE_MATCHER,
    TEMPLATES: ctx.window.PRESSROOM_TEMPLATES
  };
}

function extractMultiDigitNumbers(str) {
  const matches = String(str || '').match(/\b\d{2,}(?:,\d+)*(?:\.\d+)?\b/g) || [];
  return matches.map(n => n.replace(/,/g, ''));
}

export function validatePolishedCandidate(story, candidate, validPresetIds, ENGINE) {
  if (!candidate || typeof candidate !== 'object') return { ok: false, reason: 'Invalid JSON object' };
  const headline = String(candidate.headline || '').trim();
  const summary = String(candidate.summary || '').trim();
  const kicker = String(candidate.kicker || '').trim();
  if (headline.length < 10) {
    return { ok: false, reason: 'Empty or too short headline' };
  }

  // Fact number guard: reject any hallucinated multi-digit number not present in the source report
  const sourcePlain = `${story.title || ''} ${story.snippet || ''} ${(story.rssParagraphs || []).join(' ')}`.replace(/,/g, '');
  const slidesInput = Array.isArray(candidate.slides) ? candidate.slides : [];
  const candidatePlain = [
    kicker,
    headline,
    summary,
    String(candidate.socialCaption || ''),
    ...slidesInput.map(s => `${s?.metric || ''} ${s?.body || ''}`)
  ].join(' ');

  for (const num of extractMultiDigitNumbers(candidatePlain)) {
    if (!sourcePlain.includes(num)) {
      return { ok: false, reason: `Unverified number "${num}" not found in RSS source` };
    }
  }

  const presetId = validPresetIds.includes(candidate.presetId) ? candidate.presetId : null;

  // Lean mode allows AI to return only { headline, summary, socialCaption } without rewriting slides
  let sanitizedSlides = null;
  if (Array.isArray(candidate.slides)) {
    if (candidate.slides.length < 1 || candidate.slides.length > 4) {
      return { ok: false, reason: 'Slides must be 1..4 pages' };
    }
    sanitizedSlides = candidate.slides
      .map(s => ({
        type: ['point', 'quote', 'stat', 'full-story'].includes(s.type) ? s.type : 'point',
        title: String(s.title || 'Story Report').replace(/^\d{1,2}\s*[·•:\-]\s*/, '').trim(),
        body: String(s.body || '').trim(),
        metric: String(s.metric || '').trim(),
        caption: '',
        imageUrl: '',
        textOnly: true
      }))
      .filter(s => s.body.length >= 25);

    if (!sanitizedSlides.length) return { ok: false, reason: 'No valid slide body content' };
  }

  return { ok: true, presetId, slides: sanitizedSlides, candidate, normalize: ENGINE.normalizeData };
}

function buildHashtags(regionCode, storyText, channel = null) {
  if (channel && Array.isArray(channel.baseHashtags) && channel.baseHashtags.length && channel.id !== 'ts-ap') {
    const base = [...channel.baseHashtags];
    for (const rule of channel.topicTags || []) {
      if (new RegExp(rule.pattern, 'i').test(storyText)) base.push(rule.tag);
    }
    return [...new Set(base)].slice(0, 5).join(' ');
  }
  const base = regionCode === 'andhra-pradesh'
    ? ['#AndhraPradesh', '#APNews', '#EnrootOne']
    : (regionCode === 'ts-ap' ? ['#Telangana', '#AndhraPradesh', '#EnrootOne'] : ['#Telangana', '#Hyderabad', '#EnrootOne']);
  const topicTags = [
    [/\b(?:amaravati|crda)\b|అమరావతి/i, '#Amaravati'],
    [/\bvijayawada\b|విజయవాడ/i, '#Vijayawada'],
    [/\b(?:visakhapatnam|vizag)\b|విశాఖ/i, '#Visakhapatnam'],
    [/\b(?:warangal|karimnagar|nizamabad|khammam)\b|వరంగల్/i, '#TelanganaNews'],
    [/\bmetro\b|మెట్రో/i, '#HyderabadMetro'],
    [/\b(?:cricket|ipl|srh)\b|క్రికెట్/i, '#Cricket'],
    [/\b(?:tirumala|tirupati|ttd)\b|తిరుమల/i, '#Tirumala'],
    [/\b(?:rain|flood|monsoon|cyclone|imd)\b|వర్షం|తుఫాను/i, '#WeatherUpdate'],
    [/\b(?:job|recruitment|dsc|tgpsc|appsc|exam)\b|ఉద్యోగాలు|పరీక్ష/i, '#TSAPJobs'],
    [/\b(?:farmer|rythu|paddy|irrigation)\b|రైతు/i, '#Farmers']
  ];
  for (const [re, tag] of topicTags) {
    if (re.test(storyText)) base.push(tag);
  }
  return [...new Set(base)].slice(0, 5).join(' ');
}

export function buildDeterministicCaption(story, cardData, region, channel = null) {
  const creditPart = cardData.imageCredit ? ` | ${cardData.imageCredit}` : '';
  const tags = buildHashtags(region.code, `${cardData.headline} ${cardData.summary}`, channel);
  const postingBrand = channel?.postingBrand || channel?.brandName || 'enrootone.telugu.news';
  return [
    cardData.headline,
    '',
    cardData.summary,
    '',
    `Credits: Source ${story.publisher || postingBrand}${creditPart}`,
    tags
  ].join('\n');
}

export function buildLeanPolishPrompt({ story, region, tone, channel = null }) {
  const sourceParagraphs = (story.rssParagraphs?.length ? story.rssParagraphs : [story.snippet || story.title])
    .join('\n\n')
    .slice(0, 1800);
  const isTeluguStory = /[\u0C00-\u0C7F]/.test(`${story.title} ${sourceParagraphs}`);
  const editorBrand = channel?.postingBrand || channel?.brandName || 'enrootone.telugu.news';

  return [
    `Role: Senior social news editor for ${editorBrand}.`,
    `Tone [${tone.mode}]: ${tone.guidance}`,
    ...(channel?.extraAiRule ? [`Domain rule: ${channel.extraAiRule}`] : []),
    `Language: ${isTeluguStory ? 'Crisp natural journalistic Telugu' : 'Crisp engaging editorial English'}.`,
    'Rules: Use ONLY verified facts/numbers below. Zero hallucinated stats or hashtags.',
    'Write engaging, complete editorial prose for each slide (420-700 chars per slide, NEVER short fragments or empty space). Add slide 2 only if total facts support 2 rich full slides.',
    'Return strict JSON only:',
    '{"kicker":"<=24 chars 2-word topic badge","headline":"<=92 chars punchy factual hook","summary":"110-175 chars engaging complete reader deck","slides":[{"type":"point","title":"Why It Matters","body":"420-700 chars engaging factual narrative"},{"type":"full-story","title":"Full Context","body":"420-700 chars deeper verified context"}],"socialCaption":"2-3 engaging lines for IG/FB without hashtags or credits"}',
    `REGION:${region.label} | SOURCE:${story.publisher || 'Desk'}`,
    `TITLE:${story.title}`,
    `FACTS:\n${sourceParagraphs}`
  ].join('\n');
}

export function parseStrictOrFencedJson(rawText) {
  let clean = String(rawText || '').trim();
  const fenced = clean.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) clean = fenced[1].trim();
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    clean = clean.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(clean);
}

async function callOpenAIJson(prompt, apiKey) {
  const model = process.env.OPENAI_MODEL?.trim() || OPENAI_DEFAULT_MODEL;
  const endpoint = (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model,
      temperature: 0.25,
      max_tokens: 680,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Return valid compact JSON only.' },
        { role: 'user', content: prompt }
      ]
    })
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.error) {
    throw new Error(`OpenAI ${model} HTTP ${res.status}: ${payload?.error?.message || 'request failed'}`);
  }
  const text = payload?.choices?.[0]?.message?.content || '';
  return {
    provider: `openai:${model}`,
    parsed: parseStrictOrFencedJson(text),
    totalTokens: payload?.usage?.total_tokens || 0
  };
}

async function callGeminiJson(prompt, apiKey) {
  const model = process.env.GEMINI_MODEL?.trim() || GEMINI_DEFAULT_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 760,
        responseMimeType: 'application/json'
      }
    })
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.error) {
    throw new Error(`Gemini ${model} HTTP ${res.status}: ${payload?.error?.message || 'request failed'}`);
  }
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return {
    provider: `gemini:${model}`,
    parsed: parseStrictOrFencedJson(text),
    totalTokens: payload?.usageMetadata?.totalTokenCount || 0
  };
}

const blockedAuthKeys = new Set();

export function selectAiProviders() {
  const pref = (process.env.AI_PROVIDER || 'auto').trim().toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const list = [];

  if (pref === 'openai') {
    if (openaiKey && !blockedAuthKeys.has(`openai:${openaiKey.slice(0, 12)}`)) {
      list.push({ name: 'openai', keyId: `openai:${openaiKey.slice(0, 12)}`, call: p => callOpenAIJson(p, openaiKey) });
    }
    if (geminiKey && !blockedAuthKeys.has(`gemini:${geminiKey.slice(0, 12)}`)) {
      list.push({ name: 'gemini', keyId: `gemini:${geminiKey.slice(0, 12)}`, call: p => callGeminiJson(p, geminiKey) });
    }
  } else if (pref === 'gemini') {
    if (geminiKey && !blockedAuthKeys.has(`gemini:${geminiKey.slice(0, 12)}`)) {
      list.push({ name: 'gemini', keyId: `gemini:${geminiKey.slice(0, 12)}`, call: p => callGeminiJson(p, geminiKey) });
    }
    if (openaiKey && !blockedAuthKeys.has(`openai:${openaiKey.slice(0, 12)}`)) {
      list.push({ name: 'openai', keyId: `openai:${openaiKey.slice(0, 12)}`, call: p => callOpenAIJson(p, openaiKey) });
    }
  } else if (pref !== 'none' && pref !== 'off') {
    if (openaiKey && !blockedAuthKeys.has(`openai:${openaiKey.slice(0, 12)}`)) {
      list.push({ name: 'openai', keyId: `openai:${openaiKey.slice(0, 12)}`, call: p => callOpenAIJson(p, openaiKey) });
    }
    if (geminiKey && !blockedAuthKeys.has(`gemini:${geminiKey.slice(0, 12)}`)) {
      list.push({ name: 'gemini', keyId: `gemini:${geminiKey.slice(0, 12)}`, call: p => callGeminiJson(p, geminiKey) });
    }
  }
  return list;
}

export async function polishStoryWithSafeAI(story, media, repoRoot, channel = null) {
  const { ENGINE, MATCHER, TEMPLATES } = await loadBrowserMatcherContext(repoRoot);
  const validPresetIds = TEMPLATES.map(t => t.id);
  const basePreset = MATCHER.pickPreset(story, TEMPLATES, Boolean(media.imageUrl), channel);
  const baseCardData = MATCHER.buildCardDataForStory(story, media, channel);
  const region = MATCHER.detectRegion(story, channel);
  const fallbackCaption = buildDeterministicCaption(story, baseCardData, region, channel);
  const tone = classifyTonePolicy(story, channel);

  if (process.env.AI_SKIP_SENSITIVE === 'true' && tone.mode === 'STRICT_FACTUAL') {
    return {
      preset: basePreset,
      cardData: baseCardData,
      socialCaption: fallbackCaption,
      aiUsed: false,
      toneMode: tone.mode,
      reason: 'AI_SKIP_SENSITIVE=true (0 tokens spent on breaking/sensitive story)'
    };
  }

  const providers = selectAiProviders();
  if (!providers.length) {
    return {
      preset: basePreset,
      cardData: baseCardData,
      socialCaption: fallbackCaption,
      aiUsed: false,
      toneMode: tone.mode,
      reason: 'No AI key set (using clean non-AI pipeline)'
    };
  }

  const prompt = buildLeanPolishPrompt({ story, region, tone, channel });
  const providerErrors = [];

  for (const provider of providers) {
    try {
      const { provider: providerLabel, parsed, totalTokens } = await provider.call(prompt);
      const check = validatePolishedCandidate(story, parsed, validPresetIds, ENGINE);
      if (!check.ok) {
        providerErrors.push(`${providerLabel}: ${check.reason}`);
        continue;
      }

      // Use engaging AI slides ONLY if every AI slide meets dense length (>=300 chars); else preserve dense matcher.js slides
      let slides = baseCardData.slides;
      if (Array.isArray(check.slides) && check.slides.length && check.slides.every(s => s.body.length >= 300)) {
        // AI may rewrite the prose, but the verified newsroom visual should
        // continue through the carousel rather than disappearing on slide two.
        slides = check.slides.map(slide => ({
          ...slide,
          imageUrl: baseCardData.imageUrl || '',
          imageTreatment: baseCardData.imageUrl ? 'continuity' : '',
          textOnly: !baseCardData.imageUrl
        }));
        const lastIdx = slides.length - 1;
        slides[lastIdx].type = 'full-story';
        slides[lastIdx].caption = baseCardData.slides[baseCardData.slides.length - 1]?.caption
          || `Credits · Source: ${story.publisher || channel?.postingBrand || 'enrootone.telugu.news'}`;
      }

      const cleanKicker = String(parsed.kicker || '').replace(/[\r\n]+/g, ' ').trim();
      const fittedHeadline = MATCHER.fitCleanHeadline
        ? MATCHER.fitCleanHeadline(parsed.headline, ENGINE.LIMITS.headline)
        : parsed.headline;
      const fittedSummary = MATCHER.fitCompleteSentences
        ? MATCHER.fitCompleteSentences(parsed.summary || baseCardData.summary, ENGINE.LIMITS.summary)
        : (parsed.summary || baseCardData.summary);
      const mergedCard = ENGINE.normalizeData({
        ...baseCardData,
        kicker: (cleanKicker.length >= 3 && cleanKicker.length <= 26) ? cleanKicker : baseCardData.kicker,
        headline: fittedHeadline,
        summary: fittedSummary,
        slides
      });

      const chosenPreset = check.presetId
        ? (TEMPLATES.find(t => t.id === check.presetId) || basePreset)
        : basePreset;
      const creditPart = mergedCard.imageCredit ? ` | ${mergedCard.imageCredit}` : '';
      const tags = buildHashtags(region.code, `${mergedCard.headline} ${mergedCard.summary}`, channel);
      const cleanAiSocial = String(parsed.socialCaption || '').replace(/#\S+/g, '').trim();
      const socialCaption = cleanAiSocial
        ? `${cleanAiSocial}\n\nCredits: Source ${story.publisher || channel?.brandName || 'EnrootOne'}${creditPart}\n${tags}`
        : fallbackCaption;

      return {
        preset: chosenPreset,
        cardData: mergedCard,
        socialCaption,
        aiUsed: true,
        provider: providerLabel,
        totalTokens,
        toneMode: tone.mode
      };
    } catch (err) {
      if (/\bHTTP (?:401|403)\b/.test(err.message) && provider.keyId) {
        blockedAuthKeys.add(provider.keyId);
      }
      providerErrors.push(`${provider.name}: ${err.message}`);
    }
  }

  return {
    preset: basePreset,
    cardData: baseCardData,
    socialCaption: fallbackCaption,
    aiUsed: false,
    toneMode: tone.mode,
    reason: `Fallback to non-AI (${providerErrors.join(' | ')})`
  };
}
